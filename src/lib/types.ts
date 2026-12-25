export type SupportedLanguage = "English" | "Hinglish" | "Hindi" | "Marathi";

export type PersonaId = "author" | "skeptic" | "kid";

export interface LanguageConfig {
  id: SupportedLanguage;
  label: string;
  nativeLabel: string;
  bcp47: "en-IN" | "hi-IN" | "mr-IN";
  ttsCode: "en-IN" | "hi-IN" | "mr-IN";
  styleHint: string;
}

export interface PersonaConfig {
  id: PersonaId;
  name: string;
  tagline: string;
  speaker: "kabir" | "priya" | "shubh";
  pace: number;
  pitch: number;
}

export interface SampleChapter {
  id: string;
  title: string;
  author: string;
  chapterLabel: string;
  readTime: string;
  excerpt: string;
  keyConcepts: string[];
  sampleAnswers: Record<SupportedLanguage, string[]>;
}

export interface ApiTraceEntry {
  step: "document_ai" | "saaras" | "sarvam_105b" | "bulbul";
  label: string;
  model: string;
  mode: "live" | "fallback";
  latencyMs: number;
  detail?: string;
}

export interface DebateTurn {
  turnNumber: number; // 1, 2, or 3
  role: "ai" | "user";
  text: string;
  audioBase64?: string;
  audioMimeType?: string;
  createdAt: string;
  traces?: ApiTraceEntry[];
}

export interface RadarDimensions {
  recall: number; // 0-10
  depth: number; // 0-10
  clarity: number; // 0-10
  defense: number; // 0-10
}

export interface RadarCardData {
  score: number; // 0-10
  personaSurvived: string;
  verdict: string;
  dimensions: RadarDimensions;
  nailedIt: {
    concept: string;
    evidence: string;
  };
  blindSpot: {
    concept: string;
    whyItMatters: string;
    quote?: string;
  };
  misconception?: {
    concept: string;
    correction: string;
    quote?: string;
  } | null;
  takeaways: [string, string, string];
}

export interface BookshelfEntry {
  id: string;
  bookTitle: string;
  author: string;
  chapterLabel: string;
  language: SupportedLanguage;
  persona: PersonaId;
  sourceText: string;
  sampleId?: string;
  radar: RadarCardData;
  completedAt: string;
}

export interface DebateSession {
  id: string;
  bookTitle: string;
  author: string;
  chapterLabel: string;
  sourceType: "sample" | "upload";
  sourceText: string;
  language: SupportedLanguage;
  persona: PersonaId;
  focusConcept?: string; // Used for "Rematch Blind Spot" 2-turn debates
  maxTurns: 2 | 3;
  currentTurn: number; // 1..maxTurns (number of AI questions asked so far)
  userTurnsCompleted: number; // 0..maxTurns
  status: "active" | "ready_to_finish" | "completed";
  turns: DebateTurn[];
  radar?: RadarCardData;
  usedFallback: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface CreateSessionResponse {
  session: Pick<
    DebateSession,
    | "id"
    | "bookTitle"
    | "author"
    | "chapterLabel"
    | "sourceType"
    | "sourceText"
    | "language"
    | "persona"
    | "focusConcept"
    | "maxTurns"
    | "currentTurn"
    | "userTurnsCompleted"
    | "status"
    | "usedFallback"
  >;
  openingTurn: DebateTurn;
  traces: ApiTraceEntry[];
}

export interface TurnResponse {
  session: Pick<
    DebateSession,
    | "id"
    | "currentTurn"
    | "userTurnsCompleted"
    | "status"
    | "usedFallback"
  >;
  userTurn: DebateTurn;
  aiTurn?: DebateTurn;
  traces: ApiTraceEntry[];
}

export interface FinishResponse {
  session: Pick<
    DebateSession,
    | "id"
    | "bookTitle"
    | "author"
    | "chapterLabel"
    | "language"
    | "persona"
    | "status"
    | "usedFallback"
  >;
  radar: RadarCardData;
  traces: ApiTraceEntry[];
}

export const LANGUAGE_CONFIGS: Record<SupportedLanguage, LanguageConfig> = {
  English: {
    id: "English",
    label: "English",
    nativeLabel: "EN",
    bcp47: "en-IN",
    ttsCode: "en-IN",
    styleHint: "Clear, crisp Indian English.",
  },
  Hinglish: {
    id: "Hinglish",
    label: "Hinglish",
    nativeLabel: "हिंग्लिश",
    bcp47: "hi-IN",
    ttsCode: "hi-IN",
    styleHint:
      "Natural urban Hinglish code-mix: English concepts mixed smoothly with conversational Hindi. Write Hindi words in Devanagari or natural Hinglish that sounds sharp when spoken aloud.",
  },
  Hindi: {
    id: "Hindi",
    label: "Hindi",
    nativeLabel: "हिंदी",
    bcp47: "hi-IN",
    ttsCode: "hi-IN",
    styleHint: "Natural, crisp spoken Hindi in Devanagari script. Keep well-known book terms clear.",
  },
  Marathi: {
    id: "Marathi",
    label: "Marathi",
    nativeLabel: "मराठी",
    bcp47: "mr-IN",
    ttsCode: "mr-IN",
    styleHint: "Natural, conversational Marathi in Devanagari script.",
  },
};

export const PERSONA_CONFIGS: Record<PersonaId, PersonaConfig> = {
  author: {
    id: "author",
    name: "The Author",
    tagline: "Defends the core thesis sharply",
    speaker: "kabir",
    pace: 1.02,
    pitch: -0.05,
  },
  skeptic: {
    id: "skeptic",
    name: "The Skeptic",
    tagline: "Challenges weak spots & edge cases",
    speaker: "priya",
    pace: 1.05,
    pitch: 0.0,
  },
  kid: {
    id: "kid",
    name: "10-Year-Old",
    tagline: "Forces simple Feynman clarity",
    speaker: "shubh",
    pace: 1.0,
    pitch: 0.1,
  },
};
