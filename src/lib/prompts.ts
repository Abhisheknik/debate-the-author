import {
  LANGUAGE_CONFIGS,
  PERSONA_CONFIGS,
  type DebateTurn,
  type PersonaId,
  type SupportedLanguage,
} from "./types";

function getPersonaInstruction(persona: PersonaId): string {
  switch (persona) {
    case "author":
      return `You are **The Author** of this book chapter—sharp, articulate, slightly protective of your core thesis. You want to verify the reader truly understood the *mechanism* behind your argument rather than repeating slogans. Push back warmly yet firmly when they stay vague.`;
    case "skeptic":
      return `You are **The Skeptic**—a sharp intellectual challenger who loves stress-testing ideas. Respect the chapter, but probe for edge cases, weak assumptions, or spots where the reader oversimplified the author's claim.`;
    case "kid":
      return `You are a curious **10-Year-Old**—bright, impatient with jargon, and genuinely eager to get it. Whenever the reader uses fancy book words or buzzphrases, politely poke at them and ask "wait, why does that actually work in real life?"`;
  }
}

export function buildOpeningQuestionPrompt(params: {
  bookTitle: string;
  author: string;
  chapterLabel: string;
  sourceText: string;
  language: SupportedLanguage;
  persona: PersonaId;
  focusConcept?: string;
  maxTurns?: number;
}): string {
  const lang = LANGUAGE_CONFIGS[params.language];
  const persona = PERSONA_CONFIGS[params.persona];
  const totalTurns = params.maxTurns ?? 3;
  const rematchLine = params.focusConcept
    ? `\nREMATCH FOCUS: In a previous debate, the reader missed "${params.focusConcept}". Target this exact concept sharply in your opening question!`
    : "";

  return `You are running Turn 1 of a ${totalTurns}-turn active recall voice debate called "Debate the Author".

${getPersonaInstruction(params.persona)}

Target Language: ${lang.label}. ${lang.styleHint}
Persona Name: ${persona.name}.${rematchLine}

CHAPTER EXCERPT (${params.bookTitle} by ${params.author} — ${params.chapterLabel}):
"""
${params.sourceText.slice(0, 6000)}
"""

TASK:
Ask EXACTLY ONE sharp, thought-provoking opening question grounded directly in the chapter excerpt above.
- Keep it concise: 1–2 spoken sentences max (under 38 words) so it sounds natural when read aloud by TTS.
- Do NOT summarize the chapter.
- Do NOT use markdown bullets, quotes around the entire message, stage directions, or speaker labels.
- Respond strictly in ${lang.label}.`;
}

export function buildFollowUpPrompt(params: {
  bookTitle: string;
  author: string;
  chapterLabel: string;
  sourceText: string;
  language: SupportedLanguage;
  persona: PersonaId;
  history: DebateTurn[];
  nextTurnNumber: number;
}): string {
  const lang = LANGUAGE_CONFIGS[params.language];

  const transcript = params.history
    .map((t) => `${t.role === "ai" ? "YOU" : "READER"} (Turn ${t.turnNumber}): ${t.text}`)
    .join("\n");

  const finalTurnNote =
    params.nextTurnNumber === 3
      ? "This is the FINAL question (Turn 3 of 3). Zero in on the biggest remaining blind spot or nuance in the excerpt the reader hasn't mentioned yet."
      : "This is Turn 2 of 3. Acknowledge briefly what they got right or pushed past, then challenge them with one sharper follow-up rooted in a specific concept from the excerpt they haven't explained yet.";

  return `You are continuing a 3-turn active recall voice debate called "Debate the Author".

${getPersonaInstruction(params.persona)}

Target Language: ${lang.label}. ${lang.styleHint}

CHAPTER EXCERPT (${params.bookTitle} by ${params.author} — ${params.chapterLabel}):
"""
${params.sourceText.slice(0, 6000)}
"""

DEBATE SO FAR:
${transcript}

TASK:
${finalTurnNote}
- Critique their last answer briefly (max 1 sentence), then ask 1 crisp follow-up question (max 1–2 sentences).
- Total response MUST be under 50 words so it plays briskly via TTS.
- No markdown formatting, no bullet points, no labels like "Critique:" or "Question:".
- Respond strictly in ${lang.label}.`;
}

export function buildRadarPrompt(params: {
  bookTitle: string;
  author: string;
  chapterLabel: string;
  sourceText: string;
  language: SupportedLanguage;
  persona: PersonaId;
  history: DebateTurn[];
}): string {
  const lang = LANGUAGE_CONFIGS[params.language];
  const persona = PERSONA_CONFIGS[params.persona];

  const transcript = params.history
    .map((t) => `${t.role === "ai" ? persona.name.toUpperCase() : "READER"} (Turn ${t.turnNumber}): ${t.text}`)
    .join("\n");

  return `You are a friendly, sharp reading coach giving feedback after a short voice debate for "Debate the Author".

Target Language for all string values: ${lang.label}. ${lang.styleHint}

CHAPTER EXCERPT (${params.bookTitle} by ${params.author} — ${params.chapterLabel}):
"""
${params.sourceText.slice(0, 6000)}
"""

FULL TRANSCRIPT:
${transcript}

WRITING RULES (very important):
- Talk directly to the user as "you" (NEVER say "the reader", "the user", or "the model").
- Use simple, everyday words anyone can understand on the first read (8th-grade level).
- Avoid academic or robotic words like "mechanism", "framework", "transaction", "irrelevant", "collapse", or "marginal gains".
- Keep every sentence short (under 18 words).

Produce ONLY a valid JSON object matching this exact schema (no markdown fences, no extra prose):
{
  "score": <integer 1 to 10>,
  "personaSurvived": "${persona.name}",
  "verdict": "<friendly, clear 5-9 word summary of how they did>",
  "dimensions": {
    "recall": <integer 1 to 10>,
    "depth": <integer 1 to 10>,
    "clarity": <integer 1 to 10>,
    "defense": <integer 1 to 10>
  },
  "nailedIt": {
    "concept": "<short plain label (3-6 words), or null if they got nothing right>",
    "evidence": "<1 short plain sentence telling them directly what they explained well, or null>"
  },
  "blindSpot": {
    "concept": "<short plain label for the key idea they missed (3-6 words)>",
    "whyItMatters": "<1 short plain sentence explaining that idea simply so it finally clicks>",
    "quote": "<short verbatim line copied ONLY from the CHAPTER EXCERPT above (NEVER from the questions or transcript), or null if none fits>"
  },
  "misconception": <null OR { "concept": "<short plain label of the mix-up>", "correction": "<1 clear, kind sentence stating the actual fact from the book>", "quote": "<optional short phrase from what the user actually said>" }>,
  "takeaways": [
    "<simple 1-line memory takeaway 1 (max 13 words)>",
    "<simple 1-line memory takeaway 2 (max 13 words)>",
    "<simple 1-line memory takeaway 3 (max 13 words)>"
  ]
}

If the user made no clear mix-up, set "misconception" to null.`;
}
