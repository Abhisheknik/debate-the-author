import { NextResponse } from "next/server";
import { buildFollowUpPrompt } from "@/lib/prompts";
import {
  buildFallbackFollowUp,
  completeWithSarvam105B,
  extractUserApiKey,
  hasSarvamApiKey,
  synthesizeWithBulbul,
  transcribeWithSaaras,
} from "@/lib/sarvam";
import { sessionStore } from "@/lib/store";
import type { ApiTraceEntry, DebateSession, DebateTurn, TurnResponse } from "@/lib/types";

export const maxDuration = 60;

function rehydrateSession(
  id: string,
  snapshot: Partial<DebateSession> | undefined
): DebateSession | undefined {
  if (!snapshot || !snapshot.sourceText || !snapshot.bookTitle) return undefined;
  const now = new Date().toISOString();
  const cleanTurns = (snapshot.turns ?? []).map((t) => ({
    turnNumber: t.turnNumber,
    role: t.role,
    text: t.text,
    createdAt: t.createdAt || now,
  }));
  const session: DebateSession = {
    id,
    bookTitle: snapshot.bookTitle,
    author: snapshot.author || "Unknown Author",
    chapterLabel: snapshot.chapterLabel || "Chapter",
    sourceType: snapshot.sourceType === "upload" ? "upload" : "sample",
    sourceText: snapshot.sourceText,
    language: snapshot.language || "English",
    persona: snapshot.persona || "author",
    focusConcept: snapshot.focusConcept,
    maxTurns: snapshot.maxTurns === 2 ? 2 : 3,
    currentTurn: snapshot.currentTurn ?? 1,
    userTurnsCompleted: snapshot.userTurnsCompleted ?? 0,
    status: snapshot.status || "active",
    turns: cleanTurns,
    usedFallback: Boolean(snapshot.usedFallback),
    createdAt: now,
    updatedAt: now,
  };
  sessionStore.set(session);
  return session;
}

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const userApiKey = extractUserApiKey(req);
    const traces: ApiTraceEntry[] = [];
    let userText = "";
    let deferTts = false;
    let snapshot: Partial<DebateSession> | undefined;
    let audioFile: File | null = null;
    const contentType = req.headers.get("content-type") ?? "";

    if (contentType.includes("multipart/form-data")) {
      const formData = await req.formData();
      const rawSnapshot = formData.get("sessionSnapshot");
      deferTts = formData.get("deferTts") === "true";
      if (typeof rawSnapshot === "string" && rawSnapshot.trim()) {
        try {
          snapshot = JSON.parse(rawSnapshot) as Partial<DebateSession>;
        } catch {
          // Ignore malformed snapshot
        }
      }
      const fileEntry = formData.get("audio");
      if (fileEntry && fileEntry instanceof File && fileEntry.size > 0) {
        audioFile = fileEntry;
      }
      const textOverride = formData.get("text") ? String(formData.get("text")).trim() : "";
      if (textOverride) {
        userText = textOverride;
        traces.push({
          step: "saaras",
          label: "Saaras STT",
          model: "saaras:v4 (codemix)",
          mode: "fallback",
          latencyMs: 15,
          detail: "Sample voice answer used",
        });
      }
    } else {
      const body = (await req.json()) as {
        text?: string;
        deferTts?: boolean;
        sessionSnapshot?: Partial<DebateSession>;
      };
      snapshot = body.sessionSnapshot;
      deferTts = Boolean(body.deferTts);
      userText = (body.text ?? "").trim();
      traces.push({
        step: "saaras",
        label: "Saaras STT",
        model: "saaras:v4 (codemix)",
        mode: "fallback",
        latencyMs: 10,
        detail: "Sample answer text",
      });
    }

    const session = sessionStore.get(id) ?? rehydrateSession(id, snapshot);
    if (!session) {
      return NextResponse.json(
        { error: "Session not found or expired. Please start a new debate." },
        { status: 404 }
      );
    }

    if (session.userTurnsCompleted >= session.maxTurns || session.status !== "active") {
      return NextResponse.json(
        { error: "This debate is already complete. Generate your Radar Card." },
        { status: 409 }
      );
    }

    if (!userText && audioFile) {
      if (hasSarvamApiKey("stt", userApiKey)) {
        try {
          const arrayBuffer = await audioFile.arrayBuffer();
          const buffer = Buffer.from(arrayBuffer);
          const sttRes = await transcribeWithSaaras({
            audioBuffer: buffer,
            filename: audioFile.name || "answer.webm",
            contentType: audioFile.type || "audio/webm",
            language: session.language,
            apiKeyOverride: userApiKey,
          });
          userText = sttRes.transcript;
          traces.push(sttRes.trace);
        } catch (err) {
          session.usedFallback = true;
          userText =
            "I think the core idea is that small consistent actions compound silently over time until they produce a breakthrough.";
          traces.push({
            step: "saaras",
            label: "Saaras STT",
            model: "saaras:v4 (codemix)",
            mode: "fallback",
            latencyMs: 0,
            detail: err instanceof Error ? err.message.slice(0, 60) : "STT fallback",
          });
        }
      } else {
        session.usedFallback = true;
        userText =
          "I think the core idea is that small consistent actions compound silently over time until they produce a breakthrough.";
        traces.push({
          step: "saaras",
          label: "Saaras STT",
          model: "saaras:v4 (codemix)",
          mode: "fallback",
          latencyMs: 80,
          detail: "Demo mode (set SARVAM_API_KEY for live STT)",
        });
      }
    }

    if (!userText) {
      return NextResponse.json(
        { error: "Could not hear an answer. Please try speaking again or use the sample answer." },
        { status: 400 }
      );
    }

    const turnNumber = session.userTurnsCompleted + 1;
    const now = new Date().toISOString();
    const userTurn: DebateTurn = {
      turnNumber,
      role: "user",
      text: userText,
      createdAt: now,
    };

    session.turns.push(userTurn);
    session.userTurnsCompleted = turnNumber;

    let aiTurn: DebateTurn | undefined;

    if (turnNumber >= session.maxTurns) {
      // Strictly capped at 3 turns!
      session.status = "ready_to_finish";
    } else {
      const nextTurnNumber = turnNumber + 1;
      let replyText = "";

      if (hasSarvamApiKey("llm", userApiKey)) {
        try {
          const prompt = buildFollowUpPrompt({
            bookTitle: session.bookTitle,
            author: session.author,
            chapterLabel: session.chapterLabel,
            sourceText: session.sourceText,
            language: session.language,
            persona: session.persona,
            history: session.turns,
            nextTurnNumber,
          });
          const llmRes = await completeWithSarvam105B({
            systemPrompt: prompt,
            maxTokens: 280,
            temperature: 0.6,
            apiKeyOverride: userApiKey,
          });
          replyText = llmRes.text;
          if (!replyText) {
            throw new Error("Empty follow-up from Sarvam 105B");
          }
          traces.push(llmRes.trace);
        } catch (err) {
          session.usedFallback = true;
          replyText = buildFallbackFollowUp({
            bookTitle: session.bookTitle,
            language: session.language,
            persona: session.persona,
            nextTurnNumber,
          });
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
        session.usedFallback = true;
        replyText = buildFallbackFollowUp({
          bookTitle: session.bookTitle,
          language: session.language,
          persona: session.persona,
          nextTurnNumber,
        });
        traces.push({
          step: "sarvam_105b",
          label: "Sarvam 105B",
          model: "sarvam-105b",
          mode: "fallback",
          latencyMs: 110,
          detail: "Demo mode (set SARVAM_API_KEY)",
        });
      }

      let audioBase64: string | undefined;
      let audioMimeType = "audio/wav";
      if (!deferTts) {
        const ttsRes = await synthesizeWithBulbul({
          text: replyText,
          language: session.language,
          persona: session.persona,
          apiKeyOverride: userApiKey,
        });
        if (ttsRes.trace.mode === "fallback") session.usedFallback = true;
        traces.push(ttsRes.trace);
        audioBase64 = ttsRes.audioBase64;
        audioMimeType = ttsRes.mimeType;
      }

      aiTurn = {
        turnNumber: nextTurnNumber,
        role: "ai",
        text: replyText,
        audioBase64,
        audioMimeType,
        createdAt: new Date().toISOString(),
        traces,
      };
      session.turns.push(aiTurn);
      session.currentTurn = nextTurnNumber;
    }

    sessionStore.set(session);

    const payload: TurnResponse = {
      session: {
        id: session.id,
        currentTurn: session.currentTurn,
        userTurnsCompleted: session.userTurnsCompleted,
        status: session.status,
        usedFallback: session.usedFallback,
      },
      userTurn,
      aiTurn,
      traces,
    };

    return NextResponse.json(payload);
  } catch (err) {
    console.error("[POST /api/sessions/[id]/turn] error:", err);
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Failed to process your debate turn.",
      },
      { status: 500 }
    );
  }
}
