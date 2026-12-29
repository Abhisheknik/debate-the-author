# Debate the Author

> **Don't just summarize books. Defend what you read out loud.**
>
> Built for the **Sarvam AI Year-End Hackathon — Read More Books Track**.
>
> **[Try Live Demo](https://debate-the-author.vercel.app/)** · **[Watch 2-Min Demo](https://drive.google.com/file/d/1tTivVHlbdVP5_rlRbQSUz2qkr1dGbD46/view?usp=sharing)**

---

## What It Does

Most reading apps give you a 5-bullet summary. It feels productive, and you forget 80% of it by Friday.

**Debate the Author** flips that around: you snap a page from a book (or pick/search a chapter), explain what you learned **out loud in 3 quick voice turns**, and get a **Blind-Spot Radar card** showing:
- What you got right
- What you missed (with the exact quote from the book)
- One thing to fix (with what you actually said)
- 3 simple takeaways + a 15-second audio recap + a 2-turn Rematch

No login required. Everyone gets **5 free debates**, or can paste their own Sarvam API key in the browser.

---

## How It Works (3 Simple Steps)

1. **Pick a chapter (`/`)**
   - Snap a photo of a physical book page or upload a PDF
   - Search any book via **Open Library**
   - Paste Kindle/Notion highlights or **dictate notes** by voice
   - Or tap a built-in sample (*Atomic Habits*, *The Psychology of Money*, *Wings of Fire*)
   - Choose one of **12 languages** (10 official Indian languages + English & Hinglish) and a sparring partner: **The Author**, **The Skeptic**, or a **10-Year-Old**

2. **Defend it out loud (`/debate`)**
   - The AI asks 1 sharp question in your language and speaks it back to you
   - Tap the mic to answer (live waveform + visible transcript)
   - Back-and-forth sparring for strictly **3 turns**

3. **See your Blind-Spot Radar (`/radar`)**
   - Recall score (`/10`), 4 mastery bars (*Recall, Depth, Clarity, Defense*), and **Sarvam Prism** probability check
   - Calm side-by-side layout in warm **Parchment Light** and **Midnight Reading Dark** modes
   - 1-tap **Translate**, **15s Audio Debrief**, **PNG download**, **`𝕏 Post`**, **Share**, or **2-turn Rematch**

Completed debates are saved locally on **Your Bookshelf** with **Due** and **Review** reminders.

---

## 7 Sarvam AI Products Used

| Sarvam Product | What It Does in the App | API Route |
|---|---|---|
| **Document AI** | Reads uploaded book photos & PDFs in reading order | `POST /api/sessions` |
| **Saaras STT** (`codemix`) | Transcribes natural spoken answers across Indian languages | `POST /api/sessions/[id]/turn` |
| **Sarvam 105B** | Generates debate questions, critiques & Radar feedback | `sessions`, `turn`, `finish` |
| **Bulbul TTS** *(Sarvam's latest TTS model)* | Speaks replies, greetings & 15s recaps in 10 Indian languages | `sessions`, `turn`, `POST /api/tts` |
| **Sarvam Prism** | Scores answers with calibrated probabilities in parallel | `POST /api/sessions/[id]/finish` |
| **Sarvam Translate** | Translates book quotes into your chosen language in 1 tap | `POST /api/translate` |
| **Sarvam Dictate** | Turns spoken notes into clean, punctuated text | `POST /api/dictate` |

> Tip: Toggle **Show API Flow** in the header on any page to see live/demo status and latency for each call.

### Supported Languages
**English · Hinglish · Hindi · Marathi · Tamil · Telugu · Bengali · Kannada · Gujarati · Malayalam · Punjabi · Odia**
*(Tapping any language switches the full UI and plays a native spoken greeting.)*

---

## Run It Locally (2 Minutes)

### 1. Clone and install
```bash
git clone https://github.com/Abhisheknik/debate-the-author.git
cd debate-the-author
npm install
```

### 2. Add your API key
Create a free key in the [Sarvam Dashboard](https://dashboard.sarvam.ai). One shared key works for all 7 products.

```bash
cp .env.example .env.local
```

Inside `.env.local`, set:
```env
SARVAM_API_KEY=your_sarvam_api_key_here
```

*(Optional: per-product keys `SARVAM_DOC_AI_API_KEY`, `SARVAM_STT_API_KEY`, `SARVAM_LLM_API_KEY`, and `SARVAM_TTS_API_KEY` are also supported and fall back to `SARVAM_API_KEY`.)*

### 3. Start the app
```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).
*(Without an API key, the app still runs cleanly in demo preview mode.)*

---

## Security & API Keys
- `.env` and `.env.local` are **git-ignored** — only `.env.example` (placeholders) is committed.
- No API keys or secrets are hardcoded anywhere in the source code.
- Users who paste their own key (**BYOK**) store it only in their own browser and send it via the `x-sarvam-api-key` request header; it is never saved on the server.
- Built-in free demo limit: **5 debates** per visitor (cookie + `localStorage` + per-IP safeguard).

---

## Phone Testing & Deployment
- **Phone testing:** Camera & microphone require **HTTPS** on mobile browsers. Use the deployed Vercel link for the smoothest test.
- **Deploy to Vercel:** Import this repo at [vercel.com/new](https://vercel.com/new), add `SARVAM_API_KEY` in Environment Variables, and deploy.

---

## Folder Map

```text
src/
├── app/
│   ├── page.tsx               # Home: Snap / Search / Paste / Dictate + Bookshelf
│   ├── debate/page.tsx        # 3-turn live voice debate room
│   ├── radar/page.tsx         # Side-by-side Blind-Spot Radar & 2-turn Rematch
│   ├── opengraph-image.tsx    # Dynamic social link preview card
│   └── api/
│       ├── books/search/      # Open Library book search
│       ├── dictate/           # Sarvam Dictate voice-to-notes
│       ├── sessions/          # Start, turn, and finish debate routes
│       ├── translate/         # Sarvam Translate quote translation
│       └── tts/               # Parallel Bulbul TTS audio
├── components/
│   ├── AudioPlayer.tsx        # Audio playback with browser speech fallback
│   ├── MicRecorder.tsx        # Voice recording + live waveform meter
│   ├── DictateButton.tsx      # Speak-to-notes button
│   ├── RadarCard.tsx          # Score card, feedback, PNG export & Post to X
│   ├── ApiKeyModal.tsx        # Bring Your Own Key modal
│   └── ThemeToggle.tsx        # Light / Midnight Reading dark mode toggle
└── lib/
    ├── sarvam.ts              # Shared Sarvam SDK clients & safe fallbacks
    ├── prompts.ts             # Plain-English sparring & grading prompts
    ├── i18n.ts                # Full 12-language bilingual UI strings
    ├── byok.ts                # Credit & BYOK browser helpers
    └── samples.ts             # 3 built-in starter chapters
```

---

## Scripts

```bash
npm run dev      # Start dev server
npm run lint     # Run ESLint
npm run build    # Check TypeScript & build for production
```
