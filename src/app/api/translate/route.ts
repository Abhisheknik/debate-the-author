import { NextResponse } from "next/server";
import { extractUserApiKey, translateWithSarvam } from "@/lib/sarvam";
import { SUPPORTED_LANGUAGES, type SupportedLanguage } from "@/lib/types";

export const maxDuration = 30;

const VALID_LANGUAGES = new Set<SupportedLanguage>(SUPPORTED_LANGUAGES);

export async function POST(req: Request) {
  try {
    const userApiKey = extractUserApiKey(req);
    const body = (await req.json()) as {
      text?: string;
      targetLanguage?: SupportedLanguage;
    };

    const text = (body.text ?? "").trim();
    if (!text) {
      return NextResponse.json({ error: "Text is required." }, { status: 400 });
    }

    const targetLanguage: SupportedLanguage =
      body.targetLanguage && VALID_LANGUAGES.has(body.targetLanguage)
        ? body.targetLanguage
        : "Hindi";

    const res = await translateWithSarvam({
      text,
      targetLanguage,
      apiKeyOverride: userApiKey,
    });

    return NextResponse.json({
      translatedText: res.translatedText,
      trace: res.trace,
    });
  } catch (err) {
    console.error("[POST /api/translate] error:", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Translation failed." },
      { status: 500 }
    );
  }
}
