import { SarvamAIClient } from "sarvamai";
import {
  LANGUAGE_CONFIGS,
  PERSONA_CONFIGS,
  type ApiTraceEntry,
  type DebateTurn,
  type PersonaId,
  type PrismCalibration,
  type RadarCardData,
  type SupportedLanguage,
} from "./types";

export type SarvamProduct = "doc_ai" | "stt" | "llm" | "tts";

const PRODUCT_ENV_VARS: Record<SarvamProduct, string> = {
  doc_ai: "SARVAM_DOC_AI_API_KEY",
  stt: "SARVAM_STT_API_KEY",
  llm: "SARVAM_LLM_API_KEY",
  tts: "SARVAM_TTS_API_KEY",
};

const clientCache = new Map<string, SarvamAIClient>();

function isValidKey(value: string | undefined): value is string {
  const trimmed = value?.trim();
  return Boolean(trimmed && trimmed.length > 8 && !trimmed.startsWith("your_"));
}

export function extractUserApiKey(req: Request): string | undefined {
  const raw = req.headers.get("x-sarvam-api-key")?.trim();
  return isValidKey(raw) ? raw : undefined;
}

export function resolveSarvamApiKey(
  product: SarvamProduct,
  apiKeyOverride?: string
): string | undefined {
  if (isValidKey(apiKeyOverride)) return apiKeyOverride.trim();

  const specific = process.env[PRODUCT_ENV_VARS[product]];
  if (isValidKey(specific)) return specific.trim();

  const shared = process.env.SARVAM_API_KEY;
  if (isValidKey(shared)) return shared.trim();

  return undefined;
}

export function hasSarvamApiKey(
  product?: SarvamProduct,
  apiKeyOverride?: string
): boolean {
  if (product) return Boolean(resolveSarvamApiKey(product, apiKeyOverride));
  return (["doc_ai", "stt", "llm", "tts"] as SarvamProduct[]).some((p) =>
    Boolean(resolveSarvamApiKey(p, apiKeyOverride))
  );
}

export function getSarvamClient(
  product: SarvamProduct = "llm",
  apiKeyOverride?: string
): SarvamAIClient {
  const apiSubscriptionKey = resolveSarvamApiKey(product, apiKeyOverride);
  if (!apiSubscriptionKey) {
    throw new Error(
      `${PRODUCT_ENV_VARS[product]} (or fallback SARVAM_API_KEY) is not configured in environment.`
    );
  }
  const existing = clientCache.get(apiSubscriptionKey);
  if (existing) return existing;

  const client = new SarvamAIClient({ apiSubscriptionKey });
  clientCache.set(apiSubscriptionKey, client);
  return client;
}

function extractTextFromDocAiResults(results: unknown): string {
  if (!results || typeof results !== "object") return "";
  const doc = results as {
    documents?: Array<{
      pages?: Array<{
        markdown?: string;
        text?: string;
        blocks?: Array<{ text?: string; content?: string }>;
      }>;
    }>;
  };
  const chunks: string[] = [];
  for (const d of doc.documents ?? []) {
    for (const p of d.pages ?? []) {
      if (p.markdown) {
        chunks.push(p.markdown);
      } else if (p.text) {
        chunks.push(p.text);
      } else if (Array.isArray(p.blocks)) {
        const sorted = [...p.blocks] as Array<{
          text?: string;
          content?: string;
          reading_order?: number;
        }>;
        sorted.sort((a, b) => (a.reading_order ?? 0) - (b.reading_order ?? 0));
        for (const b of sorted) {
          if (b.text) chunks.push(b.text);
          else if (b.content) chunks.push(b.content);
        }
      }
    }
  }
  return chunks.join("\n\n").trim();
}

export async function parseDocumentWithSarvam(
  file: File,
  language: SupportedLanguage,
  apiKeyOverride?: string
): Promise<{ text: string; trace: ApiTraceEntry }> {
  const started = Date.now();
  if (!hasSarvamApiKey("doc_ai", apiKeyOverride)) {
    return {
      text: "",
      trace: {
        step: "document_ai",
        label: "Document AI",
        model: "sarvam-vision-v1",
        mode: "fallback",
        latencyMs: Date.now() - started,
        detail: "Demo mode (set SARVAM_DOC_AI_API_KEY or SARVAM_API_KEY)",
      },
    };
  }

  const client = getSarvamClient("doc_ai", apiKeyOverride);
  const langConfig = LANGUAGE_CONFIGS[language];
  const arrayBuffer = await file.arrayBuffer();
  const buffer = Buffer.from(arrayBuffer);

  const startRes = await client.docAi.parse({
    file: [
      {
        data: buffer,
        filename: file.name || "chapter-page.jpg",
        contentType: file.type || "image/jpeg",
      },
    ],
    language: langConfig.bcp47,
    output_format: "md",
    auto_orient: true,
  });

  const jobId = startRes.job_id;
  if (!jobId) {
    throw new Error("Document AI did not return a job_id.");
  }

  // Poll up to ~45 seconds for a single book page / short PDF (route maxDuration = 60s)
  const deadline = Date.now() + 45000;
  let finalStatus = "pending";
  while (Date.now() < deadline) {
    const statusRes = await client.docAi.getStatus(jobId);
    finalStatus = String(statusRes.status ?? "pending");
    console.info(`[doc-ai] job ${jobId} status: ${finalStatus} (${Date.now() - started}ms)`);
    if (
      finalStatus === "completed" ||
      finalStatus === "partially_completed" ||
      finalStatus === "failed" ||
      finalStatus === "rejected"
    ) {
      break;
    }
    await new Promise((r) => setTimeout(r, 1500));
  }

  if (finalStatus !== "completed" && finalStatus !== "partially_completed") {
    throw new Error(`Document AI job ended with status: ${finalStatus}`);
  }

  const results = await client.docAi.getResults(jobId, { format: "json" });
  const extracted = extractTextFromDocAiResults(results);
  if (!extracted) {
    throw new Error("Document AI could not extract readable text from the page.");
  }

  return {
    text: extracted,
    trace: {
      step: "document_ai",
      label: "Document AI",
      model: "sarvam-vision-v1",
      mode: "live",
      latencyMs: Date.now() - started,
      detail: `${extracted.length} chars parsed`,
    },
  };
}

function normalizeAudioContentType(rawType: string): string {
  const base = rawType.split(";")[0].trim().toLowerCase();
  return base || "audio/webm";
}

export async function transcribeWithSaaras(params: {
  audioBuffer: Buffer;
  filename: string;
  contentType: string;
  language: SupportedLanguage;
  apiKeyOverride?: string;
}): Promise<{ transcript: string; trace: ApiTraceEntry }> {
  const started = Date.now();
  const langConfig = LANGUAGE_CONFIGS[params.language];
  const client = getSarvamClient("stt", params.apiKeyOverride);

  const res = await client.speechToText.transcribe({
    file: {
      data: params.audioBuffer,
      filename: params.filename,
      contentType: normalizeAudioContentType(params.contentType),
    },
    model: "saaras:v4",
    mode: "codemix",
    language_code: params.language === "Hinglish" ? "hi-IN" : langConfig.bcp47,
  });

  const transcript = (res.transcript ?? "").trim();
  return {
    transcript,
    trace: {
      step: "saaras",
      label: "Saaras STT",
      model: "saaras:v4 (codemix)",
      mode: "live",
      latencyMs: Date.now() - started,
      detail: `${transcript.split(/\s+/).filter(Boolean).length} words`,
    },
  };
}

export async function completeWithSarvam105B(params: {
  systemPrompt: string;
  userPrompt?: string;
  jsonMode?: boolean;
  maxTokens?: number;
  temperature?: number;
  apiKeyOverride?: string;
}): Promise<{ text: string; trace: ApiTraceEntry }> {
  const started = Date.now();
  const client = getSarvamClient("llm", params.apiKeyOverride);

  const messages: Array<{ role: "system" | "user"; content: string }> = [
    { role: "system", content: params.systemPrompt },
  ];
  if (params.userPrompt) {
    messages.push({ role: "user", content: params.userPrompt });
  } else {
    messages.push({ role: "user", content: "Begin." });
  }

  const res = await client.chat.completions({
    model: "sarvam-105b-conversations",
    messages,
    temperature: params.temperature ?? 0.55,
    max_tokens: params.maxTokens ?? 400,
    ...(params.jsonMode ? { response_format: { type: "json_object" } } : {}),
  });

  const content = res.choices?.[0]?.message?.content ?? "";
  const cleaned = typeof content === "string" ? content.trim() : "";

  return {
    text: cleaned,
    trace: {
      step: "sarvam_105b",
      label: "Sarvam 105B",
      model: "sarvam-105b-conversations",
      mode: "live",
      latencyMs: Date.now() - started,
      detail: params.jsonMode ? "Structured JSON" : `${cleaned.length} chars`,
    },
  };
}

export async function synthesizeWithBulbul(params: {
  text: string;
  language: SupportedLanguage;
  persona: PersonaId;
  apiKeyOverride?: string;
}): Promise<{ audioBase64?: string; mimeType: string; trace: ApiTraceEntry }> {
  const started = Date.now();
  const langConfig = LANGUAGE_CONFIGS[params.language];
  const personaConfig = PERSONA_CONFIGS[params.persona];

  if (!hasSarvamApiKey("tts", params.apiKeyOverride)) {
    return {
      audioBase64: undefined,
      mimeType: "audio/wav",
      trace: {
        step: "bulbul",
        label: "Bulbul TTS",
        model: "Sarvam's latest TTS model",
        mode: "fallback",
        latencyMs: Date.now() - started,
        detail: "Demo mode (set SARVAM_TTS_API_KEY or SARVAM_API_KEY)",
      },
    };
  }

  const v4Speaker = langConfig.v4Speakers[params.persona] ?? personaConfig.speaker;
  type TtsSpeaker = Parameters<SarvamAIClient["textToSpeech"]["convert"]>[0]["speaker"];
  type TtsModel = Parameters<SarvamAIClient["textToSpeech"]["convert"]>[0]["model"];

  if (langConfig.preferV3Tts) {
    try {
      const client = getSarvamClient("tts", params.apiKeyOverride);
      const res = await client.textToSpeech.convert({
        text: params.text.slice(0, 2000),
        language_code: langConfig.ttsCode,
        model: "bulbul:v3",
        speaker: personaConfig.speaker,
        pace: personaConfig.pace,
        pitch: personaConfig.pitch,
        enable_preprocessing: true,
      });
      const audioBase64 = res.audios?.[0];
      return {
        audioBase64,
        mimeType: "audio/wav",
        trace: {
          step: "bulbul",
          label: "Bulbul TTS",
          model: `bulbul:v3 (${personaConfig.speaker})`,
          mode: audioBase64 ? "live" : "fallback",
          latencyMs: Date.now() - started,
          detail: audioBase64 ? `${Math.round(audioBase64.length / 1024)} KB wav` : "No audio returned",
        },
      };
    } catch (v3Err) {
      return {
        audioBase64: undefined,
        mimeType: "audio/wav",
        trace: {
          step: "bulbul",
          label: "Bulbul TTS",
          model: "bulbul:v3",
          mode: "fallback",
          latencyMs: Date.now() - started,
          detail: v3Err instanceof Error ? v3Err.message.slice(0, 60) : "TTS fallback",
        },
      };
    }
  }

  try {
    const client = getSarvamClient("tts", params.apiKeyOverride);
    const res = await client.textToSpeech.convert({
      text: params.text.slice(0, 2000),
      language_code: langConfig.ttsCode,
      model: "bulbul:v4-pro" as TtsModel,
      speaker: v4Speaker as TtsSpeaker,
      pace: personaConfig.pace,
      enable_preprocessing: true,
    });

    const audioBase64 = res.audios?.[0];
    return {
      audioBase64,
      mimeType: "audio/wav",
      trace: {
        step: "bulbul",
        label: "Bulbul TTS",
        model: "Sarvam's latest TTS model",
        mode: audioBase64 ? "live" : "fallback",
        latencyMs: Date.now() - started,
        detail: audioBase64 ? `${Math.round(audioBase64.length / 1024)} KB wav` : "No audio returned",
      },
    };
  } catch (v4Err) {
    // Graceful fallback to bulbul:v3 if latest model rejects a speaker/region
    try {
      const client = getSarvamClient("tts", params.apiKeyOverride);
      const res = await client.textToSpeech.convert({
        text: params.text.slice(0, 2000),
        language_code: langConfig.ttsCode,
        model: "bulbul:v3",
        speaker: personaConfig.speaker,
        pace: personaConfig.pace,
        pitch: personaConfig.pitch,
        enable_preprocessing: true,
      });
      const audioBase64 = res.audios?.[0];
      return {
        audioBase64,
        mimeType: "audio/wav",
        trace: {
          step: "bulbul",
          label: "Bulbul TTS",
          model: `bulbul:v3 (${personaConfig.speaker})`,
          mode: audioBase64 ? "live" : "fallback",
          latencyMs: Date.now() - started,
          detail: audioBase64 ? `${Math.round(audioBase64.length / 1024)} KB wav` : "No audio returned",
        },
      };
    } catch {
      return {
        audioBase64: undefined,
        mimeType: "audio/wav",
        trace: {
          step: "bulbul",
          label: "Bulbul TTS",
          model: "Sarvam's latest TTS model",
          mode: "fallback",
          latencyMs: Date.now() - started,
          detail: v4Err instanceof Error ? v4Err.message.slice(0, 60) : "TTS fallback",
        },
      };
    }
  }
}

/* -------------------------------------------------------------------------- */
/* Sarvam Prism (Calibrated Recall Scoring) & Translate                       */
/* -------------------------------------------------------------------------- */

const PRISM_DEPTH_LABELS = ["surface", "basic", "solid", "strong", "mastery"] as const;

export async function evaluateWithSarvamPrism(params: {
  sourceText: string;
  history: DebateTurn[];
  apiKeyOverride?: string;
}): Promise<{ prism?: PrismCalibration; trace: ApiTraceEntry }> {
  const started = Date.now();
  if (!hasSarvamApiKey("llm", params.apiKeyOverride)) {
    return {
      prism: undefined,
      trace: {
        step: "prism",
        label: "Sarvam Prism",
        model: "sarvam-prism",
        mode: "fallback",
        latencyMs: Date.now() - started,
        detail: "Demo mode (set SARVAM_API_KEY)",
      },
    };
  }

  try {
    const client = getSarvamClient("llm", params.apiKeyOverride);
    const readerTranscript = params.history
      .filter((t) => t.role === "user")
      .map((t) => `Turn ${t.turnNumber}: ${t.text}`)
      .join("\n");

    const state = `CHAPTER EXCERPT:\n${params.sourceText.slice(0, 3500)}\n\nREADER ANSWERS:\n${readerTranscript}`;
    const res = await client.decisions.create({
      model: "sarvam-prism",
      state,
      questions: {
        understood: {
          type: "noul",
          instructions: "Did the reader clearly explain the core thesis of the chapter?",
        },
        misconception: {
          type: "noul",
          instructions:
            "Did the reader express a clear misconception or factual error about the chapter?",
        },
        depth: {
          type: "score",
          criteria: [...PRISM_DEPTH_LABELS],
        },
      },
    });

    const answers = (res as {
      answers?: {
        understood?: { noul?: number };
        misconception?: { noul?: number };
        depth?: { score?: number; legend?: Record<string, string> };
      };
    }).answers;

    const uProb = typeof answers?.understood?.noul === "number" ? answers.understood.noul : 0.7;
    const mProb =
      typeof answers?.misconception?.noul === "number" ? answers.misconception.noul : 0.1;
    const dScore = typeof answers?.depth?.score === "number" ? answers.depth.score : 2;
    const roundedIdx = Math.min(4, Math.max(0, Math.round(dScore)));
    const depthLabel =
      answers?.depth?.legend?.[String(roundedIdx)] ?? PRISM_DEPTH_LABELS[roundedIdx];

    const prism: PrismCalibration = {
      understoodPct: Math.round(uProb * 100),
      misconceptionPct: Math.round(mProb * 100),
      depthScore: Number(dScore.toFixed(1)),
      depthLabel,
    };

    return {
      prism,
      trace: {
        step: "prism",
        label: "Sarvam Prism",
        model: "sarvam-prism",
        mode: "live",
        latencyMs: Date.now() - started,
        detail: `${prism.understoodPct}% understood · ${prism.depthLabel}`,
      },
    };
  } catch (err) {
    return {
      prism: undefined,
      trace: {
        step: "prism",
        label: "Sarvam Prism",
        model: "sarvam-prism",
        mode: "fallback",
        latencyMs: Date.now() - started,
        detail: err instanceof Error ? err.message.slice(0, 60) : "Prism fallback",
      },
    };
  }
}

export async function translateWithSarvam(params: {
  text: string;
  targetLanguage: SupportedLanguage;
  sourceLanguageCode?: string;
  apiKeyOverride?: string;
}): Promise<{ translatedText: string; trace: ApiTraceEntry }> {
  const started = Date.now();
  const targetCode = LANGUAGE_CONFIGS[params.targetLanguage].ttsCode;

  if (!hasSarvamApiKey("llm", params.apiKeyOverride)) {
    return {
      translatedText: params.text,
      trace: {
        step: "translate",
        label: "Sarvam Translate",
        model: "mayura:v1",
        mode: "fallback",
        latencyMs: Date.now() - started,
        detail: "Demo mode (set SARVAM_API_KEY)",
      },
    };
  }

  try {
    const client = getSarvamClient("llm", params.apiKeyOverride);
    const res = await client.text.translate({
      input: params.text.slice(0, 1000),
      source_language_code: (params.sourceLanguageCode ?? "en-IN") as Parameters<
        SarvamAIClient["text"]["translate"]
      >[0]["source_language_code"],
      target_language_code: targetCode,
    });
    const translatedText = (res.translated_text ?? "").trim() || params.text;
    return {
      translatedText,
      trace: {
        step: "translate",
        label: "Sarvam Translate",
        model: `translate (${targetCode})`,
        mode: "live",
        latencyMs: Date.now() - started,
        detail: `${translatedText.length} chars`,
      },
    };
  } catch (err) {
    return {
      translatedText: params.text,
      trace: {
        step: "translate",
        label: "Sarvam Translate",
        model: `translate (${targetCode})`,
        mode: "fallback",
        latencyMs: Date.now() - started,
        detail: err instanceof Error ? err.message.slice(0, 60) : "Translate fallback",
      },
    };
  }
}

/* -------------------------------------------------------------------------- */
/* Sarvam Dictate (Clean Voice-to-Notes for Paste Notes)                      */
/* -------------------------------------------------------------------------- */

export async function dictateWithSarvam(params: {
  audioBuffer: Buffer;
  filename: string;
  contentType: string;
  language: SupportedLanguage;
  apiKeyOverride?: string;
}): Promise<{ text: string; transcript: string; trace: ApiTraceEntry }> {
  const started = Date.now();
  const langConfig = LANGUAGE_CONFIGS[params.language];
  const client = getSarvamClient("stt", params.apiKeyOverride);

  type DictateLang = Parameters<SarvamAIClient["dictate"]["transcribe"]>[0]["language_code"];
  const dictateLang: DictateLang =
    langConfig.bcp47 === "od-IN" ? undefined : (langConfig.bcp47 as DictateLang);

  const res = await client.dictate.transcribe({
    file: {
      data: params.audioBuffer,
      filename: params.filename,
      contentType: normalizeAudioContentType(params.contentType),
    },
    ...(dictateLang ? { language_code: dictateLang } : {}),
    mode: "codemix",
    style: { preset: "clean" },
  });

  const cleanText = (res.text ?? res.transcript ?? "").trim();
  const rawTranscript = (res.transcript ?? "").trim();

  return {
    text: cleanText,
    transcript: rawTranscript,
    trace: {
      step: "dictate",
      label: "Sarvam Dictate",
      model: "dictate",
      mode: "live",
      latencyMs: Date.now() - started,
      detail: `${cleanText.split(/\s+/).filter(Boolean).length} clean words`,
    },
  };
}

/* -------------------------------------------------------------------------- */
/* Graceful Demo Fallback Helpers (used only when SARVAM_API_KEY is absent)   */
/* -------------------------------------------------------------------------- */

export function buildFallbackOpeningQuestion(params: {
  bookTitle: string;
  language: SupportedLanguage;
  persona: PersonaId;
}): string {
  const isAtomic = params.bookTitle.toLowerCase().includes("atomic");

  if (params.language === "Hinglish") {
    if (isAtomic) {
      return params.persona === "kid"
        ? "Agar roz sirf 1 percent better banne se kuch bada dikhta hi nahi, toh yeh idea actually kaam kaise karta hai?"
        : "Is chapter ke hisaab se log goals pe focus karne ke baad bhi kyun fail ho jaate hain? Ek line mein samjhao.";
    }
    return "Do smart log bilkul opposite financial decisions le sakte hain, phir bhi dono apni jagah sahi kaise ho sakte hain?";
  }

  if (params.language === "Hindi") {
    if (isAtomic) {
      return "इस अध्याय के अनुसार केवल लक्ष्य तय करने के बाद भी ज़्यादातर लोग क्यों हार जाते हैं?";
    }
    return "दो समझदार लोग बिल्कुल अलग वित्तीय फ़ैसले कैसे ले सकते हैं और फिर भी दोनों सही क्यों हो सकते हैं?";
  }

  if (params.language === "Marathi") {
    if (isAtomic) {
      return "या प्रकरणाच्या मते फक्त ध्येय ठरवूनही बहुतेक लोक का अपयशी ठरतात?";
    }
    return "दोन हुशार व्यक्ती पूर्णपणे वेगळे आर्थिक निर्णय घेऊ शकतात, तरीही दोघेही बरोबर कसे असू शकतात?";
  }

  // English
  if (isAtomic) {
    return params.persona === "skeptic"
      ? "Most Olympians share the exact same goal of winning gold. So if goals don't separate winners from losers, what actually does?"
      : "If improving by 1 percent a day is almost invisible, why does James Clear claim it matters more than one massive breakthrough?";
  }
  return params.persona === "kid"
    ? "Why do two grown-ups with the same math numbers still make completely opposite choices with their money?"
    : "Housel says spreadsheets miss the real reason people invest or panic. What actually drives our financial decisions?";
}

export function buildFallbackFollowUp(params: {
  bookTitle: string;
  language: SupportedLanguage;
  persona: PersonaId;
  nextTurnNumber: number;
}): string {
  const isAtomic = params.bookTitle.toLowerCase().includes("atomic");

  if (params.language === "Hinglish") {
    if (isAtomic) {
      return params.nextTurnNumber === 2
        ? "Fair point. Par agar mahino tak koi result hi na dikhe toh log quit kyun nahi kar dete—author us phase ko kya kehta hai?"
        : "Last round! Winners aur losers ka goal same hota hai. Toh actual difference kya hai jo daily progress ko lock karta hai?";
    }
    return params.nextTurnNumber === 2
      ? "Solid start. Par agar numbers sabke paas same hain, toh spreadsheet kyun fail ho jaati hai?"
      : "Last question: jawani ke early economic experiences aapke lifelong risk instinct ko kaise lock karte hain?";
  }

  if (params.language === "Hindi") {
    return params.nextTurnNumber === 2
      ? "अच्छा उत्तर। लेकिन जब महीनों तक कोई परिणाम नहीं दिखता, तो लेखक उस कठिन चरण को क्या कहते हैं?"
      : "अंतिम प्रश्न: यदि दो लोगों के पास समान जानकारी है, तो उनके दैनिक निर्णय या सिस्टम में असली अंतर क्या होता है?";
  }

  if (params.language === "Marathi") {
    return params.nextTurnNumber === 2
      ? "छान मुद्दा. पण महिनोनमहिने कोणताही परिणाम दिसत नाही, त्या टप्प्याला लेखक काय म्हणतात?"
      : "शेवटचा प्रश्न: जर माहिती सारखीच असेल, तर दोघांच्या निर्णयात खरा फरक कशामुळे पडतो?";
  }

  if (isAtomic) {
    return params.nextTurnNumber === 2
      ? "Solid grasp. Now challenge yourself: what happens during the weeks when your effort feels completely invisible—what does Clear call that trap?"
      : "Final round! Every competitor sets out with the same finish line. Defend why systems beat goals in one crisp sentence.";
  }
  return params.nextTurnNumber === 2
    ? "Good point. Yet spreadsheets can calculate crash probabilities perfectly. Why does Housel say real decisions still ignore them?"
    : "Final round! Give one concrete example of how someone's early-adulthood economy shapes how they judge risk forever.";
}

export function buildFallbackRadar(params: {
  bookTitle: string;
  language: SupportedLanguage;
  persona: PersonaId;
  history: DebateTurn[];
}): RadarCardData {
  const personaName = PERSONA_CONFIGS[params.persona].name;
  const userText = params.history
    .filter((t) => t.role === "user")
    .map((t) => t.text)
    .join(" ");
  const wordCount = userText.split(/\s+/).filter(Boolean).length;
  const isAtomic = params.bookTitle.toLowerCase().includes("atomic");
  const hasAttempt = wordCount >= 12;
  const score = hasAttempt ? Math.min(7, Math.max(4, Math.round(3 + wordCount / 22))) : 3;
  const dimensions = {
    recall: score,
    depth: Math.max(1, Math.min(10, score - 1)),
    clarity: Math.max(1, Math.min(10, score)),
    defense: Math.max(1, Math.min(10, score - 1)),
  };

  if (isAtomic) {
    return {
      score,
      personaSurvived: personaName,
      verdict: hasAttempt
        ? "Fallback summary — review the core ideas below"
        : "Brief answer — try explaining the mechanism out loud",
      dimensions,
      nailedIt: {
        concept: hasAttempt ? "Engaged with the debate prompt" : "Started the active recall round",
        evidence: hasAttempt
          ? "You attempted to explain your takeaway in your own words. Check the blind spot below to tighten the exact chapter mechanism."
          : "Your response was very short, so no specific concept from the chapter could be credited yet.",
      },
      blindSpot: {
        concept: "Time magnifies both good & bad habits",
        whyItMatters:
          "Clear emphasizes that compounding cuts both ways—bad habits quietly erode you by 1% daily just as silently as good ones build you.",
        quote: "Good habits make time your ally. Bad habits make time your enemy.",
      },
      misconception:
        wordCount < 25
          ? {
              concept: "Over-relying on goal-setting",
              correction:
                "Goals only set direction; it's the daily system that actually determines whether you make progress.",
              quote: "Winners and losers often share the exact same goals.",
            }
          : null,
      takeaways: [
        "1% better daily compounds to 37× in a single year.",
        "Stored effort breaks through the Plateau of Latent Potential.",
        "Winners and losers share goals—daily systems decide outcomes.",
      ],
    };
  }

  return {
    score,
    personaSurvived: personaName,
    verdict: "Nuanced grasp of behavioral money instincts",
    dimensions,
    nailedIt: {
      concept: "Lived experience shapes financial beliefs",
      evidence:
        "You articulated why two rational people arrive at totally different risk choices based on the slice of history they experienced.",
    },
    blindSpot: {
      concept: "Early-adulthood anchoring effect",
      whyItMatters:
        "Housel highlights that market conditions in your twenties disproportionately anchor how you judge inflation and risk for life.",
      quote:
        "Our instincts about risk, saving, and trust in markets get anchored to what happened to us when we were young adults.",
    },
    misconception: null,
    takeaways: [
      "0.00000001% of events shape ~80% of your worldview.",
      "Financial choices happen at dinner tables, not spreadsheets.",
      "No one is crazy—everyone is playing a different game.",
    ],
  };
}

function clampDim(val: unknown, fallback: number): number {
  if (typeof val !== "number" || !Number.isFinite(val)) return fallback;
  return Math.min(10, Math.max(1, Math.round(val)));
}

export function safeParseRadarJson(raw: string): RadarCardData | null {
  try {
    const cleaned = raw
      .replace(/^```json\s*/i, "")
      .replace(/^```\s*/i, "")
      .replace(/\s*```$/i, "")
      .trim();
    const parsed = JSON.parse(cleaned) as Partial<RadarCardData> & {
      personaSurvived?: string | boolean;
    };
    if (
      typeof parsed.score !== "number" ||
      !parsed.blindSpot?.concept ||
      !Array.isArray(parsed.takeaways) ||
      parsed.takeaways.length < 1
    ) {
      return null;
    }
    const score = Math.min(10, Math.max(1, Math.round(parsed.score)));
    const nailedConcept =
      typeof parsed.nailedIt?.concept === "string" && parsed.nailedIt.concept.trim()
        ? parsed.nailedIt.concept.trim()
        : "Not yet nailed";
    const nailedEvidence =
      typeof parsed.nailedIt?.evidence === "string" && parsed.nailedIt.evidence.trim()
        ? parsed.nailedIt.evidence.trim()
        : "None of the chapter's core ideas were clearly explained yet. Review the blind spot and quote below.";
    const personaLabel =
      typeof parsed.personaSurvived === "string" && parsed.personaSurvived.trim()
        ? parsed.personaSurvived.trim()
        : "The Author";
    const safeTakeaways: [string, string, string] = [
      String(parsed.takeaways[0] ?? "Review the chapter excerpt and explain it in your own words."),
      String(parsed.takeaways[1] ?? "Anchor your recall on the author's main mechanism."),
      String(parsed.takeaways[2] ?? "Run a quick 2-turn Rematch to lock this concept in."),
    ];
    return {
      score,
      personaSurvived: personaLabel,
      verdict: parsed.verdict || "Active recall debrief ready",
      dimensions: {
        recall: clampDim(parsed.dimensions?.recall, score),
        depth: clampDim(parsed.dimensions?.depth, Math.max(1, score - 1)),
        clarity: clampDim(parsed.dimensions?.clarity, score),
        defense: clampDim(parsed.dimensions?.defense, score),
      },
      nailedIt: {
        concept: nailedConcept,
        evidence: nailedEvidence,
      },
      blindSpot: {
        concept: parsed.blindSpot.concept,
        whyItMatters: parsed.blindSpot.whyItMatters || "",
        quote:
          typeof parsed.blindSpot.quote === "string" && parsed.blindSpot.quote.trim()
            ? parsed.blindSpot.quote.trim()
            : undefined,
      },
      misconception: parsed.misconception?.concept
        ? {
            concept: parsed.misconception.concept,
            correction: parsed.misconception.correction || "",
            quote:
              typeof parsed.misconception.quote === "string" &&
              parsed.misconception.quote.trim()
                ? parsed.misconception.quote.trim()
                : undefined,
          }
        : null,
      takeaways: safeTakeaways,
    };
  } catch {
    return null;
  }
}
