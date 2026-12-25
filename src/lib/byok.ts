"use client";

export const BYOK_STORAGE_KEY = "dta_user_sarvam_key";
export const CREDITS_STORAGE_KEY = "dta_free_debates_used";
export const MAX_FREE_DEBATES = 3;

export function getUserApiKey(): string {
  if (typeof window === "undefined") return "";
  try {
    return (localStorage.getItem(BYOK_STORAGE_KEY) ?? "").trim();
  } catch {
    return "";
  }
}

export function setUserApiKey(key: string): void {
  if (typeof window === "undefined") return;
  try {
    const cleaned = key.trim();
    if (cleaned) {
      localStorage.setItem(BYOK_STORAGE_KEY, cleaned);
    } else {
      localStorage.removeItem(BYOK_STORAGE_KEY);
    }
  } catch {
    // Ignore storage errors
  }
}

export function getFreeDebatesUsed(): number {
  if (typeof window === "undefined") return 0;
  try {
    const raw = localStorage.getItem(CREDITS_STORAGE_KEY);
    const num = Number.parseInt(raw ?? "0", 10);
    return Number.isFinite(num) && num >= 0 ? num : 0;
  } catch {
    return 0;
  }
}

export function getFreeDebatesRemaining(): number {
  return Math.max(0, MAX_FREE_DEBATES - getFreeDebatesUsed());
}

export function incrementFreeDebatesUsed(): number {
  if (typeof window === "undefined") return 0;
  const next = getFreeDebatesUsed() + 1;
  try {
    localStorage.setItem(CREDITS_STORAGE_KEY, String(next));
  } catch {
    // Ignore storage errors
  }
  return next;
}

export function buildSarvamHeaders(extra?: Record<string, string>): Record<string, string> {
  const headers: Record<string, string> = { ...(extra ?? {}) };
  const userKey = getUserApiKey();
  if (userKey) {
    headers["x-sarvam-api-key"] = userKey;
  }
  return headers;
}
