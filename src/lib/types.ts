export type SupportedLanguage =
  | "English"
  | "Hinglish"
  | "Hindi"
  | "Marathi"
  | "Tamil"
  | "Telugu"
  | "Bengali"
  | "Kannada"
  | "Gujarati"
  | "Malayalam"
  | "Punjabi"
  | "Odia";

export type PersonaId = "author" | "skeptic" | "kid";

export interface LanguageConfig {
  id: SupportedLanguage;
  label: string;
  nativeLabel: string;
  bcp47:
    | "en-IN"
    | "hi-IN"
    | "mr-IN"
    | "ta-IN"
    | "te-IN"
    | "bn-IN"
    | "kn-IN"
    | "gu-IN"
    | "ml-IN"
    | "pa-IN"
    | "od-IN";
  ttsCode:
    | "en-IN"
    | "hi-IN"
    | "mr-IN"
    | "ta-IN"
    | "te-IN"
    | "bn-IN"
    | "kn-IN"
    | "gu-IN"
    | "ml-IN"
    | "pa-IN"
    | "od-IN";
  v4Speakers: Record<PersonaId, string>;
  preferV3Tts?: boolean;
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
  sampleAnswers: Partial<Record<SupportedLanguage, string[]>> & { English: string[] };
}

export interface ApiTraceEntry {
  step: "document_ai" | "saaras" | "sarvam_105b" | "bulbul" | "prism" | "translate" | "dictate";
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

export interface PrismCalibration {
  understoodPct: number; // 0-100 calibrated probability
  misconceptionPct: number; // 0-100 calibrated probability
  depthScore: number; // 0-4 scale
  depthLabel: string; // surface | basic | solid | strong | mastery
}

export interface RadarCardData {
  score: number; // 0-10
  personaSurvived: string;
  verdict: string;
  dimensions: RadarDimensions;
  prism?: PrismCalibration;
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

export const SUPPORTED_LANGUAGES: SupportedLanguage[] = [
  "English",
  "Hinglish",
  "Hindi",
  "Marathi",
  "Tamil",
  "Telugu",
  "Bengali",
  "Kannada",
  "Gujarati",
  "Malayalam",
  "Punjabi",
  "Odia",
];

export const LANGUAGE_CONFIGS: Record<SupportedLanguage, LanguageConfig> = {
  English: {
    id: "English",
    label: "English",
    nativeLabel: "EN",
    bcp47: "en-IN",
    ttsCode: "en-IN",
    v4Speakers: {
      author: "shubh_en_audiobook",
      skeptic: "simran_en_conversation",
      kid: "nupur_en_kids",
    },
    styleHint: "Clear, crisp Indian English.",
  },
  Hinglish: {
    id: "Hinglish",
    label: "Hinglish",
    nativeLabel: "हिंग्लिश",
    bcp47: "hi-IN",
    ttsCode: "hi-IN",
    v4Speakers: {
      author: "shubh_enhi_companion",
      skeptic: "simran_enhi_companion",
      kid: "ishita_enhi_companion",
    },
    styleHint:
      "Natural urban Hinglish code-mix: English concepts mixed smoothly with conversational Hindi that sounds sharp when spoken aloud.",
  },
  Hindi: {
    id: "Hindi",
    label: "Hindi",
    nativeLabel: "हिंदी",
    bcp47: "hi-IN",
    ttsCode: "hi-IN",
    v4Speakers: {
      author: "kabir_hi_conversational",
      skeptic: "shreya_hi_conversational",
      kid: "kunal_hi_kids",
    },
    styleHint: "Natural, crisp spoken Hindi in Devanagari script. Keep well-known book terms clear.",
  },
  Marathi: {
    id: "Marathi",
    label: "Marathi",
    nativeLabel: "मराठी",
    bcp47: "mr-IN",
    ttsCode: "mr-IN",
    v4Speakers: {
      author: "soham_mr_narration",
      skeptic: "ishita_mr_conversational",
      kid: "rupali_mr_stories",
    },
    styleHint: "Natural, conversational Marathi in Devanagari script.",
  },
  Tamil: {
    id: "Tamil",
    label: "Tamil",
    nativeLabel: "தமிழ்",
    bcp47: "ta-IN",
    ttsCode: "ta-IN",
    v4Speakers: {
      author: "vijay_ta_narration",
      skeptic: "meenakshi_ta_narration",
      kid: "nila_ta_customer",
    },
    styleHint: "Natural, clear conversational Tamil script.",
  },
  Telugu: {
    id: "Telugu",
    label: "Telugu",
    nativeLabel: "తెలుగు",
    bcp47: "te-IN",
    ttsCode: "te-IN",
    v4Speakers: {
      author: "tarun_te_narration",
      skeptic: "kavitha_te_conversation",
      kid: "lavanya_te_narration",
    },
    styleHint: "Natural, clear conversational Telugu script.",
  },
  Bengali: {
    id: "Bengali",
    label: "Bengali",
    nativeLabel: "বাংলা",
    bcp47: "bn-IN",
    ttsCode: "bn-IN",
    v4Speakers: {
      author: "arnab_bn_conversation",
      skeptic: "roopa_bn_conversational",
      kid: "bimal_bn_suspense",
    },
    styleHint: "Natural, conversational Bengali script.",
  },
  Kannada: {
    id: "Kannada",
    label: "Kannada",
    nativeLabel: "ಕನ್ನಡ",
    bcp47: "kn-IN",
    ttsCode: "kn-IN",
    v4Speakers: {
      author: "chetan_kn_conversation",
      skeptic: "chaitra_kn_conversation",
      kid: "hamsa_kn_narration",
    },
    styleHint: "Natural, clear conversational Kannada script.",
  },
  Gujarati: {
    id: "Gujarati",
    label: "Gujarati",
    nativeLabel: "ગુજરાતી",
    bcp47: "gu-IN",
    ttsCode: "gu-IN",
    v4Speakers: {
      author: "bhavik_gu_conversation",
      skeptic: "pooja_gu_conversational",
      kid: "pooja_gu_customer",
    },
    styleHint: "Natural, conversational Gujarati script.",
  },
  Malayalam: {
    id: "Malayalam",
    label: "Malayalam",
    nativeLabel: "മലയാളം",
    bcp47: "ml-IN",
    ttsCode: "ml-IN",
    v4Speakers: {
      author: "midhun_ml_companion",
      skeptic: "anagha_ml_companion",
      kid: "nimisha_ml_companion",
    },
    styleHint: "Natural, conversational Malayalam script.",
  },
  Punjabi: {
    id: "Punjabi",
    label: "Punjabi",
    nativeLabel: "ਪੰਜਾਬੀ",
    bcp47: "pa-IN",
    ttsCode: "pa-IN",
    v4Speakers: {
      author: "anand_pa_conversation",
      skeptic: "harpreet_pa_narration",
      kid: "anand_pa_customer",
    },
    styleHint: "Natural, conversational Punjabi in Gurmukhi script.",
  },
  Odia: {
    id: "Odia",
    label: "Odia",
    nativeLabel: "ଓଡ଼ିଆ",
    bcp47: "od-IN",
    ttsCode: "od-IN",
    v4Speakers: {
      author: "kabir",
      skeptic: "priya",
      kid: "shubh",
    },
    preferV3Tts: true,
    styleHint: "Natural, conversational Odia script.",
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
