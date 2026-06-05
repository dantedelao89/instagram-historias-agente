/**
 * Módulo 3 — Análisis con IA (OpenRouter + Gemini).
 *
 * Para cada historia se envía el archivo multimedia (imagen o video) junto con
 * los metadatos de Apify al modelo multimodal, que devuelve un análisis
 * estructurado en JSON. El análisis siempre se devuelve en español.
 */

import { readFile, writeFile, stat, mkdir, access } from 'node:fs/promises';
import { constants } from 'node:fs';
import { join, dirname, extname, basename } from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { mediaPath, sanitize } from './storage.js';

const exec = promisify(execFile);
const OPENROUTER_URL = 'https://openrouter.ai/api/v1/chat/completions';

// Límite de tamaño del archivo a enviar (base64 infla ~33%).
const MAX_UPLOAD_BYTES = 18 * 1024 * 1024;

const MIME = {
  '.mp4': 'video/mp4',
  '.mov': 'video/quicktime',
  '.webm': 'video/webm',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
};

/**
 * Analiza una historia y devuelve el objeto de análisis estructurado.
 * @param {object} cfg
 * @param {object} story historia normalizada
 */
export async function analyzeStory(cfg, story) {
  const file = mediaPath(story);
  const ext = extname(file).toLowerCase();
  const isVideo = story.media_type === 'video' || /\.(mp4|mov|webm)$/i.test(ext);

  // Para videos generamos una miniatura local que usará la interfaz.
  if (isVideo) {
    await generateThumbnail(file).catch(() => {});
  }

  const uploadFile = await prepareUpload(file, isVideo);
  const dataUrl = await toDataUrl(uploadFile, ext);

  const prompt = buildPrompt(story, isVideo);
  const content = [
    { type: 'text', text: prompt },
    { type: 'image_url', image_url: { url: dataUrl } },
  ];

  const body = {
    model: cfg.openrouter.model,
    messages: [{ role: 'user', content }],
    response_format: { type: 'json_object' },
    temperature: 0.2,
  };

  const res = await fetch(OPENROUTER_URL, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${cfg.openrouter.apiKey}`,
      'Content-Type': 'application/json',
      'HTTP-Referer': cfg.openrouter.siteUrl,
      'X-Title': cfg.openrouter.appName,
    },
    body: JSON.stringify(body),
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`OpenRouter ${res.status}: ${errText.slice(0, 500)}`);
  }

  const json = await res.json();
  const text = json?.choices?.[0]?.message?.content ?? '';
  return parseJson(text);
}

/**
 * Si el archivo es demasiado grande, lo recomprime con ffmpeg a una resolución
 * menor antes de enviarlo. Devuelve la ruta del archivo a subir.
 */
async function prepareUpload(file, isVideo) {
  const { size } = await stat(file);
  if (size <= MAX_UPLOAD_BYTES) return file;
  if (!isVideo) return file; // imágenes grandes se envían tal cual

  const compressed = join(dirname(file), `.${basename(file)}.compressed.mp4`);
  try {
    await exec('ffmpeg', [
      '-y',
      '-i', file,
      '-vf', "scale='min(720,iw)':-2",
      '-c:v', 'libx264',
      '-crf', '30',
      '-preset', 'veryfast',
      '-c:a', 'aac',
      '-b:a', '96k',
      compressed,
    ]);
    return compressed;
  } catch {
    // Si ffmpeg falla, enviamos el original y dejamos que la API decida.
    return file;
  }
}

/** Genera {story_id}_thumb.jpg junto al video, para la previsualización en la UI. */
export async function generateThumbnail(videoPath) {
  const thumb = join(
    dirname(videoPath),
    `${basename(videoPath, extname(videoPath))}_thumb.jpg`
  );
  try {
    await access(thumb, constants.F_OK);
    return thumb; // ya existe
  } catch {
    /* generar */
  }
  await exec('ffmpeg', [
    '-y',
    '-ss', '0.5',
    '-i', videoPath,
    '-frames:v', '1',
    '-vf', "scale='min(640,iw)':-2",
    thumb,
  ]);
  return thumb;
}

async function toDataUrl(file, ext) {
  const realExt = extname(file).toLowerCase() || ext;
  const mime = MIME[realExt] || 'application/octet-stream';
  const buf = await readFile(file);
  return `data:${mime};base64,${buf.toString('base64')}`;
}

function buildPrompt(story, isVideo) {
  const meta = {
    username: story.username,
    uploaded_at: story.uploaded_at,
    media_type: story.media_type,
    mentions: story.mentions,
    hashtags: story.hashtags,
    locations: story.locations,
    music: story.music,
    links: story.links,
    attached_posts: story.attached_posts,
  };

  const camposImagen = `
  "descripcion_visual": "Qué se ve en pantalla: escena, personas, objetos, colores dominantes, composición.",
  "texto_en_pantalla": "Todo el texto visible transcrito literalmente. Cadena vacía si no hay texto.",
  "idioma_detectado": "Idioma del texto en pantalla (ej: 'español', 'inglés').",
  "traduccion_español": "Traducción completa al español del texto en pantalla si no estaba en español; si ya estaba en español, repite el texto.",
  "gancho": "El gancho de apertura que usa y por qué funciona.",
  "llamado_a_la_accion": "CTA detectado, o null si no existe.",
  "formato_narrativo": "Tipo de historia: educativa, emocional, testimonial, oferta, entretenimiento, etc.",
  "elementos_de_confianza": "Logos, cifras, testimonios, certificaciones visibles. Array de cadenas.",
  "parametros_de_produccion": "Tipografía, paleta de colores, uso de stickers/GIFs, ratio de texto vs imagen.",
  "puntuacion_persuasion": "Número entero del 1 al 10.",
  "puntuacion_persuasion_justificacion": "Justificación de una línea de la puntuación."`;

  const camposVideo = `,
  "transcripcion_audio": "Transcripción literal del audio hablado. Si el audio NO tiene voz (solo música o silencio), indícalo explícitamente con el texto: 'Sin voz: solo música/sonido ambiente.'",
  "idioma_audio": "Idioma detectado en el audio, o null si no hay voz.",
  "traduccion_audio_español": "Traducción al español del audio si aplica; null si no hay voz o ya está en español.",
  "ritmo_narrativo": "Lento, Medio o Rápido — con una observación sobre cortes y pacing.",
  "musica_de_fondo": "Nombre y artista si hay música (complementa con el campo 'music' de los metadatos). null si no hay.",
  "tono_emocional": "Emoción predominante: urgencia, inspiración, miedo, humor, confianza, etc."`;

  return `Eres un analista experto en inteligencia competitiva de contenido de Instagram Stories.
Analiza el archivo multimedia adjunto (${isVideo ? 'VIDEO' : 'IMAGEN'}) de una historia de Instagram para extraer patrones de persuasión y venta.

Metadatos de Apify de esta historia (úsalos como contexto adicional):
${JSON.stringify(meta, null, 2)}

Devuelve EXCLUSIVAMENTE un objeto JSON válido (sin texto adicional, sin markdown) con esta forma exacta:
{${camposImagen}${isVideo ? camposVideo : ''}
}

Reglas obligatorias:
- TODO el análisis debe estar en español, sin importar el idioma original del contenido.
- Transcribe el texto/audio en su idioma original en los campos correspondientes y ofrece la traducción al español en los campos de traducción.
- No inventes datos que no estén en el contenido. Usa null o cadena vacía cuando corresponda.
- Responde solo con el JSON.`;
}

/** Extrae y parsea el JSON de la respuesta del modelo, tolerando ```json fences. */
function parseJson(text) {
  if (!text) throw new Error('Respuesta vacía del modelo.');
  let t = text.trim();
  const fence = t.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fence) t = fence[1].trim();
  try {
    return JSON.parse(t);
  } catch {
    const first = t.indexOf('{');
    const last = t.lastIndexOf('}');
    if (first !== -1 && last !== -1) {
      return JSON.parse(t.slice(first, last + 1));
    }
    throw new Error('No se pudo parsear el JSON del análisis.');
  }
}
