"use client";

export const BYOK_STORAGE_KEY = "dta_user_sarvam_key";
export const CREDITS_STORAGE_KEY = "dta_free_debates_used";
export const CREDITS_COOKIE_NAME = "dta_free_used";
export const MAX_FREE_DEBATES = 3;

function readCookieCount(): number {
  if (typeof document === "undefined") return 0;
  try {
    const match = document.cookie.match(
      new RegExp(`(?:^|;\\s*)${CREDITS_COOKIE_NAME}=(\\d+)`)
    );
    if (!match) return 0;
    const num = Number.parseInt(match[1], 10);
    return Number.isFinite(num) && num >= 0 ? num : 0;
  } catch {
    return 0;
  }
}

function writeCookieCount(value: number): void {
  if (typeof document === "undefined") return;
  try {
    document.cookie = `${CREDITS_COOKIE_NAME}=${value}; Path=/; Max-Age=31536000; SameSite=Lax`;
  } catch {
    // Ignore cookie errors
  }
}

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
  let localCount = 0;
  try {
    const raw = localStorage.getItem(CREDITS_STORAGE_KEY);
    const num = Number.parseInt(raw ?? "0", 10);
    if (Number.isFinite(num) && num >= 0) localCount = num;
  } catch {
    // Ignore storage errors
  }
  const cookieCount = readCookieCount();
  const highest = Math.max(localCount, cookieCount);
  // Keep both stores synchronized so reloads never reset to 3/3
  if (highest > localCount) {
    try {
      localStorage.setItem(CREDITS_STORAGE_KEY, String(highest));
    } catch {
      // Ignore
    }
  }
  if (highest > cookieCount) {
    writeCookieCount(highest);
  }
  return highest;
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
  writeCookieCount(next);
  return next;
}

export function setFreeDebatesUsed(count: number): void {
  if (typeof window === "undefined") return;
  const safe = Math.max(0, Math.floor(count));
  try {
    localStorage.setItem(CREDITS_STORAGE_KEY, String(safe));
  } catch {
    // Ignore storage errors
  }
  writeCookieCount(safe);
}

export function buildSarvamHeaders(extra?: Record<string, string>): Record<string, string> {
  const headers: Record<string, string> = { ...(extra ?? {}) };
  const userKey = getUserApiKey();
  if (userKey) {
    headers["x-sarvam-api-key"] = userKey;
  }
  return headers;
}
