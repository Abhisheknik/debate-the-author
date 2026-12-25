import { NextResponse } from "next/server";
import { extractUserApiKey, synthesizeWithBulbul } from "@/lib/sarvam";
import {
  SUPPORTED_LANGUAGES,
  type PersonaId,
  type SupportedLanguage,
} from "@/lib/types";

export const maxDuration = 30;

const VALID_LANGUAGES = new Set<SupportedLanguage>(SUPPORTED_LANGUAGES);
const VALID_PERSONAS = new Set<PersonaId>(["author", "skeptic", "kid"]);

export async function POST(req: Request) {
  try {
    const userApiKey = extractUserApiKey(req);
    const body = (await req.json()) as {
      text?: string;
      language?: SupportedLanguage;
      persona?: PersonaId;
    };

    const text = (body.text ?? "").trim();
    if (!text) {
      return NextResponse.json({ error: "Text is required for TTS." }, { status: 400 });
    }

    const language: SupportedLanguage =
      body.language && VALID_LANGUAGES.has(body.language) ? body.language : "English";
    const persona: PersonaId =
      body.persona && VALID_PERSONAS.has(body.persona) ? body.persona : "author";

    const ttsRes = await synthesizeWithBulbul({
      text,
      language,
      persona,
      apiKeyOverride: userApiKey,
    });

    return NextResponse.json({
      audioBase64: ttsRes.audioBase64,
      audioMimeType: ttsRes.mimeType,
      trace: ttsRes.trace,
    });
  } catch (err) {
    console.error("[POST /api/tts] error:", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to synthesize audio." },
      { status: 500 }
    );
  }
}
