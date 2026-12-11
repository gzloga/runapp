import { defineConfig, loadEnv, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import type { IncomingMessage, ServerResponse } from 'node:http';

function readJsonBody(req: IncomingMessage): Promise<Record<string, unknown>> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    req.on('data', (chunk: Buffer) => chunks.push(chunk));
    req.on('end', () => {
      const raw = Buffer.concat(chunks).toString('utf-8');
      if (!raw) return resolve({});
      try {
        resolve(JSON.parse(raw) as Record<string, unknown>);
      } catch (err) {
        reject(err);
      }
    });
    req.on('error', reject);
  });
}

function sendJson(res: ServerResponse, status: number, payload: unknown) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.end(JSON.stringify(payload));
}

function stravaDevMiddleware(env: Record<string, string>): Plugin {
  return {
    name: 'strava-dev-middleware',
    configureServer(server) {
      server.middlewares.use('/api/strava-token', async (req, res, next) => {
        if (req.method === 'OPTIONS') {
          res.statusCode = 204;
          res.end();
          return;
        }
        if (req.method !== 'POST') {
          return next();
        }
        const clientId = env.STRAVA_CLIENT_ID || process.env.STRAVA_CLIENT_ID;
        const clientSecret = env.STRAVA_CLIENT_SECRET || process.env.STRAVA_CLIENT_SECRET;
        if (!clientId || !clientSecret) {
          sendJson(res, 500, {
            error: 'Faltan STRAVA_CLIENT_ID o STRAVA_CLIENT_SECRET en app/.env.local'
          });
          return;
        }
        try {
          const body = await readJsonBody(req);
          const code = typeof body.code === 'string' ? body.code : undefined;
          const refreshToken = typeof body.refresh_token === 'string' ? body.refresh_token : undefined;
          if (!code && !refreshToken) {
            sendJson(res, 400, { error: 'Se requiere code o refresh_token' });
            return;
          }
          const payload = refreshToken
            ? {
                client_id: clientId,
                client_secret: clientSecret,
                refresh_token: refreshToken,
                grant_type: 'refresh_token'
              }
            : {
                client_id: clientId,
                client_secret: clientSecret,
                code,
                grant_type: 'authorization_code'
              };
          const upstream = await fetch('https://www.strava.com/oauth/token', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
          });
          const data = await upstream.json();
          sendJson(res, upstream.status, data);
        } catch (err) {
          sendJson(res, 500, { error: err instanceof Error ? err.message : 'Error de proxy Strava' });
        }
      });

      server.middlewares.use('/api/strava-activities', async (req, res, next) => {
        if (req.method === 'OPTIONS') {
          res.statusCode = 204;
          res.end();
          return;
        }
        if (req.method !== 'GET') {
          return next();
        }
        const auth = req.headers.authorization;
        if (!auth) {
          sendJson(res, 401, { error: 'Falta cabecera Authorization Bearer' });
          return;
        }
        try {
          const urlObj = new URL(req.url || '/', 'http://localhost');
          const perPage = urlObj.searchParams.get('per_page') || '30';
          const upstream = await fetch(
            `https://www.strava.com/api/v3/athlete/activities?per_page=${encodeURIComponent(perPage)}`,
            { headers: { Authorization: auth } }
          );
          const data = await upstream.json();
          sendJson(res, upstream.status, data);
        } catch (err) {
          sendJson(res, 500, { error: err instanceof Error ? err.message : 'Error al consultar Strava' });
        }
      });
    }
  };
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  return {
    base: './',
    plugins: [react(), tailwindcss(), stravaDevMiddleware(env)],
    server: {
      port: 5173
    }
  };
});
