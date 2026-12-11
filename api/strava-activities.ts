import type { IncomingMessage, ServerResponse } from 'node:http';

interface VercelResponse extends ServerResponse {
  status: (code: number) => VercelResponse;
  json: (data: unknown) => void;
}

function setCors(res: ServerResponse) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
}

export default async function handler(req: IncomingMessage, res: VercelResponse) {
  setCors(res);
  if (req.method === 'OPTIONS') {
    res.statusCode = 204;
    res.end();
    return;
  }
  if (req.method !== 'GET') {
    res.status(405).json({ error: 'Method not allowed' });
    return;
  }

  const auth = req.headers.authorization;
  if (!auth) {
    res.status(401).json({ error: 'Falta cabecera Authorization Bearer.' });
    return;
  }

  try {
    const urlObj = new URL(req.url || '/', 'https://localhost');
    const perPage = urlObj.searchParams.get('per_page') || '30';
    const upstream = await fetch(
      `https://www.strava.com/api/v3/athlete/activities?per_page=${encodeURIComponent(perPage)}`,
      { headers: { Authorization: auth } }
    );
    const data = await upstream.json();
    res.status(upstream.status).json(data);
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Error al consultar actividades de Strava.' });
  }
}
