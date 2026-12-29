# Debate the Author

> **Sarvam AI Year-End Hackathon — Read More Books Track**
> Don't just summarize books. **Defend what you read out loud in 3 voice turns** across **10 official Indian languages (+ English & Hinglish)** — powered by **7 live Sarvam AI products**.
>
> **[🌐 Open Live Demo](https://debate-the-author.vercel.app/)** · **[▶ Watch Demo Video](https://drive.google.com/file/d/1elGa_pZDmhl0nIIKO3lF_BgYkHO9ctO9/view)**

---

## Why This Exists

Most AI book apps give you a 5-bullet summary. It feels productive, yet creates an *illusion of competence* — most readers forget what they read within days.

Cognitive psychology shows the opposite works far better: **active recall (retrieval practice)** produces roughly **50% higher 1-week retention** than passive rereading *(Roediger & Karpicke, 2006)*.

**Debate the Author** turns any book page, PDF, or Kindle highlight into a crisp **3-minute voice sparring session** in the language you actually think in.

---

## How to Approach the Product (3 Easy Steps)

1. **Choose a Chapter Source (`/`)**
   - **Snap or upload** a photo of a physical book page or PDF (*Document AI* extracts the text)
   - **Search any book** via the legal **Open Library** integration
   - **Paste or dictate notes** (Kindle highlights, Notion notes, or voice notes cleaned with **Sarvam Dictate**)
   - **Pick a built-in sample** (*Atomic Habits Ch. 1*, *The Psychology of Money Ch. 1*, or *Wings of Fire Ch. 1*)
   - Choose any of **12 languages** (10 official Indian languages + English & Hinglish) — tapping a language switches the full bilingual UI and plays a **native spoken greeting** — plus a sparring persona: **The Author**, **The Skeptic**, or **10-Year-Old** (Feynman clarity mode).
2. **Defend It Out Loud (`/debate`)**
   - The persona opens with 1 sharp question spoken via **Sarvam's latest TTS model**.
   - Tap to speak (live mic waveform!) or click **"Try sample voice answer"** for silent testing.
   - **Saaras (`codemix`)** transcribes your natural mixed-language speech and displays it right on screen.
   - **Sarvam 105B** critiques your answer immediately while the follow-up voice loads in parallel — strictly capped at **3 turns**.
3. **Review Your Blind-Spot Radar (`/radar`)**
   - Clean side-by-side desktop layout (single-column on mobile) in both warm **Parchment Light** and **Midnight Reading Dark** modes.
   - Get a recall score (`/10`), **4-dimension mastery bars** (*Recall · Depth · Clarity · Defense*), and **Sarvam Prism** calibrated probabilities (*Thesis % · Error risk % · depth*).
   - See **What You Got Right** (emerald), **What You Missed** (amber) with the **verbatim `BOOK` quote**, optional **One Thing to Fix** (red) with your **`YOU` quote**, and **3-Point Takeaways**.
   - Tap **`Translate`** (**Sarvam Translate**), **`Listen to 15s Blind-Spot Debrief`** (**Sarvam's latest TTS model**), **`PNG`** export, **1-tap `𝕏 Post`**, or **`Rematch Blind Spot`** for a focused 2-turn rematch.

Every completed debate saves locally to **Your Bookshelf** with **`Due`** (3+ days) and **`Review`** (`< 7/10`) badges for spaced repetition.

---

## 7 Sarvam AI Products Working Together

| Product | Model / Endpoint | Where It Runs | What It Does |
|---|---|---|---|
| **Document AI** | `sarvam-vision-v1` (`client.docAi.parse`) | `POST /api/sessions` | Reads uploaded book photos & PDFs in reading order |
| **Saaras STT** | `saaras:v4`, `mode: "codemix"` | `POST /api/sessions/[id]/turn` | Transcribes spoken English, Hinglish & Indic answers |
| **Sarvam 105B** | `sarvam-105b-conversations` | `sessions`, `turn`, `finish` | Drives persona follow-ups & Blind-Spot Radar JSON |
| **Bulbul TTS** | `Sarvam's latest TTS model` (fallback `bulbul:v3`) | `sessions`, `turn`, `POST /api/tts` | Fast native voices across 10 official Indian languages |
| **Sarvam Prism** | `sarvam-prism` (`client.decisions.create`) | `POST /api/sessions/[id]/finish` | Parallel calibrated probability scoring (`Thesis %`, `Error risk %`, `depth`) |
| **Sarvam Translate** | `client.text.translate` | `POST /api/translate` | 1-tap verbatim quote translation into your language |
| **Sarvam Dictate** | `client.dictate.transcribe` (`preset: "clean"`) | `POST /api/dictate` | Turns spoken chapter notes into clean, punctuated text in `Paste notes` |

> Toggle **Show API Flow** in the header on any screen to inspect live status (`● live` vs `○ demo`) and latency for every call.

### Supported Languages (10 Official Indian Languages + English & Hinglish)
Hindi · Marathi · Tamil · Telugu · Bengali · Kannada · Gujarati · Malayalam · Punjabi · Odia · English · Hinglish

---

## Quick Start (Local Setup in 2 Minutes)

### 1. Clone & install
```bash
git clone https://github.com/Abhisheknik/debate-the-author.git
cd debate-the-author
npm install
```

### 2. Add your Sarvam AI API key
Get a key from the [Sarvam Dashboard](https://dashboard.sarvam.ai). **One key works across all 7 products.**

```bash
cp .env.example .env.local
```

Open `.env.local` and set:
```env
SARVAM_API_KEY=your_sarvam_api_key_here
```

*(Optional: you can also set product-specific keys `SARVAM_DOC_AI_API_KEY`, `SARVAM_STT_API_KEY`, `SARVAM_LLM_API_KEY`, or `SARVAM_TTS_API_KEY`; each falls back to `SARVAM_API_KEY` automatically.)*

### 3. Run locally
```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).
- Without a key, the app still runs cleanly in **demo preview mode**.
- On the live site, visitors get **5 free demo debates** (persisted via cookie + `localStorage` + per-IP safeguard), or can click the header **Credits / Key** pill to **Bring Your Own Key** (stored only in their browser).

---

## Testing on Your Phone

Camera capture and microphone recording require **HTTPS** on mobile browsers (iOS Safari & Android Chrome block the mic over plain HTTP).

- **Recommended:** Deploy to Vercel (gives instant HTTPS + PWA home-screen install via `public/manifest.json`).
- **Local tunnel option:** Run `npx localtunnel --port 3000` and open the `https://` URL on your phone.

---

## Deploy to Vercel

1. Push this repository to GitHub.
2. Import it at [vercel.com/new](https://vercel.com/new).
3. Add **`SARVAM_API_KEY`** under **Project Settings → Environment Variables**.
4. Click **Deploy**.

Sessions automatically rehydrate from a compact client snapshot across serverless cold starts, so debates never fail with `404` mid-turn.

---

## Project Structure

```text
debate-the-author/
├── .env.example
├── public/
│   ├── icon.svg
│   └── manifest.json             # PWA metadata for mobile install
├── src/
│   ├── lib/
│   │   ├── sarvam.ts             # Shared SDK clients + all 6 Sarvam helpers & fallbacks
│   │   ├── byok.ts               # Client BYOK key + 5-debate credit persistence
│   │   ├── store.ts              # In-memory Map session store (with snapshot fallback)
│   │   ├── samples.ts            # Atomic Habits Ch.1 & Psychology of Money Ch.1
│   │   ├── prompts.ts            # Persona, follow-up & Blind-Spot Radar JSON prompts
│   │   └── types.ts              # 10 languages, Sarvam's latest TTS model voices & shared types
│   ├── components/
│   │   ├── AudioPlayer.tsx       # Waveform audio player + Web Speech fallback
│   │   ├── MicRecorder.tsx       # MediaRecorder + live volume meter + sample fallback
│   │   ├── RadarCard.tsx         # Prism strip, quote translate, 15s debrief & PNG export
│   │   └── ApiKeyModal.tsx       # Bring Your Own Key modal
│   └── app/
│       ├── layout.tsx            # Responsive paper-desk shell (phone → desktop)
│       ├── page.tsx              # Hero + Snap / Paste / Samples + Bookshelf
│       ├── debate/page.tsx       # Live 3-turn voice debate room
│       ├── radar/page.tsx        # Blind-Spot Radar receipt + 2-turn Rematch
│       └── api/
│           ├── sessions/route.ts             # POST: Document AI -> 105B -> Bulbul
│           ├── sessions/[id]/turn/route.ts   # POST: Saaras -> 105B (deferTts option)
│           ├── sessions/[id]/finish/route.ts # POST: 105B + Sarvam Prism in parallel
│           ├── tts/route.ts                  # POST: Parallel Sarvam's latest TTS model audio
│           └── translate/route.ts            # POST: Sarvam Translate for quotes
└── README.md
```

---

## Scripts

```bash
npm run dev      # Start local dev server
npm run lint     # Run ESLint
npm run build    # Verify TypeScript & production build
```
