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
  Play,
  RotateCcw,
  Search,
  Sparkles,
  X,
} from "lucide-react";
import type { BookSearchResult } from "@/app/api/books/search/route";
import { ApiKeyModal } from "@/components/ApiKeyModal";
import { DictateButton } from "@/components/DictateButton";
import { BookCoverThumb, PersonaAvatar } from "@/components/LiteraryVisuals";
import { ThemeToggle } from "@/components/ThemeToggle";
import {
  buildSarvamHeaders,
  getFreeDebatesRemaining,
  getUserApiKey,
  incrementFreeDebatesUsed,
  MAX_FREE_DEBATES,
  setUserApiKey,
} from "@/lib/byok";
import { getUiStrings } from "@/lib/i18n";
import { SAMPLE_CHAPTERS } from "@/lib/samples";
import {
  LANGUAGE_CONFIGS,
  PERSONA_CONFIGS,
  SUPPORTED_LANGUAGES,
  type BookshelfEntry,
  type CreateSessionResponse,
  type PersonaId,
  type SupportedLanguage,
} from "@/lib/types";

const LANGUAGES: SupportedLanguage[] = SUPPORTED_LANGUAGES;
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
  const cameraInputRef = useRef<HTMLInputElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);
  const greetingAudioRef = useRef<HTMLAudioElement | null>(null);
  const greetingCacheRef = useRef<Map<SupportedLanguage, string>>(new Map());

  const [selectedSampleId, setSelectedSampleId] = useState<string>(SAMPLE_CHAPTERS[0].id);
  const [uploadedFile, setUploadedFile] = useState<File | null>(null);
  const [pasteMode, setPasteMode] = useState(false);
  const [pastedTitle, setPastedTitle] = useState("");
  const [pastedText, setPastedText] = useState("");
  const [searchMode, setSearchMode] = useState(false);
  const [bookQuery, setBookQuery] = useState("");
  const [bookResults, setBookResults] = useState<BookSearchResult[]>([]);
  const [isSearchingBooks, setIsSearchingBooks] = useState(false);
  const [selectedBook, setSelectedBook] = useState<BookSearchResult | null>(null);
  const [language, setLanguage] = useState<SupportedLanguage>("Hinglish");
  const ui = getUiStrings(language);
  const [persona, setPersona] = useState<PersonaId>("author");
  const [showApiFlow, setShowApiFlow] = useState(false);
  const [isStarting, setIsStarting] = useState(false);
  const [loadingStepIdx, setLoadingStepIdx] = useState(0);
  const [bookshelf, setBookshelf] = useState<BookshelfEntry[]>([]);
  const [renderedAtMs, setRenderedAtMs] = useState(0);
  const [userApiKey, setUserApiKeyState] = useState("");
  const [freeRemaining, setFreeRemaining] = useState<number | null>(null);
  const [keyModalOpen, setKeyModalOpen] = useState(false);
  const [demoModalOpen, setDemoModalOpen] = useState(false);
  const [limitReached, setLimitReached] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Load saved past debates, BYOK key, and remaining free credits
  useEffect(() => {
    const syncClientState = () => {
      try {
        const savedKey = getUserApiKey();
        const remaining = getFreeDebatesRemaining();
        const now = Date.now();
        queueMicrotask(() => {
          setUserApiKeyState(savedKey);
          setFreeRemaining(remaining);
          setRenderedAtMs(now);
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
    };

    syncClientState();
    window.addEventListener("pageshow", syncClientState);
    window.addEventListener("focus", syncClientState);
    return () => {
      window.removeEventListener("pageshow", syncClientState);
      window.removeEventListener("focus", syncClientState);
    };
  }, []);

  const handleSelectLanguage = (lang: SupportedLanguage) => {
    setLanguage(lang);
    const playDataUrl = (src: string) => {
      if (greetingAudioRef.current) {
        greetingAudioRef.current.pause();
        greetingAudioRef.current = null;
      }
      const audio = new Audio(src);
      greetingAudioRef.current = audio;
      void audio.play().catch(() => {
        // Ignore browser autoplay restrictions
      });
    };

    const cached = greetingCacheRef.current.get(lang);
    if (cached) {
      playDataUrl(cached);
      return;
    }

    const greetingText = getUiStrings(lang).greeting;
    void fetch("/api/tts", {
      method: "POST",
      headers: buildSarvamHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({
        text: greetingText,
        language: lang,
        persona,
      }),
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { audioBase64?: string; audioMimeType?: string } | null) => {
        if (!data?.audioBase64) return;
        const src = `data:${data.audioMimeType || "audio/wav"};base64,${data.audioBase64}`;
        greetingCacheRef.current.set(lang, src);
        playDataUrl(src);
      })
      .catch(() => {
        // Non-critical greeting
      });
  };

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
    if (cameraInputRef.current) {
      cameraInputRef.current.value = "";
    }
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  const handleSearchBooks = async (e?: React.FormEvent) => {
    e?.preventDefault();
    const q = bookQuery.trim();
    if (q.length < 2) {
      setError("Enter at least 2 characters to search Open Library.");
      return;
    }
    setError(null);
    setIsSearchingBooks(true);
    try {
      const res = await fetch(`/api/books/search?q=${encodeURIComponent(q)}`);
      const data = (await res.json()) as { results?: BookSearchResult[]; error?: string };
      if (!res.ok) throw new Error(data.error || "Could not search books.");
      setBookResults(data.results ?? []);
      if ((data.results ?? []).length === 0) {
        setError("No books found. Try a shorter title or author name.");
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Book search failed.");
    } finally {
      setIsSearchingBooks(false);
    }
  };

  const handleStartDebate = async () => {
    const currentRemaining = getFreeDebatesRemaining();
    setFreeRemaining(currentRemaining);
    if (!userApiKey && currentRemaining <= 0) {
      setLimitReached(true);
      setKeyModalOpen(true);
      return;
    }

    if (pasteMode && pastedText.trim().length < 40) {
      setError("Paste at least a short paragraph (40+ characters) from your book or notes.");
      return;
    }

    if (searchMode && !selectedBook) {
      setError("Search and select a book from Open Library first.");
      return;
    }

    setError(null);
    setIsStarting(true);

    abortControllerRef.current?.abort();
    const controller = new AbortController();
    abortControllerRef.current = controller;

    try {
      let response: Response;
      if (uploadedFile && !pasteMode && !searchMode) {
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
      } else if (pasteMode) {
        response = await fetch("/api/sessions", {
          method: "POST",
          headers: buildSarvamHeaders({ "Content-Type": "application/json" }),
          body: JSON.stringify({
            title: pastedTitle.trim() || "My Reading Notes",
            author: "Pasted Excerpt",
            chapterLabel: "Custom Notes",
            sourceText: pastedText.trim(),
            language,
            persona,
          }),
          signal: controller.signal,
        });
      } else if (searchMode && selectedBook) {
        response = await fetch("/api/sessions", {
          method: "POST",
          headers: buildSarvamHeaders({ "Content-Type": "application/json" }),
          body: JSON.stringify({
            title: selectedBook.title,
            author: selectedBook.author,
            chapterLabel: selectedBook.year
              ? `Open Library · ${selectedBook.year}`
              : "Open Library",
            sourceText: selectedBook.excerpt,
            language,
            persona,
          }),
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

      const data = (await response.json()) as CreateSessionResponse & {
        error?: string;
        code?: string;
      };
      if (response.status === 402 || data.code === "FREE_LIMIT_REACHED") {
        setFreeRemaining(0);
        setLimitReached(true);
        setKeyModalOpen(true);
        setIsStarting(false);
        return;
      }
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
    const currentRemaining = getFreeDebatesRemaining();
    setFreeRemaining(currentRemaining);
    if (!userApiKey && currentRemaining <= 0) {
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

  const handleViewRadar = (entry: BookshelfEntry) => {
    const snapshot = {
      id: entry.id,
      bookTitle: entry.bookTitle,
      author: entry.author,
      chapterLabel: entry.chapterLabel,
      sourceText: entry.sourceText,
      sampleId: entry.sampleId,
      language: entry.language,
      persona: entry.persona,
      radar: entry.radar,
      traces: [],
    };
    sessionStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(snapshot));
    router.push(`/radar?id=${encodeURIComponent(entry.id)}`);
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
          <ThemeToggle />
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
            <span>
              {userApiKey
                ? "Your Key"
                : freeRemaining === null
                ? "Credits"
                : `${freeRemaining}/${MAX_FREE_DEBATES} free`}
            </span>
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
        <div className="border-b border-[#E7E3DA] bg-[#F4F2EC] px-5 py-2.5 text-[11px] text-[#52525B] lg:px-8">
          <p className="font-medium text-[#18181B]">Pipeline · Screen 1 → Screen 3</p>
          <p className="mt-0.5 leading-relaxed">
            <span className="font-semibold text-[#18181B]">Document AI</span> (page OCR) →{" "}
            <span className="font-semibold text-[#18181B]">Sarvam 105B</span> (questions) →{" "}
            <span className="font-semibold text-[#18181B]">Bulbul TTS</span> (voice) →{" "}
            <span className="font-semibold text-[#18181B]">Saaras</span> (codemix STT) →{" "}
            <span className="font-semibold text-[#18181B]">Sarvam Prism</span> (scoring) →{" "}
            <span className="font-semibold text-[#18181B]">Translate</span> →{" "}
            <span className="font-semibold text-[#18181B]">Dictate</span> (voice-to-notes)
          </p>
        </div>
      )}

      {/* Full-Width Editorial Hero Band */}
      <section className="animate-soft-fade border-b border-[#E5E7EB] bg-[#FCFBF8] px-5 pt-5 pb-5 lg:px-8 lg:pt-7 lg:pb-6">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between lg:gap-8">
          <div className="max-w-2xl">
            <p className="text-[10.5px] font-semibold uppercase tracking-[0.14em] text-[#B45309]">
              {ui.eyebrow}
            </p>
            <h1 className="mt-2 font-serif text-[28px] font-medium leading-[1.12] tracking-tight text-[#18181B] sm:text-[34px] lg:text-[40px]">
              {ui.heroTitleStart}{" "}
              <span className="italic text-[#B45309]">{ui.heroTitleAccent}</span>
            </h1>
            <p className="mt-2.5 text-[14px] leading-relaxed text-[#52525B] lg:text-[15px]">
              {ui.heroSubtitle}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 lg:self-end">
            <button
              type="button"
              onClick={() => setDemoModalOpen(true)}
              className="inline-flex min-h-[40px] shrink-0 items-center justify-center gap-1.5 rounded-full border border-[#CFC9BC] bg-white px-4 text-xs font-medium text-[#18181B] transition-colors hover:border-[#18181B]"
            >
              <Play className="h-3 w-3 fill-current" />
              <span>{ui.watchDemo}</span>
            </button>
            <a
              href="#start-debate"
              className="inline-flex min-h-[40px] shrink-0 items-center justify-center gap-1.5 rounded-full border border-[#18181B] bg-[#18181B] px-4 text-xs font-medium text-[#FAF9F6] transition-colors hover:bg-[#27272A]"
            >
              <span>{ui.startIn10s}</span>
              <span aria-hidden="true">↓</span>
            </a>
          </div>
        </div>

        {/* One Clear 3-Step Guide */}
        <div className="mt-5 grid grid-cols-1 gap-2 sm:grid-cols-3 lg:gap-3">
          <div className="flex items-start gap-2.5 rounded-xl border border-[#E5E7EB] bg-white px-3.5 py-2.5">
            <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#F4F1EA] text-[#18181B]">
              <Camera className="h-3.5 w-3.5" />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-semibold text-[#18181B]">{ui.step1Title}</p>
              <p className="mt-0.5 text-[11px] leading-snug text-[#52525B]">
                {ui.step1Desc}
              </p>
            </div>
          </div>

          <div className="flex items-start gap-2.5 rounded-xl border border-[#E5E7EB] bg-white px-3.5 py-2.5">
            <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#F4F1EA] text-[#18181B]">
              <Mic className="h-3.5 w-3.5" />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-semibold text-[#18181B]">{ui.step2Title}</p>
              <p className="mt-0.5 text-[11px] leading-snug text-[#52525B]">
                {ui.step2Desc}
              </p>
            </div>
          </div>

          <div className="flex items-start gap-2.5 rounded-xl border border-[#E5E7EB] bg-white px-3.5 py-2.5">
            <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-amber-50 text-[#B45309]">
              <Sparkles className="h-3.5 w-3.5" />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-semibold text-[#18181B]">{ui.step3Title}</p>
              <p className="mt-0.5 text-[11px] leading-snug text-[#52525B]">
                {ui.step3Desc}
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Live Workspace Directly Below */}
      <main
        id="start-debate"
        className="flex flex-1 scroll-mt-4 flex-col gap-4 overflow-x-hidden px-4 pt-4 pb-5 sm:px-5 lg:grid lg:grid-cols-12 lg:items-start lg:gap-6 lg:px-8 lg:pt-6 lg:pb-6"
      >
        {/* Left Column on Desktop: Chapter Source + Why This Exists */}
        <div className="flex min-w-0 flex-col gap-4 lg:col-span-7">

        {/* Source Picker: Camera / PDF or Sample Chapters */}
        <section className="flex flex-col gap-2.5">
          <div className="flex items-center justify-between">
            <label className="text-xs font-semibold uppercase tracking-wider text-[#52525B]">
              {ui.sectionSource}
            </label>
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  setSearchMode((v) => !v);
                  setPasteMode(false);
                  setError(null);
                }}
                className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[10px] font-medium transition-colors ${
                  searchMode
                    ? "border-[#18181B] bg-[#18181B] text-[#FAF9F6]"
                    : "border-[#E7E3DA] bg-white text-[#52525B] hover:border-[#CFC9BC]"
                }`}
              >
                <Search className="h-2.5 w-2.5" />
                <span>{searchMode ? "Back to Snap" : "Search book"}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setPasteMode((v) => !v);
                  setSearchMode(false);
                  setError(null);
                }}
                className={`rounded-full border px-2.5 py-0.5 text-[10px] font-medium transition-colors ${
                  pasteMode
                    ? "border-[#18181B] bg-[#18181B] text-[#FAF9F6]"
                    : "border-[#E7E3DA] bg-white text-[#52525B] hover:border-[#CFC9BC]"
                }`}
              >
                {pasteMode ? "Back to Snap" : "Paste notes"}
              </button>
              {uploadedFile && !pasteMode && !searchMode && (
                <button
                  type="button"
                  onClick={clearUploadedFile}
                  className="inline-flex items-center gap-1 text-[11px] font-medium text-[#52525B] hover:text-[#18181B]"
                >
                  <X className="h-3 w-3" />
                  Remove
                </button>
              )}
            </div>
          </div>

          {searchMode ? (
            <div className="paper-card flex flex-col gap-3 rounded-xl border border-[#18181B]/25 bg-white p-3.5">
              <form onSubmit={(e) => void handleSearchBooks(e)} className="flex gap-2">
                <input
                  type="text"
                  value={bookQuery}
                  onChange={(e) => setBookQuery(e.target.value)}
                  placeholder="Search any book (e.g. Deep Work, Sapiens)…"
                  className="min-h-[40px] flex-1 rounded-lg border border-[#E7E3DA] bg-[#FAF9F6] px-3 text-xs text-[#18181B] placeholder:text-[#A1A1AA] focus:border-[#18181B] focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={isSearchingBooks}
                  className="inline-flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-lg bg-[#18181B] px-3.5 text-xs font-medium text-[#FAF9F6] hover:bg-[#27272A] disabled:opacity-60"
                >
                  {isSearchingBooks ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Search className="h-3.5 w-3.5" />
                  )}
                  <span>Find</span>
                </button>
              </form>

              {bookResults.length > 0 && (
                <div className="flex max-h-72 flex-col gap-2 overflow-y-auto pr-0.5">
                  {bookResults.map((book) => {
                    const active = selectedBook?.key === book.key;
                    return (
                      <button
                        key={book.key}
                        type="button"
                        onClick={() => {
                          setSelectedBook(book);
                          setError(null);
                        }}
                        className={`flex w-full items-center gap-3 rounded-xl border px-3 py-2 text-left transition-all ${
                          active
                            ? "border-[#B45309]/60 bg-amber-50/60 ring-1 ring-[#B45309]/40"
                            : "border-[#E5E7EB] bg-[#FAF9F6]/60 hover:border-[#CFC9BC] hover:bg-white"
                        }`}
                      >
                        <div className="relative flex h-14 w-10 shrink-0 items-center justify-center overflow-hidden rounded-[5px] border border-[#E5E7EB] bg-[#F4F1EA]">
                          {book.coverUrl ? (
                            /* eslint-disable-next-line @next/next/no-img-element */
                            <img
                              src={book.coverUrl}
                              alt={`${book.title} cover`}
                              className="h-full w-full object-cover"
                            />
                          ) : (
                            <BookOpen className="h-4 w-4 text-[#71717A]" />
                          )}
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-2">
                            <p className="truncate font-serif text-sm font-medium text-[#18181B]">
                              {book.title}
                            </p>
                            {active && (
                              <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[#B45309] px-2 py-0.5 text-[9.5px] font-semibold text-white">
                                <Check className="h-2.5 w-2.5" />
                                Selected
                              </span>
                            )}
                          </div>
                          <p className="truncate text-[10.5px] text-[#52525B]">
                            {book.author}
                            {book.year ? ` · ${book.year}` : ""}
                          </p>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}

              <p className="text-[10px] text-[#71717A]">
                Powered by Open Library (free, legal book catalog). Pick any book to debate its core ideas.
              </p>
            </div>
          ) : pasteMode ? (
            <div className="paper-card flex flex-col gap-2.5 rounded-xl border border-[#18181B]/25 bg-white p-3.5">
              <input
                type="text"
                value={pastedTitle}
                onChange={(e) => setPastedTitle(e.target.value)}
                placeholder="Book or article title (optional)"
                className="min-h-[40px] w-full rounded-lg border border-[#E7E3DA] bg-[#FAF9F6] px-3 text-xs text-[#18181B] placeholder:text-[#A1A1AA] focus:border-[#18181B] focus:outline-none"
              />
              <textarea
                rows={4}
                value={pastedText}
                onChange={(e) => {
                  setPastedText(e.target.value);
                  setError(null);
                }}
                placeholder="Paste a Kindle highlight, Notion note, or chapter excerpt here (40+ chars)…"
                className="w-full resize-none rounded-lg border border-[#E7E3DA] bg-[#FAF9F6] px-3 py-2 text-xs leading-relaxed text-[#18181B] placeholder:text-[#A1A1AA] focus:border-[#18181B] focus:outline-none"
              />
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-[10px] text-[#71717A]">
                  Skips OCR. Speak or paste notes to start in ~2s.
                </p>
                <DictateButton
                  language={language}
                  onText={(clean) => {
                    setPastedText((prev) => (prev.trim() ? `${prev.trim()} ${clean}` : clean));
                    setError(null);
                  }}
                  onError={(msg) => setError(msg)}
                />
              </div>
            </div>
          ) : (
          <>
          {/* Camera input (rear camera on mobile) */}
          <input
            ref={cameraInputRef}
            type="file"
            accept="image/*"
            capture="environment"
            onChange={handleFileChange}
            className="hidden"
          />
          {/* File / PDF input (opens Files, Drive, Gallery on mobile — no capture attr) */}
          <input
            ref={fileInputRef}
            type="file"
            accept="application/pdf,.pdf,image/*"
            onChange={handleFileChange}
            className="hidden"
          />

          {uploadedFile ? (
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="flex min-h-[60px] w-full items-center gap-3 rounded-xl border border-[#18181B] bg-white px-4 py-3 text-left transition-colors"
            >
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[#18181B] text-[#FAF9F6]">
                <FileText className="h-5 w-5" />
              </div>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium text-[#18181B]">
                  {uploadedFile.name}
                </p>
                <p className="text-[11px] text-[#52525B]">
                  {Math.max(1, Math.round(uploadedFile.size / 1024))} KB · Ready for Document AI
                </p>
              </div>
              <Check className="h-4 w-4 shrink-0 text-emerald-700" />
            </button>
          ) : (
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => cameraInputRef.current?.click()}
                className="flex min-h-[68px] items-center gap-2.5 rounded-xl border border-dashed border-[#D4D4D8] bg-white px-3 py-3 text-left transition-colors hover:border-[#18181B]/60"
              >
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#F4F2EC] text-[#18181B]">
                  <Camera className="h-4 w-4" />
                </div>
                <div className="min-w-0">
                  <p className="truncate text-xs font-semibold text-[#18181B]">Snap Page</p>
                  <p className="truncate text-[10px] text-[#52525B]">Rear camera</p>
                </div>
              </button>

              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="flex min-h-[68px] items-center gap-2.5 rounded-xl border border-dashed border-[#D4D4D8] bg-white px-3 py-3 text-left transition-colors hover:border-[#18181B]/60"
              >
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#F4F2EC] text-[#18181B]">
                  <FileText className="h-4 w-4" />
                </div>
                <div className="min-w-0">
                  <p className="truncate text-xs font-semibold text-[#18181B]">Upload PDF</p>
                  <p className="truncate text-[10px] text-[#52525B]">Files or gallery</p>
                </div>
              </button>
            </div>
          )}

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
                  className={`group flex w-full items-center gap-3 rounded-xl border px-3 py-2.5 text-left transition-all ${
                    selected
                      ? "paper-card border-[#B45309]/60 bg-amber-50/60 ring-1 ring-[#B45309]/40"
                      : "border-[#E5E7EB] bg-white/85 hover:border-[#CFC9BC] hover:bg-white"
                  }`}
                >
                  <BookCoverThumb id={chapter.id} />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <p className="truncate font-serif text-[16px] font-medium leading-tight text-[#18181B]">
                        {chapter.title}
                      </p>
                      {selected && (
                        <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[#B45309] px-2 py-0.5 text-[9.5px] font-semibold text-white">
                          <Check className="h-2.5 w-2.5" />
                          Selected
                        </span>
                      )}
                    </div>
                    <p className="mt-0.5 truncate text-[11px] text-[#52525B]">
                      {chapter.author} · {chapter.chapterLabel}
                    </p>
                    <p className="mt-1 inline-flex items-center gap-1.5 text-[10px] font-medium text-[#71717A]">
                      <span>{chapter.keyConcepts.length} core ideas</span>
                      <span>·</span>
                      <span>{chapter.readTime}</span>
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
          </>
          )}
        </section>

        {/* Plain-English Why This Works Card */}
        <section className="paper-card overflow-hidden rounded-2xl border border-[#E7E3DA] bg-white">
          <div className="border-b border-[#E7E3DA] bg-[#FCFBF8] px-4 py-2.5">
            <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-[#52525B]">
              Why This Works
            </p>
          </div>
          <div className="grid grid-cols-2 divide-x divide-[#E7E3DA]">
            <div className="p-3.5">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-[#71717A]">
                Reading a summary
              </p>
              <p className="mt-1 text-xs font-medium text-[#52525B]">
                You skim 5 bullet points.
              </p>
              <p className="mt-1 text-[10.5px] leading-snug text-[#71717A]">
                Feels easy in the moment, but most of it fades in a few days.
              </p>
            </div>
            <div className="bg-amber-50/45 p-3.5">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-amber-800">
                Debate the Author
              </p>
              <p className="mt-1 text-xs font-semibold text-[#18181B]">
                You say it in your own words.
              </p>
              <p className="mt-1 text-[10.5px] leading-snug text-amber-950/80">
                Explaining an idea out loud helps you actually remember it (~50% better after 1 week).
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-1.5 border-t border-[#E7E3DA] bg-[#FAF9F6] px-4 py-2.5 text-[10px] text-[#52525B]">
            <span className="mr-1 font-semibold uppercase tracking-wider text-[#18181B]">
              How it runs:
            </span>
            <span className="rounded-full border border-[#E7E3DA] bg-white px-2 py-0.5 text-[#52525B]">
              <strong className="text-[#18181B]">Document AI</strong> reads page
            </span>
            <span className="rounded-full border border-[#E7E3DA] bg-white px-2 py-0.5 text-[#52525B]">
              <strong className="text-[#18181B]">Saaras</strong> listens
            </span>
            <span className="rounded-full border border-[#E7E3DA] bg-white px-2 py-0.5 text-[#52525B]">
              <strong className="text-[#18181B]">105B</strong> debates
            </span>
            <span className="rounded-full border border-[#E7E3DA] bg-white px-2 py-0.5 text-[#52525B]">
              <strong className="text-[#18181B]">Bulbul</strong> speaks
            </span>
            <span className="rounded-full border border-[#E7E3DA] bg-white px-2 py-0.5 text-[#52525B]">
              <strong className="text-[#18181B]">Prism</strong> scores
            </span>
            <span className="rounded-full border border-[#E7E3DA] bg-white px-2 py-0.5 text-[#52525B]">
              <strong className="text-[#18181B]">Translate</strong> quotes
            </span>
            <span className="rounded-full border border-[#E7E3DA] bg-white px-2 py-0.5 text-[#52525B]">
              <strong className="text-[#18181B]">Dictate</strong> notes
            </span>
          </div>
        </section>
        </div>

        {/* Right Column on Desktop: Controls + Bookshelf + Primary CTA */}
        <div className="flex flex-col gap-4 lg:col-span-5 lg:rounded-2xl lg:border lg:border-[#E5E7EB] lg:bg-white/90 lg:p-5 lg:shadow-xs">
        {/* Language Picker (compact 3-column grid) */}
        <section className="flex flex-col gap-2">
          <div className="flex items-center justify-between">
            <label className="text-xs font-semibold uppercase tracking-wider text-[#52525B]">
              {ui.sectionLanguage}
            </label>
            <span className="text-[10px] font-medium text-[#71717A]">
              Sarvam&apos;s latest TTS model
            </span>
          </div>
          <div className="grid grid-cols-2 gap-1.5 rounded-xl border border-[#E5E7EB] bg-[#FAF9F6] p-1.5 sm:grid-cols-3">
            {LANGUAGES.map((lang) => {
              const active = language === lang;
              const cfg = LANGUAGE_CONFIGS[lang];
              return (
                <button
                  key={lang}
                  type="button"
                  onClick={() => handleSelectLanguage(lang)}
                  className={`flex min-h-[38px] flex-col items-center justify-center rounded-lg px-2 py-1 text-center transition-colors ${
                    active
                      ? "bg-[#18181B] text-[#FAF9F6] shadow-xs"
                      : "bg-white text-[#52525B] hover:bg-[#F4F2EC] hover:text-[#18181B]"
                  }`}
                >
                  <span className="truncate text-[11px] font-semibold leading-tight">{cfg.label}</span>
                  <span
                    className={`mt-0.5 text-[9px] leading-tight ${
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

        {/* Persona Picker with minimal illustrated SVG avatars */}
        <section className="flex flex-col gap-2">
          <label className="text-xs font-semibold uppercase tracking-wider text-[#52525B]">
            {ui.sectionPersona}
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
                  className={`flex min-h-[96px] flex-col items-center justify-between rounded-xl border p-2.5 text-center transition-all ${
                    active
                      ? "paper-card border-[#B45309]/70 bg-amber-50/50 ring-1 ring-[#B45309]/40"
                      : "border-[#E5E7EB] bg-white hover:border-[#CFC9BC]"
                  }`}
                >
                  <PersonaAvatar id={pid} active={active} />
                  <div className="mt-1.5">
                    <span className="block text-[11.5px] font-semibold leading-tight text-[#18181B]">
                      {p.name}
                    </span>
                    <span className="mt-0.5 block text-[9.5px] leading-snug text-[#52525B]">
                      {p.tagline}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </section>
        {/* Bookshelf / Past Debates + Spaced Repetition */}
        {bookshelf.length > 0 && (() => {
          const avgScore = (
            bookshelf.reduce((acc, e) => acc + e.radar.score, 0) / bookshelf.length
          ).toFixed(1);
          return (
            <section className="flex flex-col gap-2 pt-1">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[#52525B]">
                  <History className="h-3.5 w-3.5" />
                  <span>{ui.yourBookshelf}</span>
                </div>
                <span className="text-[10px] font-medium text-[#71717A] tabular-nums">
                  {bookshelf.length} debate{bookshelf.length === 1 ? "" : "s"} · avg {avgScore}/10
                </span>
              </div>
              <div className="flex flex-col gap-2">
                {bookshelf.map((entry) => {
                  const ageDays =
                    renderedAtMs > 0
                      ? Math.floor(
                          (renderedAtMs - new Date(entry.completedAt).getTime()) /
                            (1000 * 60 * 60 * 24)
                        )
                      : 0;
                  const isDue = ageDays >= 3 || entry.radar.score < 7;
                  return (
                    <div
                      key={`${entry.id}-${entry.completedAt}`}
                      className="flex items-center justify-between gap-3 rounded-xl border border-[#E7E3DA] bg-white px-3.5 py-2.5"
                    >
                      <div className="min-w-0 flex-1">
                        <button
                          type="button"
                          onClick={() => handleViewRadar(entry)}
                          className="block w-full text-left"
                        >
                          <div className="flex items-center gap-1.5">
                            <p className="truncate font-serif text-sm font-medium text-[#18181B] underline-offset-2 hover:underline">
                              {entry.bookTitle}
                            </p>
                            {isDue && (
                              <span className="shrink-0 rounded-full bg-amber-100 px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-wider text-amber-900">
                                {ageDays >= 3 ? "Due" : "Review"}
                              </span>
                            )}
                          </div>
                          <p className="truncate text-[10px] text-[#52525B]">
                            {entry.radar.score}/10 · Missed: {entry.radar.blindSpot.concept}
                          </p>
                        </button>
                      </div>
                      <div className="flex shrink-0 items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleViewRadar(entry)}
                          className="rounded-lg border border-[#E7E3DA] bg-[#FAF9F6] px-2.5 py-1.5 text-[11px] font-medium text-[#18181B] transition-colors hover:bg-white"
                        >
                          {ui.view}
                        </button>
                        <button
                          type="button"
                          disabled={isStarting}
                          onClick={() => void handleRematch(entry)}
                          className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-amber-300 bg-amber-50 px-2.5 py-1.5 text-[11px] font-medium text-amber-950 transition-colors hover:bg-amber-100 disabled:opacity-50"
                        >
                          <RotateCcw className="h-3 w-3" />
                          <span>{ui.rematch}</span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          );
        })()}
        {/* Desktop Primary Action anchored cleanly inside right column */}
        <div className="hidden pt-1 lg:block">
          {error && (
            <p className="mb-2.5 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-900">
              {error}
            </p>
          )}
          <button
            type="button"
            onClick={handleStartDebate}
            disabled={isStarting}
            className="flex min-h-[54px] w-full items-center justify-center gap-2 rounded-2xl bg-[#18181B] px-6 text-[15px] font-medium text-[#FAF9F6] shadow-sm transition-all hover:bg-[#27272A] active:scale-[0.985] disabled:cursor-not-allowed disabled:opacity-70"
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
                <span>{ui.startDebate}</span>
                <ChevronRight className="h-4 w-4" />
              </>
            )}
          </button>
        </div>
        </div>
      </main>

      {/* Mobile Sticky Thumb-Zone Primary Action */}
      <footer className="sticky bottom-0 border-t border-[#E5E7EB] bg-[#FAF9F6]/95 px-5 pt-3 pb-4 backdrop-blur-sm lg:hidden">
        <div className="mx-auto w-full">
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
        freeRemaining={freeRemaining ?? MAX_FREE_DEBATES}
        limitReached={limitReached}
        onClose={() => setKeyModalOpen(false)}
        onSave={handleSaveUserKey}
      />

      {demoModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-md"
          role="dialog"
          aria-modal="true"
          aria-label="Live demo video"
          onClick={() => setDemoModalOpen(false)}
        >
          <div
            className="flex w-full max-w-[400px] flex-col overflow-hidden rounded-2xl border border-[#DDD5C6] bg-[#FFFDF8] shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-2 border-b border-[#DDD5C6] px-4 py-3">
              <div className="min-w-0">
                <p className="truncate font-serif text-base font-medium text-[#1C1917]">
                  Live Demo
                </p>
                <p className="truncate text-[11px] text-[#57534E]">
                  Full flow across 7 Sarvam AI products
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <a
                  href="https://drive.google.com/file/d/1tTivVHlbdVP5_rlRbQSUz2qkr1dGbD46/view?usp=sharing"
                  target="_blank"
                  rel="noreferrer"
                  className="rounded-full border border-[#DDD5C6] bg-[#F5F0E6] px-2.5 py-1 text-[11px] font-medium text-[#1C1917] transition-colors hover:border-[#1C1917]"
                >
                  Open in Drive
                </a>
                <button
                  type="button"
                  onClick={() => setDemoModalOpen(false)}
                  aria-label="Close demo video"
                  className="flex h-8 w-8 items-center justify-center rounded-full border border-[#DDD5C6] bg-[#F5F0E6] text-[#57534E] transition-colors hover:text-[#1C1917]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>
            <div className="relative aspect-[9/16] max-h-[75vh] w-full bg-black">
              <iframe
                src="https://drive.google.com/file/d/1tTivVHlbdVP5_rlRbQSUz2qkr1dGbD46/preview"
                title="Debate the Author Live Demo"
                allow="autoplay; fullscreen"
                className="h-full w-full border-0"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
