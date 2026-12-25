# Debate the Author

> **Sarvam AI Year-End Hackathon — Read More Books Track**
> Flip passive book summarizing into a crisp, 3-minute **active recall voice debate** across Indian languages.

## Core Flow

1. **Screen 1 — Snap / Pick (`/`)**: Snap a photo of a physical book page or upload a PDF (or pick a built-in sample chapter: *Atomic Habits Ch. 1* or *The Psychology of Money Ch. 1*), choose a language (`English | Hinglish | Hindi | Marathi`), and pick a sparring persona (`The Author | The Skeptic | 10-Year-Old`).
2. **Screen 2 — Voice Debate Room (`/debate`)**: The AI opens with 1 sharp question (text + spoken audio via **Bulbul v3**). You speak a 30–60s explanation (or tap **"Try sample voice answer"** for silent testing). **Saaras v4 (`codemix`)** transcribes, **Sarvam 105B** critiques against the chapter text, and asks sharp follow-ups — strictly capped at **3 turns**.
3. **Screen 3 — Blind-Spot Radar Card (`/radar`)**: A shareable receipt card showing your recall score (`/10`), persona survived, **Nailed It** (green), **Blind Spot** (amber), optional **Misconception** (red), and a **3-Point Takeaway Memory Card** with Copy / Share actions.

Toggle the **"Show API Flow"** pill in the header on any screen to inspect which Sarvam AI models power the current step and whether each call ran `live` or in `demo fallback` mode.

## Sarvam AI Architecture

| Step | Route | Sarvam AI Model (`sarvamai` SDK) |
|---|---|---|
| Page OCR | `POST /api/sessions` | Document AI (`client.docAi.parse` → `getStatus` → `getResults`) |
| Opening Question | `POST /api/sessions` | `sarvam-105b` (`client.chat.completions`) |
| Voice Question | `POST /api/sessions` | `bulbul:v3` (`client.textToSpeech.convert`) |
| Voice Transcription | `POST /api/sessions/[id]/turn` | `saaras:v4`, `mode: "codemix"` (`client.speechToText.transcribe`) |
| Critique & Follow-up | `POST /api/sessions/[id]/turn` | `sarvam-105b` + `bulbul:v3` |
| Blind-Spot Radar JSON | `POST /api/sessions/[id]/finish` | `sarvam-105b` (`response_format: { type: "json_object" }`) |

## Quick Start

```bash
npm install
cp .env.example .env.local
# Add your per-product Sarvam AI keys (or a single shared SARVAM_API_KEY fallback) inside .env.local
npm run dev
```

Supported server-side environment variables:

| Variable | Product |
|---|---|
| `SARVAM_DOC_AI_API_KEY` | Document AI (`sarvam-vision-v1`) |
| `SARVAM_STT_API_KEY` | Saaras STT (`saaras:v4`, `codemix`) |
| `SARVAM_LLM_API_KEY` | Sarvam 105B (`sarvam-105b`) |
| `SARVAM_TTS_API_KEY` | Bulbul TTS (`bulbul:v3`) |
| `SARVAM_API_KEY` | Optional shared fallback if any product key above is omitted |

Open [http://localhost:3000](http://localhost:3000). The UI renders inside a crisp centered mobile shell (`max-w-md`) even on desktop browsers, and includes `public/manifest.json` so you can install it to your phone home screen.

> **Note:** All Sarvam API keys are strictly server-side and never exposed to client components. If a key is not configured yet, that step gracefully runs in a clearly labeled **demo preview mode** so you can still test the full 3-turn flow end-to-end.

## Folder Structure

```text
debate-the-author/
├── .env.example
├── public/
│   ├── icon.svg
│   └── manifest.json
├── src/
│   ├── lib/
│   │   ├── sarvam.ts           # Shared SarvamAIClient singleton & API helpers
│   │   ├── store.ts            # Typed in-memory Map session store
│   │   ├── samples.ts          # Atomic Habits Ch.1 & Psychology of Money Ch.1
│   │   ├── prompts.ts          # Persona & Blind-Spot Radar JSON prompts
│   │   └── types.ts            # Shared TypeScript interfaces
│   ├── components/
│   │   ├── AudioPlayer.tsx     # Minimal waveform play/pause for Bulbul audio
│   │   ├── MicRecorder.tsx     # Tap-to-toggle MediaRecorder + timer + fallback
│   │   └── RadarCard.tsx       # Shareable Blind-Spot Radar receipt component
│   └── app/
│       ├── layout.tsx          # Mobile-first shell + Newsreader & Inter fonts
│       ├── page.tsx            # Screen 1: Snap / Pick / Language / Persona
│       ├── debate/page.tsx     # Screen 2: Live 3-Turn Voice Debate Room
│       ├── radar/page.tsx      # Screen 3: Blind-Spot Radar Card
│       └── api/sessions/
│           ├── route.ts            # POST: Document AI -> 105B -> Bulbul
│           ├── [id]/turn/route.ts  # POST: Saaras -> 105B -> Bulbul
│           └── [id]/finish/route.ts# POST: 105B -> Blind-Spot Radar JSON
└── README.md
```

## Deploy

Works out-of-the-box on Vercel: push this repo, add `SARVAM_API_KEY` in Environment Variables, and deploy.
