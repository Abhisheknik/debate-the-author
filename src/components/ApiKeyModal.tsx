"use client";

import { useState } from "react";
import { Check, ExternalLink, KeyRound, ShieldCheck, Trash2, X } from "lucide-react";
import { MAX_FREE_DEBATES } from "@/lib/byok";

interface ApiKeyModalProps {
  open: boolean;
  initialKey: string;
  freeRemaining: number;
  limitReached?: boolean;
  onClose: () => void;
  onSave: (key: string) => void;
}

export function ApiKeyModal({
  open,
  initialKey,
  freeRemaining,
  limitReached = false,
  onClose,
  onSave,
}: ApiKeyModalProps) {
  const [draft, setDraft] = useState(initialKey);
  const [savedNotice, setSavedNotice] = useState(false);

  if (!open) return null;

  const hasSavedKey = Boolean(initialKey.trim());

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = draft.trim();
    onSave(cleaned);
    setSavedNotice(true);
    setTimeout(() => {
      setSavedNotice(false);
      onClose();
    }, 550);
  };

  const handleClear = () => {
    setDraft("");
    onSave("");
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-[#18181B]/40 p-0 backdrop-blur-[2px] sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="byok-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-t-3xl border border-[#E5E7EB] bg-[#FAF9F6] p-5 shadow-xl sm:rounded-2xl sm:p-6"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#18181B] text-[#FAF9F6]">
              <KeyRound className="h-4 w-4" />
            </div>
            <div>
              <h2 id="byok-title" className="font-serif text-lg font-medium text-[#18181B]">
                Bring Your Sarvam API Key
              </h2>
              <p className="text-[11px] text-[#52525B]">
                {hasSavedKey
                  ? "Using your personal key (unlimited debates)"
                  : `${freeRemaining} of ${MAX_FREE_DEBATES} free demo debates remaining`}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close API key dialog"
            className="flex h-8 w-8 items-center justify-center rounded-full border border-[#E5E7EB] bg-white text-[#52525B] hover:text-[#18181B]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {limitReached && !hasSavedKey && (
          <div className="mt-4 rounded-xl border border-amber-300 bg-amber-50 px-3.5 py-2.5 text-xs leading-relaxed text-amber-950">
            You&apos;ve used all <strong>{MAX_FREE_DEBATES} free demo debates</strong>. Paste your own free Sarvam AI API key below to keep debating with no limits!
          </div>
        )}

        <form onSubmit={handleSave} className="mt-4 flex flex-col gap-3">
          <label className="flex flex-col gap-1.5">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-[#52525B]">
              One key covers all 4 Sarvam APIs
            </span>
            <input
              type="password"
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              placeholder="sk_..."
              autoComplete="off"
              className="min-h-[46px] w-full rounded-xl border border-[#D4D4D8] bg-white px-3.5 text-sm text-[#18181B] placeholder:text-[#A1A1AA] focus:border-[#18181B] focus:outline-none"
            />
          </label>

          <div className="flex items-start gap-2 rounded-xl border border-[#E5E7EB] bg-white/80 px-3 py-2.5 text-[11px] leading-snug text-[#52525B]">
            <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-700" />
            <span>
              Stored only in your browser&apos;s local storage and sent securely per request. Never saved on our server.
            </span>
          </div>

          <a
            href="https://dashboard.sarvam.ai"
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 self-start text-xs font-medium text-[#18181B] underline decoration-[#D4D4D8] underline-offset-4 hover:decoration-[#18181B]"
          >
            <span>Get a free API key from Sarvam Dashboard</span>
            <ExternalLink className="h-3 w-3" />
          </a>

          <div className="mt-2 flex items-center gap-2">
            {hasSavedKey && (
              <button
                type="button"
                onClick={handleClear}
                className="flex min-h-[48px] items-center justify-center gap-1.5 rounded-xl border border-[#E5E7EB] bg-white px-3.5 text-xs font-medium text-red-700 hover:bg-red-50"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>Clear</span>
              </button>
            )}
            <button
              type="submit"
              disabled={!draft.trim()}
              className="flex min-h-[48px] flex-1 items-center justify-center gap-2 rounded-xl bg-[#18181B] px-5 text-sm font-medium text-[#FAF9F6] transition-colors hover:bg-[#27272A] disabled:opacity-50"
            >
              {savedNotice ? (
                <>
                  <Check className="h-4 w-4" />
                  <span>Saved!</span>
                </>
              ) : (
                <span>Save &amp; Unlock Unlimited</span>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
