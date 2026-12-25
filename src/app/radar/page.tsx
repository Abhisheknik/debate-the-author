"use client";

import { Suspense, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { BookOpen, Cpu, RotateCcw } from "lucide-react";
import { RadarCard } from "@/components/RadarCard";
import type {
  ApiTraceEntry,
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

  return (
    <div className="flex flex-1 flex-col">
      {/* Header */}
      <header className="flex items-center justify-between border-b border-[#E5E7EB] px-5 py-3.5">
        <div className="flex items-center gap-2">
          <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#18181B] text-[#FAF9F6]">
            <BookOpen className="h-3.5 w-3.5" />
          </div>
          <span className="font-serif text-[17px] font-medium tracking-tight text-[#18181B]">
            Debate Receipt
          </span>
        </div>

        <button
          type="button"
          onClick={() => setShowApiFlow((v) => !v)}
          className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-medium transition-colors ${
            showApiFlow
              ? "border-[#18181B] bg-[#18181B] text-[#FAF9F6]"
              : "border-[#E5E7EB] bg-white text-[#52525B]"
          }`}
        >
          <Cpu className="h-3 w-3" />
          <span>Show API Flow</span>
        </button>
      </header>

      {showApiFlow && (
        <div className="border-b border-[#E5E7EB] bg-[#F4F2EC] px-5 py-2.5 text-[11px] text-[#52525B]">
          <p className="font-medium text-[#18181B]">Scoring Engine · Screen 3</p>
          <p className="mt-0.5 leading-relaxed">
            <span className="font-semibold text-[#18181B]">Sarvam 105B</span> compares your 3 voice transcripts against the chapter text and outputs structured Blind-Spot Radar JSON.
          </p>
          {snapshot.traces && snapshot.traces.length > 0 && (
            <p className="mt-1 tabular-nums text-[10px]">
              Mode: {snapshot.traces[0].mode === "live" ? "● live" : "○ demo fallback"} ·{" "}
              {snapshot.traces[0].latencyMs}ms
            </p>
          )}
        </div>
      )}

      {/* Main Content */}
      <main className="flex flex-1 flex-col gap-5 px-5 pt-5 pb-6">
        <RadarCard
          bookTitle={snapshot.bookTitle}
          author={snapshot.author}
          chapterLabel={snapshot.chapterLabel}
          language={snapshot.language}
          radar={snapshot.radar}
        />
      </main>

      {/* Footer CTA */}
      <footer className="sticky bottom-0 border-t border-[#E5E7EB] bg-[#FAF9F6]/95 px-5 pt-3 pb-5 backdrop-blur-sm">
        <button
          type="button"
          onClick={() => {
            sessionStorage.removeItem(SESSION_STORAGE_KEY);
            router.push("/");
          }}
          className="flex min-h-[52px] w-full items-center justify-center gap-2 rounded-2xl border border-[#18181B] bg-white px-5 text-sm font-medium text-[#18181B] transition-colors hover:bg-[#18181B] hover:text-[#FAF9F6]"
        >
          <RotateCcw className="h-4 w-4" />
          <span>Debate Another Chapter</span>
        </button>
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
