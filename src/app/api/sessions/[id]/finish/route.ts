import { NextResponse } from "next/server";
import { buildRadarPrompt } from "@/lib/prompts";
import {
  buildFallbackRadar,
  completeWithSarvam105B,
  evaluateWithSarvamPrism,
  extractUserApiKey,
  hasSarvamApiKey,
  safeParseRadarJson,
} from "@/lib/sarvam";
import { sessionStore } from "@/lib/store";
import type { ApiTraceEntry, DebateSession, FinishResponse, RadarCardData } from "@/lib/types";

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
    status: snapshot.status || "ready_to_finish",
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
    let snapshot: Partial<DebateSession> | undefined;
    try {
      const body = (await req.json()) as { sessionSnapshot?: Partial<DebateSession> };
      snapshot = body?.sessionSnapshot;
    } catch {
      // Optional body
    }

    const session = sessionStore.get(id) ?? rehydrateSession(id, snapshot);
    if (!session) {
      return NextResponse.json(
        { error: "Session not found or expired. Please start a new debate." },
        { status: 404 }
      );
    }

    if (session.radar && session.status === "completed") {
      const cached: FinishResponse = {
        session: {
          id: session.id,
          bookTitle: session.bookTitle,
          author: session.author,
          chapterLabel: session.chapterLabel,
          language: session.language,
          persona: session.persona,
          status: session.status,
          usedFallback: session.usedFallback,
        },
        radar: session.radar,
        traces: [
          {
            step: "sarvam_105b",
            label: "Sarvam 105B",
            model: "sarvam-105b",
            mode: session.usedFallback ? "fallback" : "live",
            latencyMs: 0,
            detail: "Cached Radar Card",
          },
        ],
      };
      return NextResponse.json(cached);
    }

    const traces: ApiTraceEntry[] = [];
    let radar: RadarCardData | null = null;

    if (hasSarvamApiKey("llm", userApiKey)) {
      const prismPromise = evaluateWithSarvamPrism({
        sourceText: session.sourceText,
        history: session.turns,
        apiKeyOverride: userApiKey,
      });

      try {
        const prompt = buildRadarPrompt({
          bookTitle: session.bookTitle,
          author: session.author,
          chapterLabel: session.chapterLabel,
          sourceText: session.sourceText,
          language: session.language,
          persona: session.persona,
          history: session.turns,
        });
        const [llmRes, prismRes] = await Promise.all([
          completeWithSarvam105B({
            systemPrompt: prompt,
            jsonMode: true,
            maxTokens: 1200,
            temperature: 0.35,
            apiKeyOverride: userApiKey,
          }),
          prismPromise,
        ]);
        radar = safeParseRadarJson(llmRes.text);
        if (!radar) {
          throw new Error("Could not parse structured Radar JSON from 105B");
        }
        if (prismRes.prism) {
          radar.prism = prismRes.prism;
        }
        traces.push(llmRes.trace, prismRes.trace);
      } catch (err) {
        session.usedFallback = true;
        radar = buildFallbackRadar({
          bookTitle: session.bookTitle,
          language: session.language,
          persona: session.persona,
          history: session.turns,
        });
        const prismRes = await prismPromise;
        if (prismRes.prism) {
          radar.prism = prismRes.prism;
        }
        traces.push(
          {
            step: "sarvam_105b",
            label: "Sarvam 105B",
            model: "sarvam-105b-conversations",
            mode: "fallback",
            latencyMs: 0,
            detail: err instanceof Error ? err.message.slice(0, 60) : "Radar fallback",
          },
          prismRes.trace
        );
      }
    } else {
      session.usedFallback = true;
      radar = buildFallbackRadar({
        bookTitle: session.bookTitle,
        language: session.language,
        persona: session.persona,
        history: session.turns,
      });
      traces.push({
        step: "sarvam_105b",
        label: "Sarvam 105B",
        model: "sarvam-105b",
        mode: "fallback",
        latencyMs: 140,
        detail: "Demo mode (set SARVAM_API_KEY)",
      });
    }

    session.radar = radar;
    session.status = "completed";
    sessionStore.set(session);

    const payload: FinishResponse = {
      session: {
        id: session.id,
        bookTitle: session.bookTitle,
        author: session.author,
        chapterLabel: session.chapterLabel,
        language: session.language,
        persona: session.persona,
        status: session.status,
        usedFallback: session.usedFallback,
      },
      radar,
      traces,
    };

    return NextResponse.json(payload);
  } catch (err) {
    console.error("[POST /api/sessions/[id]/finish] error:", err);
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Failed to generate Blind-Spot Radar Card.",
      },
      { status: 500 }
    );
  }
}
