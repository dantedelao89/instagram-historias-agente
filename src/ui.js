/**
 * Módulo 4 — Interfaz HTML de navegación.
 *
 * Genera dos archivos dentro de /stories:
 *   - manifest.js : window.STORIES_DATA con todo el árbol de análisis embebido,
 *                   más rutas relativas a los archivos multimedia. Se carga por
 *                   <script>, así que la interfaz funciona abriendo index.html
 *                   directamente (file://), sin servidor ni base de datos.
 *   - index.html  : la interfaz autocontenida.
 */

import { writeFile, readFile, access } from 'node:fs/promises';
import { constants } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { STORIES_DIR } from './config.js';
import { scanLibrary, sanitize } from './storage.js';

const __dirname = dirname(fileURLToPath(import.meta.url));

export async function generateUI() {
  const tree = await scanLibrary();
  const enriched = await enrich(tree);

  const manifest =
    `// Generado automáticamente. No editar a mano.\n` +
    `window.STORIES_GENERATED_AT = ${JSON.stringify(new Date().toISOString())};\n` +
    `window.STORIES_DATA = ${JSON.stringify(enriched, null, 2)};\n`;

  await writeFile(join(STORIES_DIR, 'manifest.js'), manifest, 'utf8');

  const html = await readFile(join(__dirname, '..', 'web', 'index.template.html'), 'utf8');
  await writeFile(join(STORIES_DIR, 'index.html'), html, 'utf8');

  const totals = countStories(enriched);
  return { ...totals, path: join(STORIES_DIR, 'index.html') };
}

/** Añade rutas relativas de media y miniatura a cada historia. */
async function enrich(tree) {
  const out = {};
  for (const [username, dates] of Object.entries(tree)) {
    out[username] = {};
    for (const [date, stories] of Object.entries(dates)) {
      out[username][date] = [];
      for (const s of stories) {
        const dir = `${encodeURIComponent(sanitize(username))}/${encodeURIComponent(date)}`;
        const mediaRel = s.media_file ? `${dir}/${encodeURIComponent(s.media_file)}` : null;

        let thumbRel = null;
        if (s.media_type === 'video' && s.media_file) {
          const base = s.media_file.replace(/\.[^.]+$/, '');
          const thumbName = `${base}_thumb.jpg`;
          if (await fileExists(join(STORIES_DIR, sanitize(username), date, thumbName))) {
            thumbRel = `${dir}/${encodeURIComponent(thumbName)}`;
          }
        }

        out[username][date].push({ ...s, media_rel: mediaRel, thumb_rel: thumbRel });
      }
    }
  }
  return out;
}

function countStories(tree) {
  let creators = 0;
  let stories = 0;
  for (const dates of Object.values(tree)) {
    creators++;
    for (const list of Object.values(dates)) stories += list.length;
  }
  return { creators, stories };
}

async function fileExists(p) {
  try {
    await access(p, constants.F_OK);
    return true;
  } catch {
    return false;
  }
}
