"use client";

import { useEffect, useRef, useState } from "react";
import { Loader2, Pause, Play, Volume2 } from "lucide-react";
import { LANGUAGE_CONFIGS, type SupportedLanguage } from "@/lib/types";

interface AudioPlayerProps {
  text: string;
  audioBase64?: string;
  audioMimeType?: string;
  language: SupportedLanguage;
  autoPlay?: boolean;
  isAudioLoading?: boolean;
}

const WAVE_HEIGHTS = [35, 65, 95, 50, 80, 100, 55, 75, 40, 85, 60, 45, 70, 50];

export function AudioPlayer({
  text,
  audioBase64,
  audioMimeType = "audio/wav",
  language,
  autoPlay = false,
  isAudioLoading = false,
}: AudioPlayerProps) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [progress, setProgress] = useState(0);
  const [duration, setDuration] = useState(0);

  const audioSrc = audioBase64 ? `data:${audioMimeType};base64,${audioBase64}` : null;
  const usingSpeechFallback = !audioSrc;

  useEffect(() => {
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }

    if (audioSrc && autoPlay && audioRef.current) {
      const playPromise = audioRef.current.play();
      if (playPromise) {
        playPromise.catch(() => {
          // Autoplay blocked by mobile browser policy — user can tap Play
          setIsPlaying(false);
        });
      }
    }

    return () => {
      if (typeof window !== "undefined" && "speechSynthesis" in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, [audioSrc, text, autoPlay]);

  const togglePlay = () => {
    // Never fall back to robotic browser voice while real Bulbul audio is still loading
    if (isAudioLoading) return;

    if (audioSrc && audioRef.current) {
      if (typeof window !== "undefined" && "speechSynthesis" in window) {
        window.speechSynthesis.cancel();
      }
      if (isPlaying) {
        audioRef.current.pause();
        setIsPlaying(false);
      } else {
        audioRef.current
          .play()
          .then(() => setIsPlaying(true))
          .catch(() => setIsPlaying(false));
      }
      return;
    }

    // Browser Web Speech API fallback only when Bulbul is unavailable (no key / failed)
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      if (isPlaying) {
        window.speechSynthesis.cancel();
        setIsPlaying(false);
        return;
      }
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.lang = LANGUAGE_CONFIGS[language].ttsCode;
      utterance.rate = 0.98;
      utterance.onstart = () => setIsPlaying(true);
      utterance.onend = () => {
        setIsPlaying(false);
        setProgress(100);
      };
      utterance.onerror = () => setIsPlaying(false);
      window.speechSynthesis.speak(utterance);
    }
  };

  const formatTime = (secs: number) => {
    if (!Number.isFinite(secs) || secs <= 0) return "0:00";
    const m = Math.floor(secs / 60);
    const s = Math.floor(secs % 60);
    return `${m}:${s.toString().padStart(2, "0")}`;
  };

  return (
    <div className="flex items-center gap-3 rounded-xl border border-[#E5E7EB] bg-white px-3.5 py-2.5">
      {audioSrc && (
        <audio
          ref={audioRef}
          src={audioSrc}
          preload="auto"
          onPlay={() => setIsPlaying(true)}
          onPause={() => setIsPlaying(false)}
          onEnded={() => {
            setIsPlaying(false);
            setProgress(100);
          }}
          onLoadedMetadata={(e) => {
            setDuration(e.currentTarget.duration || 0);
          }}
          onTimeUpdate={(e) => {
            const el = e.currentTarget;
            if (el.duration > 0) {
              setProgress((el.currentTime / el.duration) * 100);
            }
          }}
        />
      )}

      <button
        type="button"
        onClick={togglePlay}
        disabled={isAudioLoading}
        aria-label={
          isAudioLoading
            ? "Loading Bulbul voice"
            : isPlaying
            ? "Pause question audio"
            : "Play question audio"
        }
        className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#18181B] text-[#FAF9F6] transition-transform active:scale-95 disabled:opacity-70"
      >
        {isAudioLoading ? (
          <Loader2 className="h-4 w-4 animate-spin" />
        ) : isPlaying ? (
          <Pause className="h-4 w-4" />
        ) : (
          <Play className="h-4 w-4 translate-x-[1px]" />
        )}
      </button>

      <div className="flex flex-1 items-center gap-[3px] h-7" aria-hidden="true">
        {WAVE_HEIGHTS.map((h, i) => {
          const barPct = ((i + 1) / WAVE_HEIGHTS.length) * 100;
          const active = isPlaying || barPct <= progress;
          return (
            <span
              key={i}
              className={`w-[3px] rounded-full transition-colors ${
                active ? "bg-[#18181B]" : "bg-[#D4D4D8]"
              } ${isPlaying ? "wave-bar-active" : ""}`}
              style={{
                height: `${h}%`,
                animationDelay: isPlaying ? `${(i % 5) * 0.12}s` : undefined,
              }}
            />
          );
        })}
      </div>

      <div className="flex flex-col items-end text-[11px] font-medium text-[#52525B] shrink-0">
        <span className="inline-flex items-center gap-1">
          <Volume2 className="h-3 w-3" />
          {isAudioLoading || !usingSpeechFallback ? "Bulbul" : "Preview"}
        </span>
        <span className="tabular-nums text-[10px] text-[#71717A]">
          {isAudioLoading
            ? "Loading…"
            : duration > 0
            ? formatTime(duration)
            : isPlaying
            ? "Playing"
            : "Listen"}
        </span>
      </div>
    </div>
  );
}
