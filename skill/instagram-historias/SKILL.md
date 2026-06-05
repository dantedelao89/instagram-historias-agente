---
name: instagram-historias
description: >-
  Descarga y analiza las Instagram Stories de uno o varios usuarios para
  inteligencia competitiva (Apify + OpenRouter/Gemini). Extrae el multimedia, lo
  organiza por creador y fecha, lo analiza con IA en español (gancho, CTA, formato
  narrativo, puntuación de persuasión, transcripción de audio en videos, etc.) y
  genera una interfaz HTML navegable. USAR SIEMPRE que el usuario pida "descarga las
  historias de @usuario", "analiza las stories de [cuenta]", "qué está publicando
  [creador] en sus historias", "espía las historias de [marca]", "bájame las stories
  de [usuario]", "revisa las historias de la competencia", "analiza los stories de
  [nombre]", o cualquier variación de descargar/analizar/revisar/espiar Instagram
  Stories de una o más cuentas (máximo 5). También activar cuando el usuario solo
  pase un @usuario de Instagram con la intención de inspeccionar sus historias. NO
  usar para posts/reels normales del feed, ni para anuncios de la Meta Ad Library, ni
  para generar contenido propio.
---

# Instagram Historias — Descarga y Análisis

Opera el sistema local "Instagram Historias Agente" para descargar y analizar
Instagram Stories de cuentas de referencia y extraer patrones ganadores de
persuasión y venta.

## Ubicación del proyecto

El código vive en el repositorio clonado por el usuario. Para localizarlo, usa la
variable de entorno **`IG_HISTORIAS_DIR`** (la define el usuario al instalar; ver el
README del repo). Si no está definida, pregúntale al usuario dónde clonó el proyecto.

Las credenciales (Apify, OpenRouter) están en el `.env` de ese directorio. No las
pidas ni las regeneres; si faltan, el sistema mostrará un error claro indicándolo.

## Flujo

1. **Identifica los usernames** que pide el usuario. Quita el `@` inicial. Acepta de 1
   a 5 cuentas por corrida (límite del sistema). Si pide más de 5, procésalas en tandas.

2. **Ejecuta el sistema** desde el directorio del proyecto:

   ```bash
   cd "$IG_HISTORIAS_DIR" && node src/index.js <usuario1> <usuario2>
   ```

   El comando hace todo el pipeline: extrae con Apify → descarga el multimedia →
   analiza cada historia nueva con el modelo → regenera la interfaz HTML. Es
   **idempotente**: si una historia ya fue analizada (existe su `_analysis.json`), la
   omite, así que es seguro correrlo varias veces al día. Dale un timeout amplio
   (p. ej. 600000 ms): una corrida real tarda 1–4 minutos según el nº de historias y
   si son videos.

3. **Lee los análisis recién generados** y resume los hallazgos en español. Los JSON
   están en `stories/{username}/{YYYY-MM-DD}/{story_id}_analysis.json`; el análisis de
   IA está en el campo `analisis_ia`. Para encontrar los nuevos:

   ```bash
   find "$IG_HISTORIAS_DIR/stories/<usuario>" -name '*_analysis.json' -newermt '-15 minutes'
   ```

## Cómo resumir (esto es lo que aporta valor)

El objetivo es **mejorar la producción propia de historias y vender más**, no archivar.
El resumen debe ser accionable. Para cada cuenta:

- Cuántas historias activas había y cuántas se analizaron (vs. ya existentes).
- Por cada historia relevante: tipo (📷/🎬), el **gancho**, el **formato narrativo**, el
  **CTA** (o que no tiene), la **puntuación de persuasión** y el **idioma** (con
  traducción al español si venía en otro idioma).
- Para videos, destaca la **transcripción/traducción del audio**, el **ritmo** y el **tono**.
- Cierra con **1–3 patrones ganadores replicables** (lo más importante: qué copiar y por
  qué funciona).

Usa una tabla cuando haya varias historias; es más legible.

## Después del análisis

Ofrece abrir la interfaz visual:

```bash
cd "$IG_HISTORIAS_DIR" && npm run open
```

## Notas y manejo de casos

- **Sin historias activas:** las stories duran 24 h. Si Apify devuelve 0, no es un error;
  esa cuenta no tiene historias ahora. Avísalo con claridad.
- **Cuenta privada / inexistente:** Apify devolverá vacío o un error; repórtalo tal cual.
- **Solo regenerar la interfaz** (sin descargar nada): `node src/index.js --solo-ui`.
- **No edites** el código del proyecto salvo que el usuario lo pida; aquí solo lo operas.
- El análisis siempre sale en **español**, sin importar el idioma original del contenido.
