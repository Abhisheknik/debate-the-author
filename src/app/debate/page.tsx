"use client";

import { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  ArrowLeft,
  ChevronDown,
  ChevronUp,
  Cpu,
  FileText,
  Loader2,
  Mic,
  Sparkles,
} from "lucide-react";
import { AudioPlayer } from "@/components/AudioPlayer";
import { MicRecorder } from "@/components/MicRecorder";
import { ThemeToggle } from "@/components/ThemeToggle";
import { buildSarvamHeaders } from "@/lib/byok";
import { getSampleChapterById, SAMPLE_CHAPTERS } from "@/lib/samples";
import {
  PERSONA_CONFIGS,
  type ApiTraceEntry,
  type BookshelfEntry,
  type DebateTurn,
  type FinishResponse,
  type PersonaId,
  type SupportedLanguage,
  type TurnResponse,
} from "@/lib/types";

const SESSION_STORAGE_KEY = "dta_active_session";
const BOOKSHELF_STORAGE_KEY = "dta_bookshelf";

interface ClientSessionSnapshot {
  id: string;
  bookTitle: string;
  author: string;
  chapterLabel: string;
  sourceType?: "sample" | "upload";
  sourceText?: string;
  language: SupportedLanguage;
  persona: PersonaId;
  focusConcept?: string;
  maxTurns: 2 | 3;
  currentTurn: number;
  userTurnsCompleted: number;
  status: "active" | "ready_to_finish" | "completed";
  usedFallback: boolean;
  sampleId?: string;
  turns: DebateTurn[];
  traces: ApiTraceEntry[];
}

function buildCompactSnapshot(s: ClientSessionSnapshot) {
  return {
    bookTitle: s.bookTitle,
    author: s.author,
    chapterLabel: s.chapterLabel,
    sourceType: s.sourceType,
    sourceText: s.sourceText,
    language: s.language,
    persona: s.persona,
    focusConcept: s.focusConcept,
    maxTurns: s.maxTurns,
    currentTurn: s.currentTurn,
    userTurnsCompleted: s.userTurnsCompleted,
    status: s.status,
    usedFallback: s.usedFallback,
    turns: s.turns.map((t) => ({
      turnNumber: t.turnNumber,
      role: t.role,
      text: t.text,
      createdAt: t.createdAt,
    })),
  };
}

function DebateRoomContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const queryId = searchParams.get("id");

  const [session, setSession] = useState<ClientSessionSnapshot | null>(null);
  const [showApiFlow, setShowApiFlow] = useState(false);
  const [showHistory, setShowHistory] = useState(false);
  const [showExtracted, setShowExtracted] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [isFinishing, setIsFinishing] = useState(false);
  const [loadingAudioTurn, setLoadingAudioTurn] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const raw = sessionStorage.getItem(SESSION_STORAGE_KEY);
    if (!raw) return;
    try {
      const parsed = JSON.parse(raw) as ClientSessionSnapshot;
      if (!queryId || parsed.id === queryId) {
        queueMicrotask(() => setSession(parsed));
      }
    } catch {
      // Ignore corrupt sessionStorage
    }
  }, [queryId]);

  const persistSnapshot = (next: ClientSessionSnapshot) => {
    setSession(next);
    sessionStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(next));
  };

  const fetchTurnAudioAsync = async (target: ClientSessionSnapshot, aiTurn: DebateTurn) => {
    setLoadingAudioTurn(aiTurn.turnNumber);
    try {
      const res = await fetch("/api/tts", {
        method: "POST",
        headers: buildSarvamHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify({
          text: aiTurn.text,
          language: target.language,
          persona: target.persona,
        }),
      });
      if (!res.ok) return;
      const ttsData = (await res.json()) as {
        audioBase64?: string;
        audioMimeType?: string;
        trace?: ApiTraceEntry;
      };
      if (!ttsData.audioBase64) return;
      setSession((prev) => {
        if (!prev || prev.id !== target.id) return prev;
        const patched: ClientSessionSnapshot = {
          ...prev,
          turns: prev.turns.map((t) =>
            t.role === "ai" && t.turnNumber === aiTurn.turnNumber
              ? {
                  ...t,
                  audioBase64: ttsData.audioBase64,
                  audioMimeType: ttsData.audioMimeType || "audio/wav",
                }
              : t
          ),
          traces: ttsData.trace ? [...prev.traces, ttsData.trace] : prev.traces,
        };
        sessionStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(patched));
        return patched;
      });
    } catch {
      // Keep browser speech fallback only if async TTS actually fails
    } finally {
      setLoadingAudioTurn((curr) => (curr === aiTurn.turnNumber ? null : curr));
    }
  };

  const handleTurnResponse = async (data: TurnResponse, base: ClientSessionSnapshot) => {
    const updatedTurns = [...base.turns, data.userTurn];
    if (data.aiTurn) updatedTurns.push(data.aiTurn);

    const updated: ClientSessionSnapshot = {
      ...base,
      currentTurn: data.session.currentTurn,
      userTurnsCompleted: data.session.userTurnsCompleted,
      status: data.session.status,
      usedFallback: data.session.usedFallback,
      turns: updatedTurns,
      traces: data.traces,
    };
    persistSnapshot(updated);

    if (data.aiTurn && !data.aiTurn.audioBase64) {
      void fetchTurnAudioAsync(updated, data.aiTurn);
    }

    if (updated.status === "ready_to_finish") {
      await handleFinishDebate(updated);
    }
  };

  const handleAudioSubmit = async (blob: Blob) => {
    if (!session) return;
    setError(null);
    setIsProcessing(true);

    try {
      const formData = new FormData();
      formData.append("audio", blob, "answer.webm");
      formData.append("deferTts", "true");
      formData.append("sessionSnapshot", JSON.stringify(buildCompactSnapshot(session)));
      const res = await fetch(`/api/sessions/${encodeURIComponent(session.id)}/turn`, {
        method: "POST",
        headers: buildSarvamHeaders(),
        body: formData,
      });
      const data = (await res.json()) as TurnResponse & { error?: string };
      if (!res.ok) throw new Error(data.error || "Could not process audio.");
      await handleTurnResponse(data, session);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to submit audio.");
    } finally {
      setIsProcessing(false);
    }
  };

  const handleSampleAnswer = async () => {
    if (!session) return;
    setError(null);
    setIsProcessing(true);

    try {
      const sample = getSampleChapterById(session.sampleId ?? "") ?? SAMPLE_CHAPTERS[0];
      const idx = Math.min(session.userTurnsCompleted, 2);
      const sampleText =
        sample.sampleAnswers[session.language]?.[idx] ?? sample.sampleAnswers.English[idx];

      const res = await fetch(`/api/sessions/${encodeURIComponent(session.id)}/turn`, {
        method: "POST",
        headers: buildSarvamHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify({
          text: sampleText,
          deferTts: true,
          sessionSnapshot: buildCompactSnapshot(session),
        }),
      });
      const data = (await res.json()) as TurnResponse & { error?: string };
      if (!res.ok) throw new Error(data.error || "Could not submit sample answer.");
      await handleTurnResponse(data, session);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to process sample answer.");
    } finally {
      setIsProcessing(false);
    }
  };

  const handleFinishDebate = async (target: ClientSessionSnapshot) => {
    setIsFinishing(true);
    setError(null);
    try {
      const res = await fetch(`/api/sessions/${encodeURIComponent(target.id)}/finish`, {
        method: "POST",
        headers: buildSarvamHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify({ sessionSnapshot: buildCompactSnapshot(target) }),
      });
      const data = (await res.json()) as FinishResponse & { error?: string };
      if (!res.ok) throw new Error(data.error || "Could not generate Radar Card.");

      const completed = {
        ...target,
        status: "completed" as const,
        radar: data.radar,
        traces: data.traces,
      };
      sessionStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(completed));

      // Save to Bookshelf in localStorage for future Rematch
      try {
        const entry: BookshelfEntry = {
          id: target.id,
          bookTitle: target.bookTitle,
          author: target.author,
          chapterLabel: target.chapterLabel,
          language: target.language,
          persona: target.persona,
          sourceText: target.sourceText ?? "",
          sampleId: target.sampleId,
          radar: data.radar,
          completedAt: new Date().toISOString(),
        };
        const rawShelf = localStorage.getItem(BOOKSHELF_STORAGE_KEY);
        const existing = rawShelf ? (JSON.parse(rawShelf) as BookshelfEntry[]) : [];
        const deduped = [entry, ...existing.filter((e) => e.id !== entry.id)].slice(0, 8);
        localStorage.setItem(BOOKSHELF_STORAGE_KEY, JSON.stringify(deduped));
      } catch {
        // Ignore storage quota errors
      }

      router.push(`/radar?id=${encodeURIComponent(target.id)}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to score your debate.");
      setIsFinishing(false);
    }
  };

  if (!session) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-4 px-6 text-center">
        <p className="font-serif text-xl text-[#18181B]">No active debate session.</p>
        <p className="text-sm text-[#52525B]">
          Pick a chapter or snap a book page to start a 3-turn debate.
        </p>
        <button
          type="button"
          onClick={() => router.push("/")}
          className="mt-2 min-h-[48px] rounded-xl bg-[#18181B] px-5 text-sm font-medium text-[#FAF9F6]"
        >
          Back to Home
        </button>
      </div>
    );
  }

  const personaConfig = PERSONA_CONFIGS[session.persona];
  const latestAiTurn = [...session.turns].reverse().find((t) => t.role === "ai");
  const latestUserTurn = [...session.turns].reverse().find((t) => t.role === "user");
  const priorTurns = latestAiTurn
    ? session.turns.filter((t) => t !== latestAiTurn && t !== latestUserTurn)
    : session.turns;
  const activeTurnDisplay = Math.min(session.maxTurns, session.userTurnsCompleted + 1);
  const steps = Array.from({ length: session.maxTurns }, (_, idx) => idx + 1);

  return (
    <div className="flex flex-1 flex-col">
      {/* Header */}
      <header className="flex items-center justify-between border-b border-[#E5E7EB] px-4 py-3 lg:px-8 lg:py-4">
        <button
          type="button"
          onClick={() => router.push("/")}
          aria-label="Back to home"
          className="flex h-9 w-9 items-center justify-center rounded-full border border-[#E5E7EB] bg-white text-[#18181B]"
        >
          <ArrowLeft className="h-4 w-4" />
        </button>

        <div className="flex flex-col items-center">
          <span className="text-[10px] font-semibold uppercase tracking-[0.14em] text-[#52525B]">
            Turn {activeTurnDisplay} of {session.maxTurns}
          </span>
          <div className="mt-1 flex items-center gap-1.5">
            {steps.map((step) => (
              <span
                key={step}
                className={`h-1.5 w-6 rounded-full transition-colors ${
                  step <= session.userTurnsCompleted
                    ? "bg-emerald-600"
                    : step === activeTurnDisplay
                    ? "bg-[#18181B]"
                    : "bg-[#E5E7EB]"
                }`}
              />
            ))}
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          <ThemeToggle />
          <button
            type="button"
            onClick={() => setShowApiFlow((v) => !v)}
            className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-medium transition-colors ${
              showApiFlow
                ? "border-[#18181B] bg-[#18181B] text-[#FAF9F6]"
                : "border-[#E5E7EB] bg-white text-[#52525B]"
            }`}
          >
            <Cpu className="h-3 w-3" />
            <span>API</span>
          </button>
        </div>
      </header>

      {/* API Flow Inspector */}
      {showApiFlow && (
        <div className="border-b border-[#E5E7EB] bg-[#F4F2EC] px-5 py-2.5 text-[11px] text-[#52525B]">
          <div className="flex items-center justify-between">
            <span className="font-semibold text-[#18181B]">Last Step Trace</span>
            <span className="rounded-full border border-[#D4D4D8] bg-white px-2 py-0.5 text-[10px]">
              {session.usedFallback ? "Demo Fallback" : "Live Sarvam API"}
            </span>
          </div>
          <div className="mt-1.5 flex flex-col gap-1">
            {session.traces.map((t, idx) => (
              <div key={idx} className="flex items-center justify-between gap-2">
                <span className="font-medium text-[#18181B]">
                  {t.label} <span className="font-normal text-[#52525B]">({t.model})</span>
                </span>
                <span className="tabular-nums text-[10px]">
                  {t.mode === "live" ? "● live" : "○ demo"} · {t.latencyMs}ms
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Main Stage */}
      <main className="flex flex-1 flex-col gap-4 px-5 pt-5 pb-6 lg:grid lg:grid-cols-12 lg:items-start lg:gap-8 lg:px-8 lg:pt-8">
        <div className="flex flex-col gap-4 lg:col-span-7">
        {/* Book metadata */}
        <div className="flex items-center justify-between gap-2 border-b border-[#E7E3DA] pb-3">
          <div className="min-w-0">
            <p className="truncate font-serif text-lg font-medium text-[#18181B]">
              {session.bookTitle}
            </p>
            <p className="truncate text-[11px] text-[#52525B]">
              {session.author} · {session.language}
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            {session.focusConcept && (
              <span className="rounded-full border border-amber-300 bg-amber-50 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-amber-900">
                Rematch
              </span>
            )}
            <span className="rounded-full border border-[#E7E3DA] bg-white px-2.5 py-1 text-[11px] font-medium text-[#18181B]">
              {personaConfig.name}
            </span>
          </div>
        </div>

        {/* Fallback notice */}
        {session.usedFallback && (
          <div className="rounded-xl border border-amber-200 bg-amber-50/70 px-3.5 py-2 text-[11px] leading-snug text-amber-900">
            One or more steps used a fallback response. Tap <span className="font-semibold">API</span> above to inspect the live trace.
          </div>
        )}

        {/* Document AI OCR Preview for uploaded pages */}
        {session.sourceType === "upload" && session.sourceText && (
          <section className="rounded-xl border border-[#E5E7EB] bg-white/80">
            <button
              type="button"
              onClick={() => setShowExtracted((v) => !v)}
              className="flex w-full items-center justify-between px-3.5 py-2 text-[11px] font-medium text-[#52525B]"
            >
              <span className="inline-flex items-center gap-1.5">
                <FileText className="h-3.5 w-3.5" />
                <span>Extracted page text ({session.sourceText.length} chars)</span>
              </span>
              {showExtracted ? (
                <ChevronUp className="h-3.5 w-3.5" />
              ) : (
                <ChevronDown className="h-3.5 w-3.5" />
              )}
            </button>
            {showExtracted && (
              <div className="max-h-36 overflow-y-auto border-t border-[#E5E7EB] px-3.5 py-2.5 text-[11px] leading-relaxed text-[#52525B]">
                {session.sourceText.slice(0, 1200)}
                {session.sourceText.length > 1200 ? "…" : ""}
              </div>
            )}
          </section>
        )}

        {/* Latest Saaras Codemix Transcript */}
        {latestUserTurn && (
          <section className="rounded-xl border border-[#E5E7EB] bg-[#F4F2EC]/80 px-4 py-3">
            <div className="flex items-center justify-between text-[10px] font-semibold uppercase tracking-wider text-[#52525B]">
              <span className="inline-flex items-center gap-1">
                <Mic className="h-3 w-3" />
                <span>You said · Saaras</span>
              </span>
              <span>Turn {latestUserTurn.turnNumber}</span>
            </div>
            <p className="mt-1 text-xs leading-relaxed text-[#18181B]">
              &ldquo;{latestUserTurn.text}&rdquo;
            </p>
          </section>
        )}

        {/* Current AI Question Card — styled like an open book page with ribbon bookmark */}
        {latestAiTurn && (
          <section className="paper-card book-ribbon animate-soft-fade flex flex-col gap-3.5 rounded-2xl border border-[#E7E3DA] border-t-2 border-t-[#18181B] bg-white p-5 lg:p-7">
            <div className="flex items-center justify-between pr-8 text-[11px] font-semibold uppercase tracking-[0.12em] text-[#52525B]">
              <span className="inline-flex items-center gap-1.5">
                <span aria-hidden="true" className="text-[#B45309]">§</span>
                <span>{personaConfig.name} asks</span>
              </span>
              <span className="rounded-full bg-[#F4F1EA] px-2 py-0.5 text-[10px] text-[#18181B]">
                Round {latestAiTurn.turnNumber}/{session.maxTurns}
              </span>
            </div>

            <p
              className={`font-serif text-[23px] font-normal leading-[1.42] text-[#18181B] lg:text-[26px] ${
                session.language === "English" || session.language === "Hinglish"
                  ? "book-dropcap"
                  : ""
              }`}
            >
              {latestAiTurn.text}
            </p>

            <AudioPlayer
              key={`${session.id}-${latestAiTurn.turnNumber}`}
              text={latestAiTurn.text}
              audioBase64={latestAiTurn.audioBase64}
              audioMimeType={latestAiTurn.audioMimeType}
              language={session.language}
              autoPlay={!isFinishing}
              isAudioLoading={loadingAudioTurn === latestAiTurn.turnNumber}
            />
          </section>
        )}
        </div>

        {/* Right Column on Desktop: Transcript & History */}
        <div className="flex flex-col gap-4 lg:col-span-5">
        {/* Collapsible prior turns */}
        {priorTurns.length > 0 && (
          <section className="rounded-xl border border-[#E5E7EB] bg-white/70">
            <button
              type="button"
              onClick={() => setShowHistory((v) => !v)}
              className="flex w-full items-center justify-between px-4 py-2.5 text-xs font-medium text-[#52525B]"
            >
              <span>Earlier transcript ({priorTurns.length})</span>
              {showHistory ? (
                <ChevronUp className="h-3.5 w-3.5" />
              ) : (
                <ChevronDown className="h-3.5 w-3.5" />
              )}
            </button>
            {showHistory && (
              <div className="flex flex-col gap-2.5 border-t border-[#E5E7EB] px-4 py-3">
                {priorTurns.map((t, i) => (
                  <div key={i} className="text-xs leading-relaxed">
                    <span className="font-semibold text-[#18181B]">
                      {t.role === "ai" ? personaConfig.name : "You"} (T{t.turnNumber}):{" "}
                    </span>
                    <span className="text-[#52525B]">{t.text}</span>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}
        </div>
      </main>

      {/* Bottom Thumb-Zone Recorder */}
      <footer className="sticky bottom-0 border-t border-[#E5E7EB] bg-[#FAF9F6]/95 px-5 pt-3.5 pb-5 backdrop-blur-sm lg:px-8 lg:py-4">
        <div className="mx-auto w-full lg:max-w-lg">
        {error && (
          <p className="mb-2.5 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-900">
            {error}
          </p>
        )}

        {isFinishing ? (
          <div className="flex min-h-[56px] w-full items-center justify-center gap-2.5 rounded-2xl bg-[#18181B] px-5 text-sm font-medium text-[#FAF9F6]">
            <Loader2 className="h-4 w-4 animate-spin" />
            <span>Building your Blind-Spot Radar Card…</span>
          </div>
        ) : session.status === "ready_to_finish" ? (
          <button
            type="button"
            onClick={() => handleFinishDebate(session)}
            className="flex min-h-[56px] w-full items-center justify-center gap-2 rounded-2xl bg-[#18181B] px-5 text-[15px] font-medium text-[#FAF9F6]"
          >
            <Sparkles className="h-4 w-4" />
            <span>Reveal Blind-Spot Radar</span>
          </button>
        ) : (
          <MicRecorder
            isProcessing={isProcessing}
            processingLabel={
              session.userTurnsCompleted === 2
                ? "Transcribing final round…"
                : "Saaras + 105B + Bulbul…"
            }
            onAudioSubmit={handleAudioSubmit}
            onSampleSubmit={handleSampleAnswer}
            sampleLabel={`Try sample voice answer (${session.language})`}
          />
        )}
        </div>
      </footer>
    </div>
  );
}

export default function DebatePage() {
  return (
    <Suspense
      fallback={
        <div className="flex flex-1 items-center justify-center p-10 text-sm text-[#52525B]">
          Loading debate room…
        </div>
      }
    >
      <DebateRoomContent />
    </Suspense>
  );
}
