"use client";

import { useRef, useState } from "react";
import {
  AlertTriangle,
  BookmarkCheck,
  Check,
  CheckCircle2,
  Copy,
  Download,
  Languages,
  Loader2,
  Pause,
  Play,
  Share2,
  ShieldCheck,
  Swords,
  Volume2,
  XCircle,
} from "lucide-react";
import { buildSarvamHeaders } from "@/lib/byok";
import { getUiStrings } from "@/lib/i18n";
import type { PersonaId, RadarCardData, SupportedLanguage } from "@/lib/types";

interface RadarCardProps {
  bookTitle: string;
  author: string;
  chapterLabel: string;
  language: SupportedLanguage;
  persona?: PersonaId;
  radar: RadarCardData;
  onRematch?: () => void;
  isRematching?: boolean;
}

function wrapCanvasText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const words = text.split(/\s+/);
  const lines: string[] = [];
  let line = "";
  for (const w of words) {
    const test = line ? `${line} ${w}` : w;
    if (ctx.measureText(test).width > maxWidth && line) {
      lines.push(line);
      line = w;
    } else {
      line = test;
    }
  }
  if (line) lines.push(line);
  return lines;
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export function RadarCard({
  bookTitle,
  author,
  chapterLabel,
  language,
  persona = "author",
  radar,
  onRematch,
  isRematching = false,
}: RadarCardProps) {
  const [copied, setCopied] = useState(false);
  const [savingPng, setSavingPng] = useState(false);
  const [debriefLoading, setDebriefLoading] = useState(false);
  const [debriefPlaying, setDebriefPlaying] = useState(false);
  const [debriefAudioSrc, setDebriefAudioSrc] = useState<string | null>(null);
  const debriefAudioRef = useRef<HTMLAudioElement | null>(null);
  const [translatedQuote, setTranslatedQuote] = useState<string | null>(null);
  const [translatingQuote, setTranslatingQuote] = useState(false);
  const ui = getUiStrings(language);

  const handleTranslateQuote = async () => {
    if (!radar.blindSpot.quote || translatedQuote) return;
    setTranslatingQuote(true);
    try {
      const targetLang = language === "English" ? "Hindi" : language;
      const res = await fetch("/api/translate", {
        method: "POST",
        headers: buildSarvamHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify({
          text: radar.blindSpot.quote,
          targetLanguage: targetLang,
        }),
      });
      if (!res.ok) return;
      const data = (await res.json()) as { translatedText?: string };
      if (data.translatedText) {
        setTranslatedQuote(data.translatedText);
      }
    } finally {
      setTranslatingQuote(false);
    }
  };

  const handleDebriefPlay = async () => {
    if (debriefPlaying && debriefAudioRef.current) {
      debriefAudioRef.current.pause();
      setDebriefPlaying(false);
      return;
    }

    if (debriefAudioSrc && debriefAudioRef.current) {
      await debriefAudioRef.current.play().catch(() => {});
      setDebriefPlaying(true);
      return;
    }

    setDebriefLoading(true);
    try {
      const script = [
        `You scored ${radar.score} out of 10 on ${bookTitle}.`,
        `You nailed ${radar.nailedIt.concept}.`,
        `Your blind spot was ${radar.blindSpot.concept}. ${radar.blindSpot.whyItMatters}`,
        radar.blindSpot.quote ? `Remember this line: ${radar.blindSpot.quote}` : "",
        `Key takeaway: ${radar.takeaways[0]}`,
      ]
        .filter(Boolean)
        .join(" ");

      const res = await fetch("/api/tts", {
        method: "POST",
        headers: buildSarvamHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify({ text: script, language, persona }),
      });
      if (!res.ok) return;
      const data = (await res.json()) as { audioBase64?: string; audioMimeType?: string };
      if (!data.audioBase64) return;
      const src = `data:${data.audioMimeType || "audio/wav"};base64,${data.audioBase64}`;
      setDebriefAudioSrc(src);
      setTimeout(() => {
        if (debriefAudioRef.current) {
          void debriefAudioRef.current
            .play()
            .then(() => setDebriefPlaying(true))
            .catch(() => {});
        }
      }, 60);
    } finally {
      setDebriefLoading(false);
    }
  };

  const dims = radar.dimensions ?? {
    recall: radar.score,
    depth: Math.max(1, radar.score - 1),
    clarity: radar.score,
    defense: radar.score,
  };

  const dimensionRows: Array<{ label: string; value: number }> = [
    { label: "Recall", value: dims.recall },
    { label: "Depth", value: dims.depth },
    { label: "Clarity", value: dims.clarity },
    { label: "Defense", value: dims.defense },
  ];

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
    if (radar.blindSpot.quote) {
      lines.push(`Page quote: "${radar.blindSpot.quote}"`);
    }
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

  const generatePngBlob = async (): Promise<Blob | null> => {
    const W = 720;
    const PAD = 48;
    const INNER = W - PAD * 2;
    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;

    // Pre-calculate height
    canvas.width = W;
    canvas.height = 1180;

    // Background warm paper
    ctx.fillStyle = "#FAF9F6";
    ctx.fillRect(0, 0, W, canvas.height);

    // Card frame
    ctx.fillStyle = "#FFFFFF";
    drawRoundedRect(ctx, 28, 28, W - 56, 1124, 24);
    ctx.fill();
    ctx.strokeStyle = "#E5E7EB";
    ctx.lineWidth = 2;
    ctx.stroke();

    let y = 84;
    ctx.fillStyle = "#52525B";
    ctx.font = "600 16px Inter, system-ui, sans-serif";
    ctx.fillText(`BLIND-SPOT RADAR · ${language.toUpperCase()}`, PAD + 8, y);

    y += 42;
    ctx.fillStyle = "#18181B";
    ctx.font = "600 34px Georgia, serif";
    const titleLines = wrapCanvasText(ctx, bookTitle, INNER - 140);
    for (const l of titleLines.slice(0, 2)) {
      ctx.fillText(l, PAD + 8, y);
      y += 40;
    }

    // Score box
    ctx.fillStyle = "#FAF9F6";
    drawRoundedRect(ctx, W - PAD - 120, 74, 112, 92, 16);
    ctx.fill();
    ctx.strokeStyle = "#E5E7EB";
    ctx.stroke();
    ctx.fillStyle = "#18181B";
    ctx.font = "700 40px Georgia, serif";
    ctx.textAlign = "center";
    ctx.fillText(`${radar.score}/10`, W - PAD - 64, 126);
    ctx.font = "600 12px Inter, system-ui, sans-serif";
    ctx.fillStyle = "#52525B";
    ctx.fillText("RECALL", W - PAD - 64, 149);
    ctx.textAlign = "left";

    ctx.fillStyle = "#52525B";
    ctx.font = "400 18px Inter, system-ui, sans-serif";
    ctx.fillText(`${author} · Survived ${radar.personaSurvived}`, PAD + 8, Math.max(y + 4, 184));
    y = Math.max(y + 34, 214);

    // Dashed divider
    ctx.setLineDash([6, 6]);
    ctx.strokeStyle = "#D4D4D8";
    ctx.beginPath();
    ctx.moveTo(PAD, y);
    ctx.lineTo(W - PAD, y);
    ctx.stroke();
    ctx.setLineDash([]);
    y += 38;

    // Verdict
    ctx.fillStyle = "#18181B";
    ctx.font = "italic 26px Georgia, serif";
    for (const l of wrapCanvasText(ctx, `“${radar.verdict}”`, INNER - 16).slice(0, 2)) {
      ctx.fillText(l, PAD + 8, y);
      y += 34;
    }
    y += 18;

    // Mastery bars (2x2)
    dimensionRows.forEach((row, i) => {
      const col = i % 2;
      const rIdx = Math.floor(i / 2);
      const bx = PAD + 8 + col * ((INNER - 36) / 2 + 20);
      const by = y + rIdx * 52;
      const bw = (INNER - 36) / 2;

      ctx.fillStyle = "#52525B";
      ctx.font = "600 14px Inter, system-ui, sans-serif";
      ctx.fillText(row.label.toUpperCase(), bx, by);
      ctx.fillStyle = "#18181B";
      ctx.textAlign = "right";
      ctx.fillText(`${row.value}/10`, bx + bw, by);
      ctx.textAlign = "left";

      ctx.fillStyle = "#E5E7EB";
      drawRoundedRect(ctx, bx, by + 10, bw, 10, 5);
      ctx.fill();
      ctx.fillStyle = "#18181B";
      drawRoundedRect(ctx, bx, by + 10, Math.max(10, (bw * row.value) / 10), 10, 5);
      ctx.fill();
    });
    y += 122;

    const drawBox = (
      label: string,
      concept: string,
      body: string,
      quote: string | undefined,
      bg: string,
      border: string,
      accent: string
    ) => {
      ctx.font = "400 17px Inter, system-ui, sans-serif";
      const bodyLines = wrapCanvasText(ctx, body, INNER - 48).slice(0, 3);
      const quoteLines = quote
        ? wrapCanvasText(ctx, `“${quote}”`, INNER - 56).slice(0, 2)
        : [];
      const h = 76 + bodyLines.length * 24 + (quoteLines.length ? quoteLines.length * 22 + 16 : 0);

      ctx.fillStyle = bg;
      drawRoundedRect(ctx, PAD, y, INNER, h, 16);
      ctx.fill();
      ctx.strokeStyle = border;
      ctx.lineWidth = 1.5;
      ctx.stroke();

      let ty = y + 28;
      ctx.fillStyle = accent;
      ctx.font = "700 13px Inter, system-ui, sans-serif";
      ctx.fillText(label, PAD + 22, ty);
      ty += 28;
      ctx.fillStyle = "#18181B";
      ctx.font = "700 20px Inter, system-ui, sans-serif";
      ctx.fillText(wrapCanvasText(ctx, concept, INNER - 48)[0] || concept, PAD + 22, ty);
      ty += 26;
      ctx.fillStyle = "#3F3F46";
      ctx.font = "400 17px Inter, system-ui, sans-serif";
      for (const l of bodyLines) {
        ctx.fillText(l, PAD + 22, ty);
        ty += 24;
      }
      if (quoteLines.length) {
        ty += 6;
        ctx.fillStyle = accent;
        ctx.font = "italic 15px Georgia, serif";
        for (const ql of quoteLines) {
          ctx.fillText(ql, PAD + 26, ty);
          ty += 22;
        }
      }
      y += h + 18;
    };

    drawBox(
      "NAILED IT",
      radar.nailedIt.concept,
      radar.nailedIt.evidence,
      undefined,
      "#ECFDF5",
      "#A7F3D0",
      "#065F46"
    );
    drawBox(
      "BLIND SPOT",
      radar.blindSpot.concept,
      radar.blindSpot.whyItMatters,
      radar.blindSpot.quote,
      "#FFFBEB",
      "#FDE68A",
      "#92400E"
    );

    // 3 Takeaways
    y += 14;
    ctx.fillStyle = "#52525B";
    ctx.font = "700 14px Inter, system-ui, sans-serif";
    ctx.fillText("3-POINT TAKEAWAY MEMORY CARD", PAD + 8, y);
    y += 30;
    ctx.font = "500 18px Inter, system-ui, sans-serif";
    radar.takeaways.forEach((pt, i) => {
      ctx.fillStyle = "#18181B";
      const lines = wrapCanvasText(ctx, `${i + 1}. ${pt}`, INNER - 16).slice(0, 2);
      for (const l of lines) {
        ctx.fillText(l, PAD + 8, y);
        y += 26;
      }
      y += 6;
    });

    // Footer
    ctx.fillStyle = "#71717A";
    ctx.font = "500 15px Inter, system-ui, sans-serif";
    ctx.fillText("Debate the Author", PAD + 8, 1118);
    ctx.textAlign = "right";
    ctx.fillText("Powered by Sarvam AI", W - PAD - 8, 1118);

    return new Promise((resolve) => canvas.toBlob((b) => resolve(b), "image/png"));
  };

  const handleSavePng = async () => {
    setSavingPng(true);
    try {
      const blob = await generatePngBlob();
      if (!blob) return;
      const file = new File(
        [blob],
        `debate-radar-${bookTitle.toLowerCase().replace(/[^a-z0-9]+/g, "-")}.png`,
        { type: "image/png" }
      );
      if (typeof navigator !== "undefined" && navigator.canShare?.({ files: [file] })) {
        await navigator.share({
          files: [file],
          title: `${bookTitle} — Blind-Spot Radar (${radar.score}/10)`,
        });
        return;
      }
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = file.name;
      a.click();
      URL.revokeObjectURL(url);
    } catch {
      // Dismissed share sheet
    } finally {
      setSavingPng(false);
    }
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

  const handlePostToX = () => {
    const post = [
      `Just debated "${bookTitle}" out loud in ${language} and scored ${radar.score}/10 on Debate the Author.`,
      ``,
      `My blind spot: ${radar.blindSpot.concept}`,
      ``,
      `Try it: https://debate-the-author.vercel.app/`,
      `@SarvamForDevs #SarvamYearEndHackathon`,
    ].join("\n");
    const url = `https://x.com/intent/tweet?text=${encodeURIComponent(post)}`;
    window.open(url, "_blank", "noopener,noreferrer");
  };

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-12 lg:items-start lg:gap-6">
      {/* LEFT COLUMN: Score Summary + Audio Debrief + Actions */}
      <div className="flex flex-col gap-3.5 lg:col-span-5">
        <article className="overflow-hidden rounded-2xl border border-[#DDD5C6] bg-[#FFFDF8] shadow-sm">
          {/* Receipt header */}
          <div className="border-b border-dashed border-[#D6CEC0] bg-[#F3EDE0] px-5 pt-5 pb-4">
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

          {/* Verdict & Audio Debrief */}
          <div className="px-5 pt-4 pb-3">
            <p className="font-serif text-lg italic leading-snug text-[#18181B]">
              &ldquo;{radar.verdict}&rdquo;
            </p>

            {/* 15s Audio Debrief via Sarvam's latest TTS model */}
            <div className="mt-3">
              {debriefAudioSrc && (
                <audio
                  ref={debriefAudioRef}
                  src={debriefAudioSrc}
                  preload="auto"
                  onPlay={() => setDebriefPlaying(true)}
                  onPause={() => setDebriefPlaying(false)}
                  onEnded={() => setDebriefPlaying(false)}
                />
              )}
              <button
                type="button"
                onClick={() => void handleDebriefPlay()}
                disabled={debriefLoading}
                className="flex min-h-[42px] w-full items-center justify-center gap-2 rounded-xl border border-[#E7E3DA] bg-[#FAF9F6] px-3.5 text-xs font-medium text-[#18181B] transition-colors hover:border-[#18181B] hover:bg-white disabled:opacity-60"
              >
                {debriefLoading ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    <span>Generating 15s debrief…</span>
                  </>
                ) : debriefPlaying ? (
                  <>
                    <Pause className="h-3.5 w-3.5" />
                    <span>Pause Blind-Spot Debrief</span>
                  </>
                ) : (
                  <>
                    <Volume2 className="h-3.5 w-3.5 text-amber-700" />
                    <Play className="h-3 w-3 fill-current" />
                    <span>Listen to 15s Blind-Spot Debrief</span>
                  </>
                )}
              </button>
            </div>
          </div>

          {/* Mastery Dimensions */}
          <div className="grid grid-cols-2 gap-x-4 gap-y-2.5 px-5 pb-4">
            {dimensionRows.map((d) => (
              <div key={d.label} className="flex flex-col gap-1">
                <div className="flex items-center justify-between text-[10px] font-semibold uppercase tracking-wider text-[#52525B]">
                  <span>{d.label}</span>
                  <span className="tabular-nums text-[#18181B]">{d.value}/10</span>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#E5E7EB]">
                  <div
                    className="h-full rounded-full bg-[#18181B] transition-all"
                    style={{ width: `${Math.max(8, d.value * 10)}%` }}
                  />
                </div>
              </div>
            ))}
          </div>

          {/* Sarvam Prism Calibrated Probability Strip */}
          {radar.prism && (
            <div className="mx-5 mb-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#E7E3DA] bg-[#FCFBF8] px-3 py-2 text-[10px] text-[#52525B]">
              <span className="inline-flex items-center gap-1 font-semibold uppercase tracking-wider text-[#18181B]">
                <ShieldCheck className="h-3 w-3 text-emerald-700" />
                <span>Sarvam Prism</span>
              </span>
              <div className="flex items-center gap-2.5 tabular-nums">
                <span>
                  Thesis: <strong className="text-[#18181B]">{radar.prism.understoodPct}%</strong>
                </span>
                <span>
                  Error risk: <strong className="text-[#18181B]">{radar.prism.misconceptionPct}%</strong>
                </span>
                <span className="rounded-full border border-[#E7E3DA] bg-white px-2 py-0.5 font-medium capitalize text-[#18181B]">
                  {radar.prism.depthLabel}
                </span>
              </div>
            </div>
          )}

          {/* Receipt footer */}
          <div className="flex items-center justify-between border-t border-[#E6DFD2] bg-[#F8F4EC] px-5 py-2.5 text-[10px] text-[#78716C]">
            <span>Debate the Author</span>
            <span>Powered by Sarvam AI</span>
          </div>
        </article>

        {/* Rematch Blind Spot CTA */}
        {onRematch && (
          <button
            type="button"
            onClick={onRematch}
            disabled={isRematching}
            className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl border border-amber-300 bg-amber-50 px-4 text-sm font-medium text-amber-950 transition-colors hover:bg-amber-100 active:scale-[0.985] disabled:opacity-60"
          >
            <Swords className="h-4 w-4" />
            <span>{isRematching ? "Starting rematch…" : "Rematch Blind Spot (2 turns)"}</span>
          </button>
        )}

        {/* Actions */}
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          <button
            type="button"
            onClick={handleCopy}
            className="flex min-h-[46px] items-center justify-center gap-1.5 rounded-xl border border-[#DDD5C6] bg-[#FFFDF8] px-3 text-xs font-medium text-[#1C1917] transition-colors hover:bg-[#F3EDE0] active:scale-[0.98]"
          >
            {copied ? <Check className="h-3.5 w-3.5 text-emerald-700" /> : <Copy className="h-3.5 w-3.5" />}
            <span>{copied ? "Copied" : "Copy"}</span>
          </button>

          <button
            type="button"
            onClick={handleSavePng}
            disabled={savingPng}
            className="flex min-h-[46px] items-center justify-center gap-1.5 rounded-xl border border-[#DDD5C6] bg-[#FFFDF8] px-3 text-xs font-medium text-[#1C1917] transition-colors hover:bg-[#F3EDE0] active:scale-[0.98] disabled:opacity-60"
          >
            <Download className="h-3.5 w-3.5" />
            <span>{savingPng ? "Saving…" : "PNG"}</span>
          </button>

          <button
            type="button"
            onClick={handlePostToX}
            className="flex min-h-[46px] items-center justify-center gap-1.5 rounded-xl border border-[#DDD5C6] bg-[#FFFDF8] px-3 text-xs font-medium text-[#1C1917] transition-colors hover:border-[#1C1917] hover:bg-[#F3EDE0] active:scale-[0.98]"
          >
            <span className="text-[13px] font-bold leading-none">𝕏</span>
            <span>Post</span>
          </button>

          <button
            type="button"
            onClick={handleShare}
            className="flex min-h-[46px] items-center justify-center gap-1.5 rounded-xl bg-[#18181B] px-3 text-xs font-medium text-[#FAF9F6] transition-colors hover:bg-[#27272A] active:scale-[0.98]"
          >
            <Share2 className="h-3.5 w-3.5" />
            <span>Share</span>
          </button>
        </div>
      </div>

      {/* RIGHT COLUMN: Calm, Easy-to-Scan Diagnostic Feedback + Takeaways */}
      <div className="flex flex-col gap-3 lg:col-span-7">
        {/* What you got right */}
        <div className="rounded-2xl border border-emerald-200/80 border-l-4 border-l-emerald-600 bg-emerald-50/45 p-4 shadow-sm">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-100/80 px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-emerald-800">
              <CheckCircle2 className="h-3 w-3" />
              <span>{ui.gotRight}</span>
            </span>
          </div>
          <p className="mt-2.5 text-[15px] font-semibold leading-snug text-[#1C1917]">
            {radar.nailedIt.concept}
          </p>
          <p className="mt-1 text-[13px] leading-relaxed text-[#44403C]">
            {radar.nailedIt.evidence}
          </p>
        </div>

        {/* What you missed */}
        <div className="rounded-2xl border border-amber-200/85 border-l-4 border-l-amber-600 bg-amber-50/50 p-4 shadow-sm">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-100/90 px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-amber-900">
              <AlertTriangle className="h-3 w-3" />
              <span>{ui.missed}</span>
            </span>
            {radar.blindSpot.quote && !translatedQuote && (
              <button
                type="button"
                onClick={() => void handleTranslateQuote()}
                disabled={translatingQuote}
                className="inline-flex items-center gap-1 rounded-full border border-amber-300/80 bg-[#FFFDF8] px-2.5 py-0.5 text-[10px] font-medium text-amber-950 transition-colors hover:border-amber-600 disabled:opacity-60"
              >
                <Languages className="h-3 w-3" />
                <span>
                  {translatingQuote
                    ? "Translating…"
                    : `Translate to ${language === "English" ? "Hindi" : language}`}
                </span>
              </button>
            )}
          </div>
          <p className="mt-2.5 text-[15px] font-semibold leading-snug text-[#1C1917]">
            {radar.blindSpot.concept}
          </p>
          <p className="mt-1 text-[13px] leading-relaxed text-[#44403C]">
            {radar.blindSpot.whyItMatters}
          </p>
          {radar.blindSpot.quote && (
            <div className="mt-3 flex items-start gap-2 rounded-xl bg-[#F5F0E6]/90 px-3 py-2 text-[12px] italic leading-snug text-[#44403C]">
              <span className="mt-0.5 shrink-0 rounded bg-amber-200/80 px-1.5 py-0.5 text-[9px] font-semibold not-italic uppercase tracking-wider text-amber-950">
                Book
              </span>
              <span>&ldquo;{translatedQuote ?? radar.blindSpot.quote}&rdquo;</span>
            </div>
          )}
        </div>

        {/* One thing to fix (optional) */}
        {radar.misconception && (
          <div className="rounded-2xl border border-red-200/80 border-l-4 border-l-red-500 bg-red-50/40 p-4 shadow-sm">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-red-100/80 px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-red-800">
              <XCircle className="h-3 w-3" />
              <span>{ui.oneFix}</span>
            </span>
            <p className="mt-2.5 text-[15px] font-semibold leading-snug text-[#1C1917]">
              {radar.misconception.concept}
            </p>
            <p className="mt-1 text-[13px] leading-relaxed text-[#44403C]">
              {radar.misconception.correction}
            </p>
            {radar.misconception.quote && (
              <div className="mt-3 flex items-start gap-2 rounded-xl bg-[#F5F0E6]/90 px-3 py-2 text-[12px] italic leading-snug text-[#44403C]">
                <span className="mt-0.5 shrink-0 rounded bg-red-200/80 px-1.5 py-0.5 text-[9px] font-semibold not-italic uppercase tracking-wider text-red-950">
                  You
                </span>
                <span>&ldquo;{radar.misconception.quote}&rdquo;</span>
              </div>
            )}
          </div>
        )}

        {/* 3-Point Takeaway Memory Card */}
        <div className="rounded-2xl border border-[#DDD5C6] bg-[#F3EDE0]/85 px-4 py-4 shadow-sm">
          <div className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.12em] text-[#57534E]">
            <BookmarkCheck className="h-3.5 w-3.5" />
            <span>{ui.takeawaysTitle}</span>
          </div>
          <ol className="mt-3 flex flex-col gap-2">
            {radar.takeaways.map((point, idx) => (
              <li key={idx} className="flex items-start gap-2.5 text-[13px] leading-snug text-[#1C1917]">
                <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border border-[#C8BFA9] bg-[#FFFDF8] text-[10px] font-semibold text-[#57534E]">
                  {idx + 1}
                </span>
                <span>{point}</span>
              </li>
            ))}
          </ol>
        </div>
      </div>
    </div>
  );
}
