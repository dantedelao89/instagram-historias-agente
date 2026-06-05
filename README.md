# 📸 Instagram Historias Agente

Sistema **local** de descarga y análisis de Instagram Stories para **inteligencia competitiva**.
Monitorea de 1 a 5 cuentas de referencia bajo demanda, descarga sus historias, las analiza con IA
(OpenRouter + Gemini) y genera una interfaz HTML para extraer **patrones ganadores** y mejorar tu
propia producción de historias.

- ✅ Sin servidor backend. Sin base de datos. Todo vive en tu sistema de archivos.
- ✅ Análisis siempre **en español**, aunque el contenido original esté en otro idioma.
- ✅ **Idempotente**: no reprocesa ni vuelve a gastar tokens en historias ya analizadas.
- ✅ Incluye una **skill para Claude Code** que se activa con frases como *"analiza las historias de @cuenta"*.

> Las stories de Instagram duran 24 h, así que conviene correrlo 1–2 veces al día para no perder ninguna.

---

## 🧠 Qué analiza

Para cada historia genera un JSON estructurado en español:

**Imágenes y videos:** descripción visual, texto en pantalla (transcrito y traducido),
idioma, gancho de apertura, CTA, formato narrativo, elementos de confianza, parámetros de
producción y una **puntuación de persuasión (1–10)** con justificación.

**Solo videos (además):** transcripción del audio (con traducción), ritmo narrativo, música
de fondo y tono emocional. Si el video no tiene voz, lo indica explícitamente.

---

## 📦 Requisitos

| Requisito | Para qué | Cómo conseguirlo |
|---|---|---|
| **Node.js ≥ 18** | Ejecutar el sistema (usa `fetch` nativo) | https://nodejs.org |
| **ffmpeg** *(recomendado)* | Miniaturas de video y comprimir videos grandes | macOS: `brew install ffmpeg` · Ubuntu: `apt install ffmpeg` |
| **Cuenta de Apify** | Descargar las historias | https://console.apify.com/account/integrations (token gratis) |
| **API key de OpenRouter** | Analizar con IA | https://openrouter.ai/keys |

> Sin ffmpeg el sistema sigue funcionando, solo que no genera miniaturas de los videos.

---

## 🚀 Instalación (paso a paso)

```bash
# 1. Clona el repositorio
git clone https://github.com/<TU_USUARIO>/instagram-historias-agente.git
cd instagram-historias-agente

# 2. Instala dependencias
npm install

# 3. Crea tu archivo de variables de entorno
cp .env.example .env
```

**4. Edita `.env`** y pega tus dos llaves:

```env
APIFY_API_TOKEN=tu_token_de_apify
OPENROUTER_API_KEY=tu_key_de_openrouter
```

Los demás valores ya vienen con un buen default (el actor de Apify y el modelo de OpenRouter).
Puedes cambiar el modelo en `OPENROUTER_MODEL` por cualquiera de los multimodales de OpenRouter.

¡Listo! Ya puedes usarlo.

---

## ▶️ Uso

Define las cuentas a monitorear en [`accounts.json`](accounts.json) (máximo 5):

```json
{
  "usernames": ["cuenta1", "cuenta2"],
  "maxStoriesPerUser": 20
}
```

Y ejecuta:

```bash
npm start                          # usa accounts.json
node src/index.js natgeo nasa      # o pasa cuentas por línea de comandos
npm run ui                         # regenera SOLO la interfaz, sin descargar nada
npm run open                       # abre la interfaz en el navegador
```

Cuando termine, abre **`stories/index.html`** (doble clic). No necesita servidor.

### Qué hace cada corrida

1. **Apify** — extrae las historias activas de las cuentas.
2. **Local** — descarga el multimedia y lo organiza:
   ```
   stories/{username}/{YYYY-MM-DD}/{story_id}.mp4 | .jpg
                                   {story_id}_analysis.json
   ```
3. **IA** — analiza cada historia nueva y guarda su JSON en español.
4. **UI** — regenera la interfaz HTML.

Si una historia ya tiene su `_analysis.json`, se **omite** (no re-descarga ni gasta tokens).

---

## 🖼️ La interfaz

- **Barra lateral:** creadores y fechas en orden cronológico descendente.
- **Panel principal:** historias ordenadas por hora de publicación, con preview del medio
  (📷 imagen / 🎬 video), badge de persuasión y el análisis completo en tarjetas expandibles.
- Estética oscura, responsive. Los datos se embeben en `stories/manifest.js`, por eso funciona
  abriendo el HTML directamente, sin servidor ni configuración de CORS.

---

## 🤖 (Opcional) Skill para Claude Code

Si usas [Claude Code](https://claude.com/claude-code), puedes instalar la skill incluida para que
analice historias **con solo pedírselo en lenguaje natural** (*"analiza las stories de @marca"*).

```bash
# 1. Copia la skill a tu carpeta global de skills
cp -r skill/instagram-historias ~/.claude/skills/

# 2. Indícale a la skill dónde está este proyecto (añádelo a tu ~/.zshrc o ~/.bashrc)
echo 'export IG_HISTORIAS_DIR="'"$(pwd)"'"' >> ~/.zshrc
source ~/.zshrc
```

A partir de ahí, en cualquier sesión de Claude Code puedes decir cosas como:

> *"Descarga y analiza las historias de @pompeu.ia"*
> *"Qué está publicando natgeo en sus stories"*

…y la skill correrá el pipeline y te resumirá los **patrones ganadores** accionables.

---

## 📁 Estructura del proyecto

```
src/
  index.js     Orquestador / CLI
  config.js    Configuración y validación de credenciales
  apify.js     Módulo 1 — extracción y normalización
  storage.js   Módulo 2 — organización de archivos (idempotente)
  analyze.js   Módulo 3 — análisis multimodal con OpenRouter/Gemini
  ui.js        Módulo 4 — generación de la interfaz
web/
  index.template.html   Plantilla de la interfaz
skill/
  instagram-historias/  Skill opcional para Claude Code
accounts.json           Cuentas a monitorear
stories/                Salida (se genera; ignorada por git)
```

---

## 🔒 Seguridad

- Tu archivo `.env` (con las llaves) **está en `.gitignore`** y nunca se sube.
- La carpeta `stories/` (con el contenido descargado) también se ignora.
- Nunca pongas llaves reales en `.env.example` — ese archivo sí se versiona.

---

## ⚙️ Notas

- **Máximo 5 cuentas** por ejecución (límite intencional).
- Los videos grandes (> 18 MB) se recomprimen con ffmpeg antes de enviarse al modelo.
- Si cambias el actor de Apify y sus campos difieren, [`src/apify.js`](src/apify.js) ya mapea los
  alias más comunes (`videoUrl`, `displayUrl`, `takenAt`, etc.); añade ahí cualquier alias que falte.

---

## 📄 Licencia

MIT — úsalo, modifícalo y compártelo libremente.
