/**
 * Módulo 2 — Organización local de archivos.
 *
 * Estructura obligatoria:
 *   /stories/{username}/{YYYY-MM-DD}/{story_id}.mp4|.jpg
 *                                    {story_id}_analysis.json
 *
 * Reglas: una carpeta por creador, subcarpetas por fecha de publicación
 * (uploaded_at), nunca sobrescribir ni eliminar archivos previos.
 */

import { mkdir, writeFile, access, readFile, readdir } from 'node:fs/promises';
import { constants } from 'node:fs';
import { join, extname } from 'node:path';
import { STORIES_DIR } from './config.js';

/** Fecha YYYY-MM-DD (UTC) a partir del uploaded_at ISO. */
export function dateFolder(uploadedAtIso) {
  if (!uploadedAtIso) return 'sin-fecha';
  return uploadedAtIso.slice(0, 10);
}

export function storyDir(story) {
  return join(STORIES_DIR, sanitize(story.username), dateFolder(story.uploaded_at));
}

/** Extensión a partir de saved_as, la URL o el media_type. */
function mediaExt(story) {
  const fromSaved = story.saved_as ? extname(story.saved_as) : '';
  if (fromSaved) return fromSaved.toLowerCase();
  const fromUrl = extname((story.download_url || '').split('?')[0]);
  if (fromUrl && fromUrl.length <= 5) return fromUrl.toLowerCase();
  return story.media_type === 'video' ? '.mp4' : '.jpg';
}

export function mediaPath(story) {
  return join(storyDir(story), `${sanitize(story.story_id)}${mediaExt(story)}`);
}

export function analysisPath(story) {
  return join(storyDir(story), `${sanitize(story.story_id)}_analysis.json`);
}

async function exists(p) {
  try {
    await access(p, constants.F_OK);
    return true;
  } catch {
    return false;
  }
}

/** ¿Ya se descargó el archivo multimedia de esta historia? */
export async function mediaExists(story) {
  return exists(mediaPath(story));
}

/** ¿Ya se analizó esta historia? (el JSON existe) */
export async function analysisExists(story) {
  return exists(analysisPath(story));
}

/**
 * Descarga el archivo multimedia si todavía no existe. Nunca sobrescribe.
 * @returns {Promise<{path:string, skipped:boolean}>}
 */
export async function downloadMedia(story) {
  const dest = mediaPath(story);
  if (await exists(dest)) return { path: dest, skipped: true };

  await mkdir(storyDir(story), { recursive: true });
  const res = await fetch(story.download_url);
  if (!res.ok) {
    throw new Error(`No se pudo descargar ${story.story_id}: HTTP ${res.status}`);
  }
  const buf = Buffer.from(await res.arrayBuffer());
  await writeFile(dest, buf);
  return { path: dest, skipped: false };
}

/** Guarda el JSON de análisis (no sobrescribe si ya existe). */
export async function saveAnalysis(story, analysis) {
  const dest = analysisPath(story);
  if (await exists(dest)) return { path: dest, skipped: true };

  await mkdir(storyDir(story), { recursive: true });
  const payload = {
    story_id: story.story_id,
    username: story.username,
    uploaded_at: story.uploaded_at,
    expires_at: story.expires_at,
    media_type: story.media_type,
    media_file: `${sanitize(story.story_id)}${mediaExt(story)}`,
    metadatos_apify: {
      mentions: story.mentions,
      hashtags: story.hashtags,
      locations: story.locations,
      music: story.music,
      links: story.links,
      attached_posts: story.attached_posts,
    },
    analisis_ia: analysis,
    analizado_en: new Date().toISOString(),
  };
  await writeFile(dest, JSON.stringify(payload, null, 2), 'utf8');
  return { path: dest, skipped: false };
}

/**
 * Recorre /stories y devuelve toda la estructura existente para construir la UI.
 * @returns {Promise<object>} { [username]: { [fecha]: AnalysisJSON[] } }
 */
export async function scanLibrary() {
  const tree = {};
  if (!(await exists(STORIES_DIR))) return tree;

  for (const username of await listDirs(STORIES_DIR)) {
    const userPath = join(STORIES_DIR, username);
    tree[username] = {};
    for (const date of await listDirs(userPath)) {
      const datePath = join(userPath, date);
      const files = (await readdir(datePath)).filter((f) => f.endsWith('_analysis.json'));
      const stories = [];
      for (const f of files) {
        try {
          const data = JSON.parse(await readFile(join(datePath, f), 'utf8'));
          stories.push(data);
        } catch {
          // JSON corrupto: lo ignoramos en lugar de romper toda la UI.
        }
      }
      stories.sort((a, b) => String(a.uploaded_at).localeCompare(String(b.uploaded_at)));
      if (stories.length) tree[username][date] = stories;
    }
  }
  return tree;
}

async function listDirs(p) {
  const entries = await readdir(p, { withFileTypes: true });
  return entries.filter((e) => e.isDirectory()).map((e) => e.name).sort();
}

/** Elimina caracteres problemáticos para nombres de carpeta/archivo. */
export function sanitize(name) {
  return String(name).replace(/[^\w.\-@]+/g, '_');
}
