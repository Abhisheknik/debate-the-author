"use client";

import { Suspense, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, BookOpen, Cpu, RotateCcw } from "lucide-react";
import { RadarCard } from "@/components/RadarCard";
import { ThemeToggle } from "@/components/ThemeToggle";
import { buildSarvamHeaders } from "@/lib/byok";
import { getUiStrings } from "@/lib/i18n";
import type {
  ApiTraceEntry,
  CreateSessionResponse,
  PersonaId,
  RadarCardData,
  SupportedLanguage,
} from "@/lib/types";

const SESSION_STORAGE_KEY = "dta_active_session";

interface CompletedSessionSnapshot {
  id: string;
  bookTitle: string;
  author: string;
  chapterLabel: string;
  sourceText?: string;
  sampleId?: string;
  language: SupportedLanguage;
  persona: PersonaId;
  usedFallback?: boolean;
  radar?: RadarCardData;
  traces?: ApiTraceEntry[];
}

function RadarPageContent() {
  const router = useRouter();
  const [snapshot, setSnapshot] = useState<CompletedSessionSnapshot | null>(null);
  const [showApiFlow, setShowApiFlow] = useState(false);
  const [isRematching, setIsRematching] = useState(false);
  const [rematchError, setRematchError] = useState<string | null>(null);

  const handleRematch = async () => {
    if (!snapshot?.radar) return;
    setIsRematching(true);
    setRematchError(null);
    try {
      const res = await fetch("/api/sessions", {
        method: "POST",
        headers: buildSarvamHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify({
          sampleId: snapshot.sampleId,
          title: snapshot.bookTitle,
          author: snapshot.author,
          chapterLabel: snapshot.chapterLabel,
          sourceText: snapshot.sourceText,
          language: snapshot.language,
          persona: snapshot.persona,
          focusConcept: snapshot.radar.blindSpot.concept,
          maxTurns: 2,
        }),
      });
      const data = (await res.json()) as CreateSessionResponse & { error?: string };
      if (!res.ok) throw new Error(data.error || "Could not start rematch.");
      const next = {
        ...data.session,
        sampleId: snapshot.sampleId,
        turns: [data.openingTurn],
        traces: data.traces,
        radar: undefined,
      };
      sessionStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(next));
      router.push(`/debate?id=${encodeURIComponent(data.session.id)}`);
    } catch (err) {
      setRematchError(err instanceof Error ? err.message : "Could not start rematch.");
      setIsRematching(false);
    }
  };

  useEffect(() => {
    const raw = sessionStorage.getItem(SESSION_STORAGE_KEY);
    if (!raw) return;
    try {
      const parsed = JSON.parse(raw) as CompletedSessionSnapshot;
      queueMicrotask(() => setSnapshot(parsed));
    } catch {
      // Ignore corrupt sessionStorage
    }
  }, []);

  if (!snapshot?.radar) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-4 px-6 text-center">
        <p className="font-serif text-xl text-[#18181B]">No Radar Card yet.</p>
        <p className="text-sm text-[#52525B]">
          Finish a 3-turn debate to reveal your Blind-Spot Radar receipt.
        </p>
        <button
          type="button"
          onClick={() => router.push("/")}
          className="mt-2 min-h-[48px] rounded-xl bg-[#18181B] px-5 text-sm font-medium text-[#FAF9F6]"
        >
          Start a Debate
        </button>
      </div>
    );
  }

  const ui = getUiStrings(snapshot.language);
  return (
    <div className="flex flex-1 flex-col">
      {/* Header */}
      <header className="flex items-center justify-between border-b border-[#E7E3DA] px-5 py-3.5 lg:px-8 lg:py-4">
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => router.push("/")}
            aria-label="Back to home"
            className="flex h-9 w-9 items-center justify-center rounded-full border border-[#E7E3DA] bg-white text-[#18181B] transition-colors hover:border-[#18181B]"
          >
            <ArrowLeft className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => router.push("/")}
            className="flex items-center gap-2 text-left transition-opacity hover:opacity-80"
          >
            <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#18181B] text-[#FAF9F6]">
              <BookOpen className="h-3.5 w-3.5" />
            </div>
            <span className="font-serif text-[17px] font-medium tracking-tight text-[#18181B]">
              Debate Receipt
            </span>
          </button>
        </div>

        <div className="flex items-center gap-1.5">
          <ThemeToggle />
          <button
            type="button"
            onClick={() => setShowApiFlow((v) => !v)}
            className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-medium transition-colors ${
              showApiFlow
                ? "border-[#18181B] bg-[#18181B] text-[#FAF9F6]"
                : "border-[#E7E3DA] bg-white text-[#52525B]"
            }`}
          >
            <Cpu className="h-3 w-3" />
            <span>Show API Flow</span>
          </button>
        </div>
      </header>

      {showApiFlow && (
        <div className="border-b border-[#E7E3DA] bg-[#F4F2EC] px-5 py-2.5 text-[11px] text-[#52525B] lg:px-8">
          <p className="font-medium text-[#18181B]">Scoring Engine · Screen 3</p>
          <p className="mt-0.5 leading-relaxed">
            <span className="font-semibold text-[#18181B]">Sarvam 105B</span> +{" "}
            <span className="font-semibold text-[#18181B]">Sarvam Prism</span> evaluate your answers in parallel, with optional{" "}
            <span className="font-semibold text-[#18181B]">Translate</span> &amp;{" "}
            <span className="font-semibold text-[#18181B]">Sarvam&apos;s latest TTS model</span> debrief.
          </p>
          {snapshot.traces && snapshot.traces.length > 0 && (
            <div className="mt-1.5 flex flex-col gap-1">
              {snapshot.traces.map((t, idx) => (
                <div key={idx} className="flex items-center justify-between gap-2 text-[10px]">
                  <span className="font-medium text-[#18181B]">
                    {t.label} <span className="font-normal text-[#52525B]">({t.model})</span>
                  </span>
                  <span className="tabular-nums">
                    {t.mode === "live" ? "● live" : "○ demo"} · {t.latencyMs}ms
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Main Content */}
      <main className="mx-auto flex w-full flex-1 flex-col gap-5 px-5 pt-5 pb-6 md:max-w-2xl lg:max-w-5xl lg:px-8 lg:pt-6">
        {rematchError && (
          <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-900">
            {rematchError}
          </p>
        )}
        <RadarCard
          bookTitle={snapshot.bookTitle}
          author={snapshot.author}
          chapterLabel={snapshot.chapterLabel}
          language={snapshot.language}
          persona={snapshot.persona}
          radar={snapshot.radar}
          onRematch={() => void handleRematch()}
          isRematching={isRematching}
        />
      </main>

      {/* Footer CTA */}
      <footer className="sticky bottom-0 border-t border-[#E5E7EB] bg-[#FAF9F6]/95 px-5 pt-3 pb-4 backdrop-blur-sm lg:px-8 lg:py-3.5">
        <div className="mx-auto w-full md:max-w-2xl lg:max-w-5xl">
        <button
          type="button"
          onClick={() => {
            sessionStorage.removeItem(SESSION_STORAGE_KEY);
            router.push("/");
          }}
          className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-2xl border border-[#18181B] bg-white px-5 text-sm font-medium text-[#18181B] transition-colors hover:bg-[#18181B] hover:text-[#FAF9F6]"
        >
          <RotateCcw className="h-4 w-4" />
          <span>{ui.debateAnother}</span>
        </button>
        </div>
      </footer>
    </div>
  );
}

export default function RadarPage() {
  return (
    <Suspense
      fallback={
        <div className="flex flex-1 items-center justify-center p-10 text-sm text-[#52525B]">
          Loading Radar Card…
        </div>
      }
    >
      <RadarPageContent />
    </Suspense>
  );
}
