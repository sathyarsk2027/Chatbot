# ✦ Voice Assistant

A ChatGPT-style voice chatbot built with **Flask** and the **Google Gemini API**.
Type or speak your question, and get structured answers with real Markdown —
headings, code blocks with copy buttons, lists, quotes — plus read-aloud
playback, saved conversation history, and three colour themes.

---

## Features

### 💬 Chat
- **Markdown rendering** — `#` headings, fenced code blocks with a language
  badge and a **Copy** button, bulleted/numbered lists, blockquotes,
  horizontal rules, links, bold/italic/inline code. All output is HTML-escaped
  first, so model output can never inject scripts.
- **Image generation** — ask for a picture ("generate an image of a cat",
  "draw a house", "photo of the moon") and Gemini renders it inline with a
  caption. Set `GEMINI_IMAGE_MODEL` in `.env` to pick a different image model.
- **Conversation history** — every chat is saved to `localStorage`, titled
  automatically from your first message, and restored after a refresh. Open,
  switch, or delete chats from the sidebar.
- **Targeted replies** — if you switch chats while Gemini is still answering,
  the reply is stored in the chat it was asked in.

### 🎙️ Voice
- **Speech recognition** — click the microphone and speak (Chrome/Edge).
  Transcribed text lands in the composer for you to review and send.
- **Read Aloud** — every answer carries its own controls:
  `🔊 Read Aloud` · `🔊 Voice` · `⏹ Stop`
- **Voice replies** — toggle per-answer or globally; the state syncs across
  every message. Pick the reply language (English, Tamil, Hindi…).

### 🎨 Interface
- **Three themes** — ☀️ Light, 🌙 Dark, 🌑 Night. Your choice persists.
- **ChatGPT-style layout** — collapsible sidebar, sticky top bar, centred
  760px message column, floating composer with mic/send buttons.
- Smooth message animations, typing indicator, auto-scroll (with a scroll-away
  guard), custom scrollbars, focus-visible rings, and
  `prefers-reduced-motion` support.

---

## Tech stack

| Layer | Technology |
|---|---|
| Backend | Flask (Python) |
| AI | Google Gemini via `google-genai` |
| Frontend | Vanilla HTML / CSS / JS — no frameworks, no CDN |
| Secrets | `python-dotenv` (`.env` file, never committed) |

---

## Setup

### 1. Clone the repository

```powershell
git clone https://github.com/Sathya-rsk/Chatbot.git
cd Chatbot
```

### 2. Create a virtual environment

```powershell
python -m venv venv
.\venv\Scripts\activate        # Windows
# source venv/bin/activate     # macOS / Linux
```

### 3. Install dependencies

```powershell
pip install -r requirements.txt
```

### 4. Add your Gemini API key

Create a file named `.env` in the project root:

```
GEMINI_API_KEY=your_api_key_here
GEMINI_MODEL=gemini-3.5-flash-lite
GEMINI_IMAGE_MODEL=gemini-3.1-flash-image
```

Get a free key at **https://aistudio.google.com/apikey**.

`GEMINI_IMAGE_MODEL` is optional — it defaults to `gemini-3.1-flash-image`.

> `.env` is listed in `.gitignore` — it will never be pushed to GitHub.
> Don't hardcode the key in any `.py` file either.

### 5. Run the app

```powershell
python app.py
```

Open **http://127.0.0.1:5000** in your browser.

---

## Project structure

```
Chatbot/
├── app.py                  # Flask app: "/" page and "/chat" API route
├── requirements.txt        # flask, google-genai, python-dotenv
├── .env                    # API key + model  (local only, git-ignored)
├── .gitignore
├── templates/
│   └── index.html          # App shell: sidebar, top bar, chat, composer
├── static/
│   ├── style.css           # Themes (Light/Dark/Night), Markdown + UI styles
│   └── script.js           # Chat logic, Markdown renderer, voice, history
├── test_key.py             # Verifies the .env key loads
├── test_gemini.py          # Sends a test prompt to Gemini
├── test_image.py           # Probes which image models your key can use
├── test_image_helpers.py   # Unit tests for image intent + extraction
├── check_models.py         # Lists models available to your key
└── openspec/               # Design specs for the project
```

---

## How it works

1. The browser sends your message to `POST /chat` as JSON:
   `{ "message": "...", "language": "ta-IN" }`.
2. `app.py` validates it (non-empty, ≤ 10 000 chars, known language), then
   calls `client.models.generate_content()` with an optional system
   instruction to reply in the selected language.
3. The reply comes back as `{ "reply": "..." }` and is rendered by the
   in-house safe Markdown renderer in `script.js`.
4. The exchange is written to `localStorage`, so it survives a refresh.
5. If voice replies are on, `speakText()` reads the reply aloud — Markdown
   syntax is stripped first so it never reads `###` or backticks out loud.

---

## API reference

### `POST /chat`

| Field | Type | Required | Notes |
|---|---|---|---|
| `message` | string | ✅ | 1–10 000 characters |
| `language` | string | ❌ | `en-IN`, `en-US`, `ta-IN`, `hi-IN`, `te-IN`, `kn-IN` |

**Success** → `200`
```json
{ "reply": "Your answer, in Markdown." }
```

**Image request** → `200` (when the message asks for a picture)
```json
{ "reply": "A red apple.", "image": { "data": "<base64>", "mime": "image/png" } }
```

**Client error** → `400`
```json
{ "error": "Please enter a message" }
```

**Upstream error** → `502`
```json
{ "error": "API quota or rate limit exceeded.", "code": 429 }
```

---

## Troubleshooting

| Problem | Fix |
|---|---|
| `Gemini API key is missing in .env file` | Create `.env` in the project root with `GEMINI_API_KEY=...` and `GEMINI_MODEL=...` |
| `Gemini model is missing in .env file` | Add the `GEMINI_MODEL` line, e.g. `gemini-3.5-flash-lite` |
| `ModuleNotFoundError: No module 'flask'` | You're not in the venv — run `.\venv\Scripts\activate` first |
| `429 / quota exceeded` | Free-tier rate limit — wait a minute or upgrade your Gemini plan |
| `Image quota exceeded` | Image models have their own daily free-tier limit — wait for it to reset or enable billing in AI Studio |
| Microphone doesn't work | Speech recognition needs Chrome/Edge on `http://localhost` or HTTPS |
| UI looks unchanged after edits | Restart `python app.py` — Flask caches templates when debug is off |

---

## License

Free to use and modify.
