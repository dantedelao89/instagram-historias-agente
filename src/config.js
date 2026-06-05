import 'dotenv/config';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const __dirname = dirname(fileURLToPath(import.meta.url));
export const ROOT = join(__dirname, '..');
export const STORIES_DIR = join(ROOT, 'stories');

const MAX_ACCOUNTS = 5;

/**
 * Carga la configuración del sistema combinando variables de entorno,
 * accounts.json y los argumentos pasados por línea de comandos.
 *
 * @param {string[]} cliUsernames usernames pasados como argumentos del CLI
 */
export async function loadConfig(cliUsernames = []) {
  let fileCfg = { usernames: [], maxStoriesPerUser: 20 };
  try {
    const raw = await readFile(join(ROOT, 'accounts.json'), 'utf8');
    fileCfg = { ...fileCfg, ...JSON.parse(raw) };
  } catch {
    // accounts.json es opcional si se pasan usernames por CLI
  }

  const usernames = (cliUsernames.length ? cliUsernames : fileCfg.usernames)
    .map((u) => String(u).trim().replace(/^@/, ''))
    .filter(Boolean);

  if (usernames.length === 0) {
    throw new Error(
      'No hay cuentas que monitorear. Define "usernames" en accounts.json o pásalos por línea de comandos.'
    );
  }
  if (usernames.length > MAX_ACCOUNTS) {
    throw new Error(
      `Máximo ${MAX_ACCOUNTS} cuentas por ejecución. Recibidas: ${usernames.length}.`
    );
  }

  return {
    usernames,
    maxStoriesPerUser: Number(fileCfg.maxStoriesPerUser) || 20,
    apify: {
      token: process.env.APIFY_API_TOKEN || '',
      actorId: process.env.APIFY_ACTOR_ID || 'apify~instagram-scraper',
    },
    openrouter: {
      apiKey: process.env.OPENROUTER_API_KEY || '',
      model: process.env.OPENROUTER_MODEL || 'google/gemini-2.5-flash',
      siteUrl: process.env.OPENROUTER_SITE_URL || 'http://localhost',
      appName: process.env.OPENROUTER_APP_NAME || 'Instagram Historias Agente',
    },
  };
}

/** Valida que existan las credenciales necesarias para una fase. */
export function requireApify(cfg) {
  if (!cfg.apify.token) {
    throw new Error('Falta APIFY_API_TOKEN en el entorno (.env).');
  }
}

export function requireOpenRouter(cfg) {
  if (!cfg.openrouter.apiKey) {
    throw new Error('Falta OPENROUTER_API_KEY en el entorno (.env).');
  }
}
