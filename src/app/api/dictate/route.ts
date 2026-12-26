import { NextResponse } from "next/server";
import { dictateWithSarvam, extractUserApiKey, hasSarvamApiKey } from "@/lib/sarvam";
import { SUPPORTED_LANGUAGES, type SupportedLanguage } from "@/lib/types";

export const maxDuration = 45;

const VALID_LANGUAGES = new Set<SupportedLanguage>(SUPPORTED_LANGUAGES);

export async function POST(req: Request) {
  try {
    const userApiKey = extractUserApiKey(req);
    const formData = await req.formData();
    const audioFile = formData.get("audio");
    const rawLang = String(formData.get("language") ?? "English") as SupportedLanguage;
    const language: SupportedLanguage = VALID_LANGUAGES.has(rawLang) ? rawLang : "English";

    if (!audioFile || !(audioFile instanceof File) || audioFile.size === 0) {
      return NextResponse.json({ error: "No audio clip received." }, { status: 400 });
    }

    if (!hasSarvamApiKey("stt", userApiKey)) {
      return NextResponse.json(
        { error: "Add your SARVAM_API_KEY to use voice dictation." },
        { status: 401 }
      );
    }

    const arrayBuffer = await audioFile.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);
    const result = await dictateWithSarvam({
      audioBuffer: buffer,
      filename: audioFile.name || "note.webm",
      contentType: audioFile.type || "audio/webm",
      language,
      apiKeyOverride: userApiKey,
    });

    return NextResponse.json(result);
  } catch (err) {
    console.error("[POST /api/dictate] error:", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Dictation failed. Please try again." },
      { status: 500 }
    );
  }
}
