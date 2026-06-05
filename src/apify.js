/**
 * Módulo 1 — Extracción de datos con Apify.
 *
 * Ejecuta el actor de Instagram Stories de forma síncrona y devuelve los
 * items del dataset ya normalizados a un esquema interno estable, de modo
 * que el resto del sistema no dependa de los nombres exactos que use cada
 * actor concreto.
 */

const APIFY_BASE = 'https://api.apify.com/v2';

/**
 * Lanza el actor y espera a que termine, devolviendo los items del dataset.
 *
 * @param {object} cfg configuración (ver config.js)
 * @returns {Promise<object[]>} historias normalizadas
 */
export async function fetchStories(cfg) {
  const { token, actorId } = cfg.apify;
  const input = {
    usernames: cfg.usernames,
    maxStoriesPerUser: cfg.maxStoriesPerUser,
    // Algunos actores usan estos alias; los incluimos por compatibilidad.
    resultsLimit: cfg.maxStoriesPerUser,
  };

  // Apify usa el formato usuario~actor en las URLs de la API.
  const actorPath = actorId.replace('/', '~');
  const url = `${APIFY_BASE}/acts/${actorPath}/run-sync-get-dataset-items?token=${token}`;
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  });

  if (!res.ok) {
    const body = await res.text().catch(() => '');
    throw new Error(
      `Apify devolvió ${res.status} ${res.statusText}. ${body.slice(0, 500)}`
    );
  }

  const items = await res.json();
  if (!Array.isArray(items)) {
    throw new Error('Respuesta inesperada de Apify (se esperaba un array).');
  }

  return items.map(normalizeStory).filter((s) => s.story_id && s.download_url);
}

/** Primer valor definido de una lista de claves candidatas. */
function pick(obj, keys, fallback = null) {
  for (const k of keys) {
    if (obj[k] !== undefined && obj[k] !== null && obj[k] !== '') return obj[k];
  }
  return fallback;
}

/**
 * Normaliza un item crudo del actor al esquema interno usado por el sistema.
 * Es tolerante a variaciones de nombres entre distintos actores de Apify.
 */
export function normalizeStory(raw) {
  const story_id = String(
    pick(raw, ['story_id', 'id', 'pk', 'storyId'], '')
  );
  const username = String(
    pick(raw, ['username', 'ownerUsername', 'owner_username', 'user'], 'desconocido')
  );

  const media_type = inferMediaType(raw);
  const download_url = pick(raw, [
    'download_url',
    'downloadUrl',
    'videoUrl',
    'video_url',
    'displayUrl',
    'display_url',
    'imageUrl',
    'image_url',
    'url',
  ]);

  return {
    story_id,
    username,
    uploaded_at: toIso(pick(raw, ['uploaded_at', 'takenAt', 'taken_at', 'timestamp', 'takenAtTimestamp'])),
    expires_at: toIso(pick(raw, ['expires_at', 'expiresAt', 'expiringAt'])),
    media_type,
    mentions: asArray(pick(raw, ['mentions', 'taggedUsers', 'tagged_users'], [])),
    hashtags: asArray(pick(raw, ['hashtags'], [])),
    locations: asArray(pick(raw, ['locations', 'location'], [])),
    music: pick(raw, ['music', 'musicInfo', 'music_info'], null),
    links: asArray(pick(raw, ['links', 'storyLinks', 'swipeUpLinks'], [])),
    attached_posts: asArray(pick(raw, ['attached_posts', 'attachedPosts'], [])),
    download_url,
    saved_as: pick(raw, ['saved_as', 'savedAs', 'filename'], null),
    _raw: raw,
  };
}

function inferMediaType(raw) {
  const explicit = pick(raw, ['media_type', 'mediaType', 'type'], '');
  const s = String(explicit).toLowerCase();
  if (s.includes('video') || s === '2') return 'video';
  if (s.includes('image') || s.includes('photo') || s === '1') return 'image';

  const url = String(pick(raw, ['download_url', 'videoUrl', 'video_url'], '') || '');
  if (/\.(mp4|mov|webm)(\?|$)/i.test(url)) return 'video';
  if (pick(raw, ['videoUrl', 'video_url'])) return 'video';
  return 'image';
}

function asArray(v) {
  if (Array.isArray(v)) return v;
  if (v === null || v === undefined || v === '') return [];
  return [v];
}

/** Convierte timestamps (segundos, ms o ISO) a ISO 8601. Devuelve null si no se puede. */
function toIso(v) {
  if (!v) return null;
  if (typeof v === 'string') {
    const d = new Date(v);
    return Number.isNaN(d.getTime()) ? null : d.toISOString();
  }
  if (typeof v === 'number') {
    // Heurística: < 1e12 se asume en segundos.
    const ms = v < 1e12 ? v * 1000 : v;
    const d = new Date(ms);
    return Number.isNaN(d.getTime()) ? null : d.toISOString();
  }
  return null;
}
