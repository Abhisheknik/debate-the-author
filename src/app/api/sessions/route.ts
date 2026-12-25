import { NextResponse } from "next/server";
import { buildOpeningQuestionPrompt } from "@/lib/prompts";
import { getSampleChapterById, SAMPLE_CHAPTERS } from "@/lib/samples";
import {
  buildFallbackOpeningQuestion,
  completeWithSarvam105B,
  extractUserApiKey,
  hasSarvamApiKey,
  parseDocumentWithSarvam,
  synthesizeWithBulbul,
} from "@/lib/sarvam";
import { createSessionId, sessionStore } from "@/lib/store";
import type {
  ApiTraceEntry,
  CreateSessionResponse,
  DebateSession,
  PersonaId,
  SupportedLanguage,
} from "@/lib/types";

export const maxDuration = 60;

const VALID_LANGUAGES = new Set<SupportedLanguage>([
  "English",
  "Hinglish",
  "Hindi",
  "Marathi",
]);
const VALID_PERSONAS = new Set<PersonaId>(["author", "skeptic", "kid"]);

export async function POST(req: Request) {
  try {
    const contentType = req.headers.get("content-type") ?? "";
    const userApiKey = extractUserApiKey(req);
    let language: SupportedLanguage = "English";
    let persona: PersonaId = "author";
    let sampleId: string | undefined;
    let uploadedFile: File | null = null;
    let customTitle = "";
    let customAuthor = "";
    let customChapterLabel = "";
    let customSourceText = "";
    let focusConcept = "";
    let maxTurns: 2 | 3 = 3;

    if (contentType.includes("multipart/form-data")) {
      const formData = await req.formData();
      const rawLang = String(formData.get("language") ?? "English") as SupportedLanguage;
      const rawPersona = String(formData.get("persona") ?? "author") as PersonaId;
      language = VALID_LANGUAGES.has(rawLang) ? rawLang : "English";
      persona = VALID_PERSONAS.has(rawPersona) ? rawPersona : "author";
      sampleId = formData.get("sampleId") ? String(formData.get("sampleId")) : undefined;
      customTitle = formData.get("title") ? String(formData.get("title")).trim() : "";
      const fileEntry = formData.get("file");
      if (fileEntry && fileEntry instanceof File && fileEntry.size > 0) {
        uploadedFile = fileEntry;
      }
    } else {
      const body = (await req.json()) as {
        language?: SupportedLanguage;
        persona?: PersonaId;
        sampleId?: string;
        title?: string;
        author?: string;
        chapterLabel?: string;
        sourceText?: string;
        focusConcept?: string;
        maxTurns?: number;
      };
      if (body.language && VALID_LANGUAGES.has(body.language)) language = body.language;
      if (body.persona && VALID_PERSONAS.has(body.persona)) persona = body.persona;
      sampleId = body.sampleId;
      customTitle = body.title?.trim() ?? "";
      customAuthor = body.author?.trim() ?? "";
      customChapterLabel = body.chapterLabel?.trim() ?? "";
      customSourceText = body.sourceText?.trim() ?? "";
      focusConcept = body.focusConcept?.trim() ?? "";
      if (body.maxTurns === 2) maxTurns = 2;
    }

    const traces: ApiTraceEntry[] = [];
    let usedFallback = false;
    let bookTitle = "";
    let author = "";
    let chapterLabel = "";
    let sourceText = "";
    let sourceType: "sample" | "upload" = "sample";

    if (uploadedFile) {
      sourceType = "upload";
      const fileName = uploadedFile.name.replace(/\.[^.]+$/, "").replace(/[-_]+/g, " ");
      bookTitle = customTitle || fileName || "Uploaded Chapter";
      author = "Your Book";
      chapterLabel = "Scanned Page";

      try {
        const docResult = await parseDocumentWithSarvam(uploadedFile, language, userApiKey);
        traces.push(docResult.trace);
        if (docResult.trace.mode === "fallback") {
          usedFallback = true;
          // Provide a clear fallback excerpt so demo without key still completes
          sourceText = SAMPLE_CHAPTERS[0].excerpt;
          chapterLabel = "Demo Fallback (set SARVAM_API_KEY for live OCR)";
        } else {
          sourceText = docResult.text;
        }
      } catch (err) {
        usedFallback = true;
        sourceText = SAMPLE_CHAPTERS[0].excerpt;
        chapterLabel = "OCR Fallback (sample excerpt used)";
        traces.push({
          step: "document_ai",
          label: "Document AI",
          model: "sarvam-vision-v1",
          mode: "fallback",
          latencyMs: 0,
          detail: err instanceof Error ? err.message.slice(0, 60) : "Document AI fallback",
        });
      }
    } else if (customSourceText) {
      sourceType = "upload";
      bookTitle = customTitle || "Saved Chapter";
      author = customAuthor || "Your Book";
      chapterLabel = focusConcept ? `Rematch · ${focusConcept}` : customChapterLabel || "Saved Page";
      sourceText = customSourceText;
    } else {
      const sample = getSampleChapterById(sampleId ?? "") ?? SAMPLE_CHAPTERS[0];
      sourceType = "sample";
      bookTitle = sample.title;
      author = sample.author;
      chapterLabel = focusConcept ? `Rematch · ${focusConcept}` : sample.chapterLabel;
      sourceText = sample.excerpt;
    }

    // Generate Turn 1 sharp question via Sarvam 105B
    let openingText = "";
    if (hasSarvamApiKey("llm", userApiKey)) {
      try {
        const llmStarted = Date.now();
        const prompt = buildOpeningQuestionPrompt({
          bookTitle,
          author,
          chapterLabel,
          sourceText,
          language,
          persona,
          focusConcept: focusConcept || undefined,
          maxTurns,
        });
        const llmRes = await completeWithSarvam105B({
          systemPrompt: prompt,
          maxTokens: 250,
          temperature: 0.65,
          apiKeyOverride: userApiKey,
        });
        openingText = llmRes.text;
        if (!openingText) {
          throw new Error("Empty question from Sarvam 105B");
        }
        traces.push(llmRes.trace);
        void llmStarted;
      } catch (err) {
        usedFallback = true;
        openingText = buildFallbackOpeningQuestion({ bookTitle, language, persona });
        traces.push({
          step: "sarvam_105b",
          label: "Sarvam 105B",
          model: "sarvam-105b",
          mode: "fallback",
          latencyMs: 0,
          detail: err instanceof Error ? err.message.slice(0, 60) : "LLM fallback",
        });
      }
    } else {
      openingText = buildFallbackOpeningQuestion({ bookTitle, language, persona });
      usedFallback = true;
      traces.push({
        step: "sarvam_105b",
        label: "Sarvam 105B",
        model: "sarvam-105b",
        mode: "fallback",
        latencyMs: 120,
        detail: "Demo mode (set SARVAM_LLM_API_KEY or SARVAM_API_KEY)",
      });
    }

    // Synthesize opening question audio via Bulbul TTS
    const ttsRes = await synthesizeWithBulbul({
      text: openingText,
      language,
      persona,
      apiKeyOverride: userApiKey,
    });
    if (ttsRes.trace.mode === "fallback") usedFallback = true;
    traces.push(ttsRes.trace);

    const now = new Date().toISOString();
    const openingTurn = {
      turnNumber: 1,
      role: "ai" as const,
      text: openingText,
      audioBase64: ttsRes.audioBase64,
      audioMimeType: ttsRes.mimeType,
      createdAt: now,
      traces,
    };

    const session: DebateSession = {
      id: createSessionId(),
      bookTitle,
      author,
      chapterLabel,
      sourceType,
      sourceText,
      language,
      persona,
      focusConcept: focusConcept || undefined,
      maxTurns,
      currentTurn: 1,
      userTurnsCompleted: 0,
      status: "active",
      turns: [openingTurn],
      usedFallback,
      createdAt: now,
      updatedAt: now,
    };

    sessionStore.set(session);

    const payload: CreateSessionResponse = {
      session: {
        id: session.id,
        bookTitle: session.bookTitle,
        author: session.author,
        chapterLabel: session.chapterLabel,
        sourceType: session.sourceType,
        sourceText: session.sourceText,
        language: session.language,
        persona: session.persona,
        focusConcept: session.focusConcept,
        maxTurns: session.maxTurns,
        currentTurn: session.currentTurn,
        userTurnsCompleted: session.userTurnsCompleted,
        status: session.status,
        usedFallback: session.usedFallback,
      },
      openingTurn,
      traces,
    };

    return NextResponse.json(payload, { status: 201 });
  } catch (err) {
    console.error("[POST /api/sessions] error:", err);
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Failed to start debate session.",
      },
      { status: 500 }
    );
  }
}
