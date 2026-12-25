import { readFileSync } from "node:fs";
import { SarvamAIClient } from "sarvamai";

// Load Sarvam keys from .env without extra dependencies
try {
  const envFile = readFileSync(new URL("./.env", import.meta.url), "utf8");
  for (const line of envFile.split(/\r?\n/)) {
    const match = line.match(/^\s*(SARVAM_[A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (match && !process.env[match[1]]) {
      process.env[match[1]] = match[2].replace(/^['"]|['"]$/g, "").trim();
    }
  }
} catch {
  // Fall back to existing environment variables
}

const apiSubscriptionKey =
  process.env.SARVAM_LLM_API_KEY || process.env.SARVAM_API_KEY;
if (!apiSubscriptionKey) {
  console.error("SARVAM_LLM_API_KEY is missing. Add it to .env first.");
  process.exit(1);
}

const client = new SarvamAIClient({ apiSubscriptionKey });

const response = await client.chat.completions({
  model: "sarvam-105b-conversations",
  messages: [{ role: "user", content: "Say hello in one crisp sentence." }],
});

console.log(response.choices?.[0]?.message?.content ?? "");
