"use client";

import { useState } from "react";
import {
  AlertTriangle,
  BookmarkCheck,
  Check,
  CheckCircle2,
  Copy,
  Share2,
  XCircle,
} from "lucide-react";
import type { RadarCardData, SupportedLanguage } from "@/lib/types";

interface RadarCardProps {
  bookTitle: string;
  author: string;
  chapterLabel: string;
  language: SupportedLanguage;
  radar: RadarCardData;
}

export function RadarCard({
  bookTitle,
  author,
  chapterLabel,
  language,
  radar,
}: RadarCardProps) {
  const [copied, setCopied] = useState(false);

  const buildShareText = () => {
    const lines = [
      `Debate the Author — Blind-Spot Radar`,
      `${bookTitle} (${author}) · ${chapterLabel}`,
      `Score: ${radar.score} / 10 | Survived: ${radar.personaSurvived} | Language: ${language}`,
      ``,
      `Verdict: ${radar.verdict}`,
      ``,
      `Nailed It: ${radar.nailedIt.concept}`,
      `${radar.nailedIt.evidence}`,
      ``,
      `Blind Spot: ${radar.blindSpot.concept}`,
      `${radar.blindSpot.whyItMatters}`,
    ];
    if (radar.misconception) {
      lines.push(
        ``,
        `Misconception: ${radar.misconception.concept}`,
        `${radar.misconception.correction}`
      );
    }
    lines.push(
      ``,
      `3-Point Takeaway Memory Card:`,
      `1. ${radar.takeaways[0]}`,
      `2. ${radar.takeaways[1]}`,
      `3. ${radar.takeaways[2]}`
    );
    return lines.join("\n");
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(buildShareText());
      setCopied(true);
      setTimeout(() => setCopied(false), 2200);
    } catch {
      setCopied(false);
    }
  };

  const handleShare = async () => {
    const text = buildShareText();
    if (typeof navigator !== "undefined" && navigator.share) {
      try {
        await navigator.share({
          title: `${bookTitle} — Blind-Spot Radar (${radar.score}/10)`,
          text,
        });
        return;
      } catch {
        // User dismissed share sheet — fall back to copy
      }
    }
    await handleCopy();
  };

  return (
    <div className="flex flex-col gap-4">
      <article className="overflow-hidden rounded-2xl border border-[#E5E7EB] bg-white shadow-sm">
        {/* Receipt header */}
        <div className="border-b border-dashed border-[#E5E7EB] bg-[#FCFBF9] px-5 pt-5 pb-4">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-[#52525B]">
                Blind-Spot Radar · {language}
              </p>
              <h2 className="mt-1 font-serif text-xl font-medium leading-tight text-[#18181B]">
                {bookTitle}
              </h2>
              <p className="mt-0.5 text-xs text-[#52525B]">
                {author} · {chapterLabel}
              </p>
            </div>

            <div className="shrink-0 rounded-xl border border-[#E5E7EB] bg-white px-3 py-2 text-center">
              <p className="font-serif text-2xl font-semibold leading-none text-[#18181B] tabular-nums">
                {radar.score}
                <span className="text-sm font-normal text-[#71717A]">/10</span>
              </p>
              <p className="mt-1 text-[9px] font-medium uppercase tracking-wider text-[#52525B]">
                Recall
              </p>
            </div>
          </div>

          <div className="mt-3 flex items-center justify-between border-t border-[#E5E7EB]/80 pt-2.5 text-[11px] text-[#52525B]">
            <span>Persona survived</span>
            <span className="font-medium text-[#18181B]">{radar.personaSurvived}</span>
          </div>
        </div>

        {/* Verdict */}
        <div className="px-5 pt-4 pb-3">
          <p className="font-serif text-lg italic leading-snug text-[#18181B]">
            &ldquo;{radar.verdict}&rdquo;
          </p>
        </div>

        {/* Diagnostic breakdown */}
        <div className="flex flex-col gap-2.5 px-5 pb-4">
          {/* Nailed It */}
          <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-3.5">
            <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-emerald-800">
              <CheckCircle2 className="h-3.5 w-3.5" />
              <span>Nailed It</span>
            </div>
            <p className="mt-1 text-sm font-semibold text-emerald-950">
              {radar.nailedIt.concept}
            </p>
            <p className="mt-1 text-xs leading-relaxed text-emerald-900/85">
              {radar.nailedIt.evidence}
            </p>
          </div>

          {/* Blind Spot */}
          <div className="rounded-xl border border-amber-200 bg-amber-50/80 p-3.5">
            <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-amber-800">
              <AlertTriangle className="h-3.5 w-3.5" />
              <span>Blind Spot</span>
            </div>
            <p className="mt-1 text-sm font-semibold text-amber-950">
              {radar.blindSpot.concept}
            </p>
            <p className="mt-1 text-xs leading-relaxed text-amber-900/85">
              {radar.blindSpot.whyItMatters}
            </p>
          </div>

          {/* Misconception (optional) */}
          {radar.misconception && (
            <div className="rounded-xl border border-red-200 bg-red-50/75 p-3.5">
              <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-red-800">
                <XCircle className="h-3.5 w-3.5" />
                <span>Misconception</span>
              </div>
              <p className="mt-1 text-sm font-semibold text-red-950">
                {radar.misconception.concept}
              </p>
              <p className="mt-1 text-xs leading-relaxed text-red-900/85">
                {radar.misconception.correction}
              </p>
            </div>
          )}
        </div>

        {/* 3-Point Takeaway Memory Card */}
        <div className="border-t border-dashed border-[#E5E7EB] bg-[#FAF9F6] px-5 py-4">
          <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.12em] text-[#52525B]">
            <BookmarkCheck className="h-3.5 w-3.5" />
            <span>3-Point Takeaway Memory Card</span>
          </div>
          <ol className="mt-3 flex flex-col gap-2.5">
            {radar.takeaways.map((point, idx) => (
              <li key={idx} className="flex items-start gap-2.5 text-sm leading-snug text-[#18181B]">
                <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border border-[#D4D4D8] bg-white text-[10px] font-semibold text-[#52525B]">
                  {idx + 1}
                </span>
                <span>{point}</span>
              </li>
            ))}
          </ol>
        </div>

        {/* Receipt footer */}
        <div className="flex items-center justify-between border-t border-[#E5E7EB] bg-white px-5 py-2.5 text-[10px] text-[#71717A]">
          <span>Debate the Author</span>
          <span>Powered by Sarvam AI</span>
        </div>
      </article>

      {/* Actions */}
      <div className="grid grid-cols-2 gap-2.5">
        <button
          type="button"
          onClick={handleCopy}
          className="flex min-h-[50px] items-center justify-center gap-2 rounded-xl border border-[#E5E7EB] bg-white px-4 text-sm font-medium text-[#18181B] transition-colors hover:bg-[#F4F4F5] active:scale-[0.98]"
        >
          {copied ? <Check className="h-4 w-4 text-emerald-700" /> : <Copy className="h-4 w-4" />}
          <span>{copied ? "Copied!" : "Copy Card"}</span>
        </button>

        <button
          type="button"
          onClick={handleShare}
          className="flex min-h-[50px] items-center justify-center gap-2 rounded-xl bg-[#18181B] px-4 text-sm font-medium text-[#FAF9F6] transition-colors hover:bg-[#27272A] active:scale-[0.98]"
        >
          <Share2 className="h-4 w-4" />
          <span>Save / Share</span>
        </button>
      </div>
    </div>
  );
}
