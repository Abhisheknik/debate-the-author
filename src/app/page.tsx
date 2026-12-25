"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  BookOpen,
  Camera,
  Check,
  ChevronRight,
  Cpu,
  FileText,
  History,
  KeyRound,
  Loader2,
  Mic,
  Sparkles,
  Swords,
  X,
} from "lucide-react";
import { ApiKeyModal } from "@/components/ApiKeyModal";
import {
  buildSarvamHeaders,
  getFreeDebatesRemaining,
  getUserApiKey,
  incrementFreeDebatesUsed,
  MAX_FREE_DEBATES,
  setUserApiKey,
} from "@/lib/byok";
import { SAMPLE_CHAPTERS } from "@/lib/samples";
import {
  LANGUAGE_CONFIGS,
  PERSONA_CONFIGS,
  type BookshelfEntry,
  type CreateSessionResponse,
  type PersonaId,
  type SupportedLanguage,
} from "@/lib/types";

const LANGUAGES: SupportedLanguage[] = ["English", "Hinglish", "Hindi", "Marathi"];
const PERSONAS: PersonaId[] = ["author", "skeptic", "kid"];

const SESSION_STORAGE_KEY = "dta_active_session";
const BOOKSHELF_STORAGE_KEY = "dta_bookshelf";
const OCR_STEPS = [
  "Uploading page…",
  "Reading text with Document AI…",
  "Crafting opening question…",
  "Generating Bulbul voice…",
];

export default function HomePage() {
  const router = useRouter();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);

  const [selectedSampleId, setSelectedSampleId] = useState<string>(SAMPLE_CHAPTERS[0].id);
  const [uploadedFile, setUploadedFile] = useState<File | null>(null);
  const [language, setLanguage] = useState<SupportedLanguage>("Hinglish");
  const [persona, setPersona] = useState<PersonaId>("author");
  const [showApiFlow, setShowApiFlow] = useState(false);
  const [isStarting, setIsStarting] = useState(false);
  const [loadingStepIdx, setLoadingStepIdx] = useState(0);
  const [bookshelf, setBookshelf] = useState<BookshelfEntry[]>([]);
  const [userApiKey, setUserApiKeyState] = useState("");
  const [freeRemaining, setFreeRemaining] = useState(MAX_FREE_DEBATES);
  const [keyModalOpen, setKeyModalOpen] = useState(false);
  const [limitReached, setLimitReached] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Load saved past debates, BYOK key, and remaining free credits
  useEffect(() => {
    try {
      const savedKey = getUserApiKey();
      const remaining = getFreeDebatesRemaining();
      queueMicrotask(() => {
        setUserApiKeyState(savedKey);
        setFreeRemaining(remaining);
      });
      const raw = localStorage.getItem(BOOKSHELF_STORAGE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw) as BookshelfEntry[];
      if (Array.isArray(parsed)) {
        queueMicrotask(() => setBookshelf(parsed.slice(0, 5)));
      }
    } catch {
      // Ignore corrupt localStorage
    }
  }, []);

  const handleSaveUserKey = (nextKey: string) => {
    setUserApiKey(nextKey);
    setUserApiKeyState(nextKey);
    setLimitReached(false);
  };

  // Animate step label while uploading to Document AI
  useEffect(() => {
    if (!isStarting || !uploadedFile) {
      queueMicrotask(() => setLoadingStepIdx(0));
      return;
    }
    const timers = [
      setTimeout(() => setLoadingStepIdx(1), 1200),
      setTimeout(() => setLoadingStepIdx(2), 9000),
      setTimeout(() => setLoadingStepIdx(3), 15000),
    ];
    return () => timers.forEach(clearTimeout);
  }, [isStarting, uploadedFile]);

  // Always reset loading state and cancel stale requests when returning to Home
  useEffect(() => {
    const resetLoading = () => {
      abortControllerRef.current?.abort();
      abortControllerRef.current = null;
      setIsStarting(false);
    };

    window.addEventListener("pageshow", resetLoading);
    return () => {
      window.removeEventListener("pageshow", resetLoading);
      abortControllerRef.current?.abort();
      abortControllerRef.current = null;
    };
  }, []);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      setUploadedFile(file);
      setError(null);
    }
  };

  const clearUploadedFile = () => {
    setUploadedFile(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  const handleStartDebate = async () => {
    if (!userApiKey && freeRemaining <= 0) {
      setLimitReached(true);
      setKeyModalOpen(true);
      return;
    }

    setError(null);
    setIsStarting(true);

    abortControllerRef.current?.abort();
    const controller = new AbortController();
    abortControllerRef.current = controller;

    try {
      let response: Response;
      if (uploadedFile) {
        const formData = new FormData();
        formData.append("file", uploadedFile);
        formData.append("language", language);
        formData.append("persona", persona);
        response = await fetch("/api/sessions", {
          method: "POST",
          headers: buildSarvamHeaders(),
          body: formData,
          signal: controller.signal,
        });
      } else {
        response = await fetch("/api/sessions", {
          method: "POST",
          headers: buildSarvamHeaders({ "Content-Type": "application/json" }),
          body: JSON.stringify({
            sampleId: selectedSampleId,
            language,
            persona,
          }),
          signal: controller.signal,
        });
      }

      const data = (await response.json()) as CreateSessionResponse & { error?: string };
      if (!response.ok) {
        throw new Error(data.error || "Could not start the debate.");
      }

      if (!userApiKey) {
        incrementFreeDebatesUsed();
        setFreeRemaining(getFreeDebatesRemaining());
      }

      // Persist client state snapshot for smooth transitions & refresh resilience
      const snapshot = {
        ...data.session,
        sampleId: uploadedFile ? undefined : selectedSampleId,
        turns: [data.openingTurn],
        traces: data.traces,
        radar: undefined,
      };
      sessionStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(snapshot));

      abortControllerRef.current = null;
      setIsStarting(false);
      router.push(`/debate?id=${encodeURIComponent(data.session.id)}`);
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") {
        setIsStarting(false);
        return;
      }
      setError(err instanceof Error ? err.message : "Something went wrong. Try again.");
      setIsStarting(false);
    }
  };

  const handleRematch = async (entry: BookshelfEntry) => {
    if (!userApiKey && freeRemaining <= 0) {
      setLimitReached(true);
      setKeyModalOpen(true);
      return;
    }

    setError(null);
    setIsStarting(true);
    try {
      const response = await fetch("/api/sessions", {
        method: "POST",
        headers: buildSarvamHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify({
          sampleId: entry.sampleId,
          title: entry.bookTitle,
          author: entry.author,
          chapterLabel: entry.chapterLabel,
          sourceText: entry.sourceText,
          language: entry.language,
          persona: entry.persona,
          focusConcept: entry.radar.blindSpot.concept,
          maxTurns: 2,
        }),
      });
      const data = (await response.json()) as CreateSessionResponse & { error?: string };
      if (!response.ok) {
        throw new Error(data.error || "Could not start rematch.");
      }
      if (!userApiKey) {
        incrementFreeDebatesUsed();
        setFreeRemaining(getFreeDebatesRemaining());
      }
      const snapshot = {
        ...data.session,
        sampleId: entry.sampleId,
        turns: [data.openingTurn],
        traces: data.traces,
        radar: undefined,
      };
      sessionStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(snapshot));
      setIsStarting(false);
      router.push(`/debate?id=${encodeURIComponent(data.session.id)}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not start rematch.");
      setIsStarting(false);
    }
  };

  return (
    <div className="flex flex-1 flex-col">
      {/* Header */}
      <header className="flex items-center justify-between border-b border-[#E5E7EB] px-5 py-3.5 lg:px-8 lg:py-4">
        <div className="flex items-center gap-2">
          <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#18181B] text-[#FAF9F6]">
            <BookOpen className="h-3.5 w-3.5" />
          </div>
          <span className="font-serif text-[17px] font-medium tracking-tight text-[#18181B]">
            Debate the Author
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => {
              setLimitReached(false);
              setKeyModalOpen(true);
            }}
            className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-medium transition-colors ${
              userApiKey
                ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                : freeRemaining === 0
                ? "border-amber-300 bg-amber-50 text-amber-900"
                : "border-[#E5E7EB] bg-white text-[#52525B] hover:border-[#D4D4D8]"
            }`}
          >
            <KeyRound className="h-3 w-3" />
            <span>{userApiKey ? "Your Key" : `${freeRemaining}/${MAX_FREE_DEBATES} free`}</span>
          </button>

          <button
            type="button"
            onClick={() => setShowApiFlow((v) => !v)}
            className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-medium transition-colors ${
              showApiFlow
                ? "border-[#18181B] bg-[#18181B] text-[#FAF9F6]"
                : "border-[#E5E7EB] bg-white text-[#52525B] hover:border-[#D4D4D8]"
            }`}
          >
            <Cpu className="h-3 w-3" />
            <span className="hidden sm:inline">Show API Flow</span>
            <span className="sm:hidden">API</span>
          </button>
        </div>
      </header>

      {/* API Flow Peek */}
      {showApiFlow && (
        <div className="border-b border-[#E5E7EB] bg-[#F4F2EC] px-5 py-2.5 text-[11px] text-[#52525B]">
          <p className="font-medium text-[#18181B]">Pipeline · Screen 1 → Screen 2</p>
          <p className="mt-0.5 leading-relaxed">
            <span className="font-semibold text-[#18181B]">Document AI</span> (page OCR) →{" "}
            <span className="font-semibold text-[#18181B]">Sarvam 105B</span> (opening question) →{" "}
            <span className="font-semibold text-[#18181B]">Bulbul v3</span> (spoken audio)
          </p>
        </div>
      )}

      {/* Main Content */}
      <main className="flex flex-1 flex-col gap-5 px-5 pt-5 pb-6 lg:grid lg:grid-cols-12 lg:items-start lg:gap-8 lg:px-8 lg:pt-8 lg:pb-8">
        {/* Left Column on Desktop: Hero + Chapter Source */}
        <div className="flex flex-col gap-5 lg:col-span-7">
        {/* Hero */}
        <section>
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#52525B]">
            3-Minute Active Recall
          </p>
          <h1 className="mt-1.5 font-serif text-[28px] font-medium leading-[1.15] tracking-tight text-[#18181B] lg:text-[38px]">
            Stop forgetting what you read.
          </h1>
          <p className="mt-2 text-[14px] leading-relaxed text-[#52525B] lg:text-[15px]">
            Snap a book page or pick a chapter. Defend what you understood in 3 crisp voice turns.
          </p>

          {/* 3-Step Visual Explainer */}
          <div className="mt-4 grid grid-cols-3 gap-2">
            <div className="flex items-center gap-2 rounded-xl border border-[#E5E7EB] bg-white/80 px-2.5 py-2">
              <Camera className="h-3.5 w-3.5 shrink-0 text-[#18181B]" />
              <div className="min-w-0">
                <p className="text-[10px] font-semibold text-[#18181B]">1. Snap</p>
                <p className="truncate text-[9px] text-[#52525B]">Page or PDF</p>
              </div>
            </div>
            <div className="flex items-center gap-2 rounded-xl border border-[#E5E7EB] bg-white/80 px-2.5 py-2">
              <Mic className="h-3.5 w-3.5 shrink-0 text-[#18181B]" />
              <div className="min-w-0">
                <p className="text-[10px] font-semibold text-[#18181B]">2. Speak</p>
                <p className="truncate text-[9px] text-[#52525B]">3 voice turns</p>
              </div>
            </div>
            <div className="flex items-center gap-2 rounded-xl border border-[#E5E7EB] bg-white/80 px-2.5 py-2">
              <Sparkles className="h-3.5 w-3.5 shrink-0 text-[#18181B]" />
              <div className="min-w-0">
                <p className="text-[10px] font-semibold text-[#18181B]">3. Radar</p>
                <p className="truncate text-[9px] text-[#52525B]">Find blind spots</p>
              </div>
            </div>
          </div>
        </section>

        {/* Source Picker: Camera / PDF or Sample Chapters */}
        <section className="flex flex-col gap-2.5">
          <div className="flex items-center justify-between">
            <label className="text-xs font-semibold uppercase tracking-wider text-[#52525B]">
              1. Chapter Source
            </label>
            {uploadedFile && (
              <button
                type="button"
                onClick={clearUploadedFile}
                className="inline-flex items-center gap-1 text-[11px] font-medium text-[#52525B] hover:text-[#18181B]"
              >
                <X className="h-3 w-3" />
                Remove file
              </button>
            )}
          </div>

          <input
            ref={fileInputRef}
            type="file"
            accept="image/*,.pdf"
            capture="environment"
            onChange={handleFileChange}
            className="hidden"
          />

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className={`flex min-h-[60px] w-full items-center gap-3 rounded-xl border border-dashed px-4 py-3 text-left transition-colors ${
              uploadedFile
                ? "border-[#18181B] bg-white"
                : "border-[#D4D4D8] bg-white hover:border-[#18181B]/60"
            }`}
          >
            <div
              className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg ${
                uploadedFile ? "bg-[#18181B] text-[#FAF9F6]" : "bg-[#F4F2EC] text-[#18181B]"
              }`}
            >
              {uploadedFile ? <FileText className="h-5 w-5" /> : <Camera className="h-5 w-5" />}
            </div>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium text-[#18181B]">
                {uploadedFile ? uploadedFile.name : "Snap a book page or upload PDF"}
              </p>
              <p className="text-[11px] text-[#52525B]">
                {uploadedFile
                  ? `${Math.max(1, Math.round(uploadedFile.size / 1024))} KB · Ready for Document AI`
                  : "Opens rear camera on phones · file picker on PC"}
              </p>
            </div>
            {uploadedFile ? (
              <Check className="h-4 w-4 shrink-0 text-emerald-700" />
            ) : (
              <ChevronRight className="h-4 w-4 shrink-0 text-[#71717A]" />
            )}
          </button>

          <div className="flex items-center gap-2 py-0.5">
            <span className="h-px flex-1 bg-[#E5E7EB]" />
            <span className="text-[10px] font-medium uppercase tracking-widest text-[#71717A]">
              or pick a sample
            </span>
            <span className="h-px flex-1 bg-[#E5E7EB]" />
          </div>

          <div className="flex flex-col gap-2">
            {SAMPLE_CHAPTERS.map((chapter) => {
              const selected = !uploadedFile && selectedSampleId === chapter.id;
              return (
                <button
                  key={chapter.id}
                  type="button"
                  onClick={() => {
                    clearUploadedFile();
                    setSelectedSampleId(chapter.id);
                  }}
                  className={`flex w-full items-start justify-between gap-3 rounded-xl border px-3.5 py-3 text-left transition-all ${
                    selected
                      ? "border-[#18181B] bg-white shadow-[0_1px_0_0_#18181B]"
                      : "border-[#E5E7EB] bg-white/70 hover:border-[#D4D4D8]"
                  }`}
                >
                  <div className="min-w-0">
                    <p className="font-serif text-[16px] font-medium leading-tight text-[#18181B]">
                      {chapter.title}
                    </p>
                    <p className="mt-0.5 text-[11px] text-[#52525B]">
                      {chapter.author} · {chapter.chapterLabel}
                    </p>
                  </div>
                  <span
                    className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border ${
                      selected
                        ? "border-[#18181B] bg-[#18181B] text-[#FAF9F6]"
                        : "border-[#D4D4D8] bg-transparent"
                    }`}
                  >
                    {selected && <Check className="h-3 w-3" />}
                  </span>
                </button>
              );
            })}
          </div>
        </section>
        </div>

        {/* Right Column on Desktop: Controls + Bookshelf */}
        <div className="flex flex-col gap-5 lg:col-span-5 lg:rounded-2xl lg:border lg:border-[#E5E7EB] lg:bg-white/75 lg:p-6">
        {/* Language Picker */}
        <section className="flex flex-col gap-2">
          <label className="text-xs font-semibold uppercase tracking-wider text-[#52525B]">
            2. Debate Language
          </label>
          <div className="grid grid-cols-4 gap-1.5 rounded-xl border border-[#E5E7EB] bg-white p-1">
            {LANGUAGES.map((lang) => {
              const active = language === lang;
              const cfg = LANGUAGE_CONFIGS[lang];
              return (
                <button
                  key={lang}
                  type="button"
                  onClick={() => setLanguage(lang)}
                  className={`flex min-h-[44px] flex-col items-center justify-center rounded-lg px-1 py-1.5 text-center transition-colors ${
                    active
                      ? "bg-[#18181B] text-[#FAF9F6]"
                      : "text-[#52525B] hover:bg-[#F4F2EC] hover:text-[#18181B]"
                  }`}
                >
                  <span className="text-xs font-medium leading-tight">{cfg.label}</span>
                  <span
                    className={`text-[9px] leading-tight mt-0.5 ${
                      active ? "text-[#D4D4D8]" : "text-[#71717A]"
                    }`}
                  >
                    {cfg.nativeLabel}
                  </span>
                </button>
              );
            })}
          </div>
        </section>

        {/* Persona Picker */}
        <section className="flex flex-col gap-2">
          <label className="text-xs font-semibold uppercase tracking-wider text-[#52525B]">
            3. Sparring Persona
          </label>
          <div className="grid grid-cols-3 gap-2">
            {PERSONAS.map((pid) => {
              const p = PERSONA_CONFIGS[pid];
              const active = persona === pid;
              return (
                <button
                  key={pid}
                  type="button"
                  onClick={() => setPersona(pid)}
                  className={`flex min-h-[72px] flex-col justify-between rounded-xl border p-2.5 text-left transition-all ${
                    active
                      ? "border-[#18181B] bg-white shadow-[0_1px_0_0_#18181B]"
                      : "border-[#E5E7EB] bg-white/70 hover:border-[#D4D4D8]"
                  }`}
                >
                  <span className="text-xs font-semibold leading-tight text-[#18181B]">
                    {p.name}
                  </span>
                  <span className="mt-1 text-[10px] leading-snug text-[#52525B]">
                    {p.tagline}
                  </span>
                </button>
              );
            })}
          </div>
        </section>
        {/* Bookshelf / Past Debates */}
        {bookshelf.length > 0 && (
          <section className="flex flex-col gap-2 pt-1">
            <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[#52525B]">
              <History className="h-3.5 w-3.5" />
              <span>Your Bookshelf</span>
            </div>
            <div className="flex flex-col gap-2">
              {bookshelf.map((entry) => (
                <div
                  key={`${entry.id}-${entry.completedAt}`}
                  className="flex items-center justify-between gap-3 rounded-xl border border-[#E5E7EB] bg-white px-3.5 py-2.5"
                >
                  <div className="min-w-0">
                    <p className="truncate font-serif text-sm font-medium text-[#18181B]">
                      {entry.bookTitle}
                    </p>
                    <p className="truncate text-[10px] text-[#52525B]">
                      {entry.radar.score}/10 · Missed: {entry.radar.blindSpot.concept}
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={isStarting}
                    onClick={() => void handleRematch(entry)}
                    className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-amber-300 bg-amber-50 px-2.5 py-1.5 text-[11px] font-medium text-amber-950 transition-colors hover:bg-amber-100 disabled:opacity-50"
                  >
                    <Swords className="h-3 w-3" />
                    <span>Rematch</span>
                  </button>
                </div>
              ))}
            </div>
          </section>
        )}
        </div>
      </main>

      {/* Thumb-Zone Primary Action */}
      <footer className="sticky bottom-0 border-t border-[#E5E7EB] bg-[#FAF9F6]/95 px-5 pt-3 pb-5 backdrop-blur-sm lg:px-8 lg:py-4">
        <div className="mx-auto w-full lg:max-w-md lg:ml-auto lg:mr-0">
        {error && (
          <p className="mb-2.5 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-900">
            {error}
          </p>
        )}
        <button
          type="button"
          onClick={handleStartDebate}
          disabled={isStarting}
          className="flex min-h-[56px] w-full items-center justify-center gap-2 rounded-2xl bg-[#18181B] px-6 text-[15px] font-medium text-[#FAF9F6] shadow-sm transition-all hover:bg-[#27272A] active:scale-[0.985] disabled:cursor-not-allowed disabled:opacity-70"
        >
          {isStarting ? (
            <>
              <Loader2 className="h-5 w-5 animate-spin" />
              <span>
                {uploadedFile
                  ? OCR_STEPS[loadingStepIdx] ?? OCR_STEPS[1]
                  : "Preparing debate…"}
              </span>
            </>
          ) : (
            <>
              <span>Start Debate</span>
              <ChevronRight className="h-4 w-4" />
            </>
          )}
        </button>
        </div>
      </footer>

      <ApiKeyModal
        open={keyModalOpen}
        initialKey={userApiKey}
        freeRemaining={freeRemaining}
        limitReached={limitReached}
        onClose={() => setKeyModalOpen(false)}
        onSave={handleSaveUserKey}
      />
    </div>
  );
}
