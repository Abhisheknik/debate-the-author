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

  return `You are evaluating a completed active recall voice debate for "Debate the Author".

Target Language for all string values: ${lang.label}. ${lang.styleHint}

CHAPTER EXCERPT (${params.bookTitle} by ${params.author} — ${params.chapterLabel}):
"""
${params.sourceText.slice(0, 6000)}
"""

FULL TRANSCRIPT:
${transcript}

Produce ONLY a valid JSON object matching this exact schema (no markdown fences, no extra prose):
{
  "score": <integer 1 to 10>,
  "personaSurvived": "${persona.name}",
  "verdict": "<punchy 5-10 word editorial headline summarizing their recall>",
  "dimensions": {
    "recall": <integer 1 to 10>,
    "depth": <integer 1 to 10>,
    "clarity": <integer 1 to 10>,
    "defense": <integer 1 to 10>
  },
  "nailedIt": {
    "concept": "<exact concept from the excerpt the reader explained clearly (3-7 words)>",
    "evidence": "<1 crisp sentence explaining what they got right>"
  },
  "blindSpot": {
    "concept": "<exact key idea from the excerpt the reader missed or glossed over (3-7 words)>",
    "whyItMatters": "<1 crisp sentence capturing that missed idea from the page>",
    "quote": "<short verbatim 8-20 word quote copied directly from the CHAPTER EXCERPT above proving this blind spot>"
  },
  "misconception": <null OR { "concept": "<short label>", "correction": "<1 crisp sentence correcting an oversimplification or twist>", "quote": "<optional short verbatim quote from the CHAPTER EXCERPT>" }>,
  "takeaways": [
    "<concise memory anchor 1 (max 14 words)>",
    "<concise memory anchor 2 (max 14 words)>",
    "<concise memory anchor 3 (max 14 words)>"
  ]
}

Be fair, specific to the chapter excerpt, and honest. Copy "quote" verbatim from the excerpt. If the reader made no clear misconception, set "misconception" to null.`;
}
