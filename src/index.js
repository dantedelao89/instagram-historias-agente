#!/usr/bin/env node
/**
 * Orquestador principal — Instagram Historias Agente.
 *
 * Flujo:
 *   1) Apify   → extrae historias de las cuentas configuradas.
 *   2) Storage → descarga el multimedia y organiza /stories/{user}/{fecha}/.
 *   3) IA      → analiza cada historia nueva con OpenRouter/Gemini.
 *   4) UI      → regenera la interfaz HTML local.
 *
 * Uso:
 *   node src/index.js                  # usa accounts.json
 *   node src/index.js cuenta1 cuenta2  # cuentas por línea de comandos
 *   node src/index.js --solo-ui        # solo regenera la interfaz
 */

import { loadConfig, requireApify, requireOpenRouter, STORIES_DIR } from './config.js';
import { fetchStories } from './apify.js';
import {
  downloadMedia,
  analysisExists,
  saveAnalysis,
  mediaPath,
} from './storage.js';
import { analyzeStory } from './analyze.js';
import { generateUI } from './ui.js';
import { mkdir } from 'node:fs/promises';

const c = {
  reset: '\x1b[0m', dim: '\x1b[2m', bold: '\x1b[1m',
  green: '\x1b[32m', yellow: '\x1b[33m', red: '\x1b[31m',
  blue: '\x1b[34m', cyan: '\x1b[36m',
};
const log = (...a) => console.log(...a);
const ok = (m) => log(`${c.green}✓${c.reset} ${m}`);
const info = (m) => log(`${c.cyan}›${c.reset} ${m}`);
const warn = (m) => log(`${c.yellow}!${c.reset} ${m}`);
const fail = (m) => log(`${c.red}✗${c.reset} ${m}`);

async function main() {
  const args = process.argv.slice(2);
  const soloUI = args.includes('--solo-ui');
  const usernames = args.filter((a) => !a.startsWith('--'));

  log(`\n${c.bold}📸 Instagram Historias Agente${c.reset}\n`);
  await mkdir(STORIES_DIR, { recursive: true });

  const cfg = await loadConfig(usernames);

  if (soloUI) {
    info('Regenerando solo la interfaz…');
    const ui = await generateUI();
    ok(`Interfaz lista: ${ui.creators} creador(es), ${ui.stories} historia(s).`);
    log(`\n  Abre: ${c.blue}${ui.path}${c.reset}\n`);
    return;
  }

  requireApify(cfg);
  requireOpenRouter(cfg);

  log(`${c.dim}Cuentas:${c.reset} ${cfg.usernames.map((u) => '@' + u).join(', ')}`);
  log(`${c.dim}Máx. historias por cuenta:${c.reset} ${cfg.maxStoriesPerUser}\n`);

  // ---- Módulo 1: Apify ----
  info('Extrayendo historias desde Apify…');
  let stories;
  try {
    stories = await fetchStories(cfg);
  } catch (e) {
    fail(`Apify falló: ${e.message}`);
    process.exitCode = 1;
    return;
  }
  ok(`${stories.length} historia(s) recibida(s) de Apify.`);
  if (!stories.length) {
    warn('No hay historias activas en este momento. Regenerando interfaz con lo existente.');
    await generateUI();
    return;
  }

  // ---- Módulo 2 + 3: descarga + análisis (saltando lo ya procesado) ----
  const stats = { descargadas: 0, yaDescargadas: 0, analizadas: 0, yaAnalizadas: 0, errores: 0 };

  for (const [i, story] of stories.entries()) {
    const tag = `${c.dim}[${i + 1}/${stories.length}]${c.reset} @${story.username} · ${story.story_id}`;

    // Idempotencia: si el JSON existe, no reprocesar.
    if (await analysisExists(story)) {
      stats.yaAnalizadas++;
      log(`  ${tag} ${c.dim}— ya analizada, se omite${c.reset}`);
      continue;
    }

    try {
      const dl = await downloadMedia(story);
      dl.skipped ? stats.yaDescargadas++ : stats.descargadas++;
      log(`  ${tag} ${c.dim}— ${dl.skipped ? 'media existente' : 'media descargada'}${c.reset}`);

      const analysis = await analyzeStory(cfg, story);
      await saveAnalysis(story, analysis);
      stats.analizadas++;
      ok(`  ${tag} — analizada`);
    } catch (e) {
      stats.errores++;
      fail(`  ${tag} — ${e.message}`);
    }
  }

  // ---- Módulo 4: UI ----
  info('Generando interfaz HTML…');
  const ui = await generateUI();
  ok(`Interfaz lista: ${ui.creators} creador(es), ${ui.stories} historia(s).`);

  log(`\n${c.bold}Resumen${c.reset}`);
  log(`  Analizadas nuevas: ${c.green}${stats.analizadas}${c.reset}`);
  log(`  Ya estaban analizadas: ${stats.yaAnalizadas}`);
  log(`  Media descargada: ${stats.descargadas} (existentes: ${stats.yaDescargadas})`);
  if (stats.errores) log(`  Errores: ${c.red}${stats.errores}${c.reset}`);
  log(`\n  Abre la interfaz: ${c.blue}${ui.path}${c.reset}`);
  log(`  ${c.dim}(o ejecuta: npm run open)${c.reset}\n`);
}

main().catch((e) => {
  fail(e.message);
  console.error(c.dim + (e.stack || '') + c.reset);
  process.exitCode = 1;
});
