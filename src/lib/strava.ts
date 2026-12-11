import type { StravaActivity, StravaConfig } from '../types';

const RUN_TYPES = new Set(['Run', 'TrailRun', 'VirtualRun']);

export function buildStravaAuthUrl(clientId: string, redirectUri: string): string {
  const params = new URLSearchParams({
    client_id: clientId.trim(),
    redirect_uri: redirectUri,
    response_type: 'code',
    approval_prompt: 'auto',
    scope: 'read,activity:read_all'
  });
  return `https://www.strava.com/oauth/authorize?${params.toString()}`;
}

function normalizeProxyBase(proxyBaseUrl: string): string {
  return proxyBaseUrl.trim().replace(/\/+$/, '');
}

export interface TokenExchangeResult {
  accessToken: string;
  refreshToken: string;
  expiresAt: number;
  athleteName?: string;
}

export async function exchangeStravaCode(
  code: string,
  proxyBaseUrl: string
): Promise<TokenExchangeResult> {
  const base = normalizeProxyBase(proxyBaseUrl);
  const res = await fetch(`${base}/api/strava-token`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ code })
  });
  const data = (await res.json()) as Record<string, unknown>;
  if (!res.ok || typeof data.access_token !== 'string') {
    const rawMsg =
      (typeof data.error === 'string' && data.error) ||
      (typeof data.message === 'string' && data.message) ||
      '';
    const isAthleteLimit =
      res.status === 403 ||
      /athlete|limit|exceeded|single\s*player|capacity/i.test(rawMsg);
    if (isAthleteLimit) {
      throw new Error(
        'Esta app de Strava está en "Single Player Mode" (límite 1 atleta). El administrador debe activar gratis el "Self-Service Upgrade" (hasta 10 atletas) en strava.com/settings/api.'
      );
    }
    throw new Error(rawMsg || 'No se pudo intercambiar el código OAuth con Strava.');
  }
  const athlete = data.athlete as Record<string, unknown> | undefined;
  const athleteName = athlete
    ? [athlete.firstname, athlete.lastname].filter((v) => typeof v === 'string').join(' ').trim()
    : undefined;
  return {
    accessToken: data.access_token,
    refreshToken: typeof data.refresh_token === 'string' ? data.refresh_token : '',
    expiresAt: typeof data.expires_at === 'number' ? data.expires_at : 0,
    athleteName: athleteName || undefined
  };
}

export async function refreshStravaToken(
  refreshToken: string,
  proxyBaseUrl: string
): Promise<TokenExchangeResult> {
  const base = normalizeProxyBase(proxyBaseUrl);
  const res = await fetch(`${base}/api/strava-token`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ refresh_token: refreshToken })
  });
  const data = (await res.json()) as Record<string, unknown>;
  if (!res.ok || typeof data.access_token !== 'string') {
    throw new Error(
      (typeof data.error === 'string' && data.error) ||
        'El token expiró y no pudo renovarse automáticamente.'
    );
  }
  return {
    accessToken: data.access_token,
    refreshToken: typeof data.refresh_token === 'string' ? data.refresh_token : refreshToken,
    expiresAt: typeof data.expires_at === 'number' ? data.expires_at : 0
  };
}

function mapRawActivity(raw: Record<string, unknown>): StravaActivity | null {
  const type = String(raw.type || '');
  const sportType = String(raw.sport_type || type);
  if (!RUN_TYPES.has(type) && !RUN_TYPES.has(sportType)) {
    return null;
  }

  return {
    id: Number(raw.id),
    name: String(raw.name || 'Carrera'),
    type,
    sport_type: sportType,
    start_date: String(raw.start_date || raw.start_date_local || new Date().toISOString()),
    distance: Number(raw.distance || 0),
    moving_time: Number(raw.moving_time || 0),
    elapsed_time: Number(raw.elapsed_time || raw.moving_time || 0),
    total_elevation_gain: Number(raw.total_elevation_gain || 0),
    average_speed: Number(raw.average_speed || 0),
    max_speed: typeof raw.max_speed === 'number' ? raw.max_speed : undefined,
    average_heartrate:
      typeof raw.average_heartrate === 'number' ? raw.average_heartrate : undefined,
    max_heartrate: typeof raw.max_heartrate === 'number' ? raw.max_heartrate : undefined,
    average_cadence: typeof raw.average_cadence === 'number' ? raw.average_cadence : undefined,
    calories: typeof raw.calories === 'number' ? raw.calories : undefined,
    source: 'strava'
  };
}

export interface SyncActivitiesResult {
  activities: StravaActivity[];
  updatedTokens?: TokenExchangeResult;
}

export async function fetchStravaActivities(config: StravaConfig): Promise<SyncActivitiesResult> {
  let token = config.accessToken.trim();
  let updatedTokens: TokenExchangeResult | undefined;

  const nowSec = Math.floor(Date.now() / 1000);
  if (
    config.mode === 'oauth' &&
    config.refreshToken &&
    config.expiresAt > 0 &&
    config.expiresAt <= nowSec + 60
  ) {
    updatedTokens = await refreshStravaToken(config.refreshToken, config.proxyBaseUrl);
    token = updatedTokens.accessToken;
  }

  if (!token) {
    throw new Error('Introduce un Access Token de Strava o conecta mediante OAuth.');
  }

  const base = normalizeProxyBase(config.proxyBaseUrl);
  const endpoint =
    config.mode === 'oauth' || base
      ? `${base}/api/strava-activities?per_page=30`
      : 'https://www.strava.com/api/v3/athlete/activities?per_page=30';

  const res = await fetch(endpoint, {
    headers: { Authorization: `Bearer ${token}` }
  });

  if (res.status === 401) {
    throw new Error(
      'Token de Strava inválido o caducado (caducan cada 6 h en modo token directo). Renuévalo en strava.com/settings/api o usa OAuth.'
    );
  }

  const payload = await res.json();
  if (!res.ok) {
    const msg =
      typeof payload === 'object' && payload && 'message' in payload
        ? String((payload as Record<string, unknown>).message)
        : 'Error al descargar actividades de Strava.';
    throw new Error(msg);
  }

  if (!Array.isArray(payload)) {
    throw new Error('Respuesta inesperada de Strava.');
  }

  const activities = payload
    .map((item) => mapRawActivity(item as Record<string, unknown>))
    .filter((a): a is StravaActivity => a !== null);

  return { activities, updatedTokens };
}
