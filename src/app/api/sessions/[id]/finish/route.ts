import { NextResponse } from "next/server";
import { buildRadarPrompt } from "@/lib/prompts";
import {
  buildFallbackRadar,
  completeWithSarvam105B,
  hasSarvamApiKey,
  safeParseRadarJson,
} from "@/lib/sarvam";
import { sessionStore } from "@/lib/store";
import type { ApiTraceEntry, FinishResponse, RadarCardData } from "@/lib/types";

export const maxDuration = 60;

export async function POST(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const session = sessionStore.get(id);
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

    if (hasSarvamApiKey("llm")) {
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
        const llmRes = await completeWithSarvam105B({
          systemPrompt: prompt,
          jsonMode: true,
          maxTokens: 800,
          temperature: 0.35,
        });
        radar = safeParseRadarJson(llmRes.text);
        if (!radar) {
          throw new Error("Could not parse structured Radar JSON from 105B");
        }
        traces.push(llmRes.trace);
      } catch (err) {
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
          latencyMs: 0,
          detail: err instanceof Error ? err.message.slice(0, 60) : "Radar fallback",
        });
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
