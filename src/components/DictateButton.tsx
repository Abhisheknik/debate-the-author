"use client";

import { useEffect, useRef, useState } from "react";
import { Loader2, Mic, Square } from "lucide-react";
import { buildSarvamHeaders } from "@/lib/byok";
import type { SupportedLanguage } from "@/lib/types";

interface DictateButtonProps {
  language: SupportedLanguage;
  onText: (cleanText: string) => void;
  onError?: (message: string) => void;
}

export function DictateButton({ language, onText, onError }: DictateButtonProps) {
  const [isRecording, setIsRecording] = useState(false);
  const [isTranscribing, setIsTranscribing] = useState(false);
  const [seconds, setSeconds] = useState(0);

  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const cleanup = () => {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    recorderRef.current = null;
  };

  useEffect(() => {
    return () => cleanup();
  }, []);

  const stop = () => {
    if (recorderRef.current && recorderRef.current.state !== "inactive") {
      recorderRef.current.stop();
    }
    setIsRecording(false);
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
  };

  const start = async () => {
    if (typeof window === "undefined" || !navigator.mediaDevices?.getUserMedia) {
      onError?.("Microphone not available in this browser.");
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;

      const mimeType =
        typeof MediaRecorder !== "undefined" &&
        MediaRecorder.isTypeSupported("audio/webm;codecs=opus")
          ? "audio/webm;codecs=opus"
          : typeof MediaRecorder !== "undefined" && MediaRecorder.isTypeSupported("audio/webm")
          ? "audio/webm"
          : "";

      const recorder = mimeType
        ? new MediaRecorder(stream, { mimeType })
        : new MediaRecorder(stream);

      chunksRef.current = [];
      setSeconds(0);

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) chunksRef.current.push(ev.data);
      };

      recorder.onstop = async () => {
        const cleanMime = (recorder.mimeType || "audio/webm").split(";")[0].trim();
        const blob = new Blob(chunksRef.current, { type: cleanMime || "audio/webm" });
        cleanup();
        if (blob.size === 0) return;

        setIsTranscribing(true);
        try {
          const formData = new FormData();
          formData.append("audio", blob, "note.webm");
          formData.append("language", language);
          const res = await fetch("/api/dictate", {
            method: "POST",
            headers: buildSarvamHeaders(),
            body: formData,
          });
          const data = (await res.json()) as { text?: string; error?: string };
          if (!res.ok) {
            throw new Error(data.error || "Could not dictate notes.");
          }
          if (data.text) {
            onText(data.text);
          }
        } catch (err) {
          onError?.(err instanceof Error ? err.message : "Dictation failed.");
        } finally {
          setIsTranscribing(false);
        }
      };

      recorderRef.current = recorder;
      recorder.start(250);
      setIsRecording(true);

      let elapsed = 0;
      timerRef.current = setInterval(() => {
        elapsed += 1;
        setSeconds(elapsed);
        if (elapsed >= 30) stop();
      }, 1000);
    } catch {
      cleanup();
      onError?.("Microphone access denied.");
    }
  };

  return (
    <button
      type="button"
      onClick={() => (isRecording ? stop() : void start())}
      disabled={isTranscribing}
      className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[11px] font-medium transition-colors disabled:opacity-60 ${
        isRecording
          ? "border-[#991B1B] bg-[#991B1B] text-white"
          : "border-[#B45309]/40 bg-amber-50 text-[#92400E] hover:bg-amber-100"
      }`}
    >
      {isTranscribing ? (
        <>
          <Loader2 className="h-3 w-3 animate-spin" />
          <span>Cleaning with Dictate…</span>
        </>
      ) : isRecording ? (
        <>
          <Square className="h-2.5 w-2.5 fill-current" />
          <span>Stop ({seconds}s / 30s)</span>
        </>
      ) : (
        <>
          <Mic className="h-3 w-3" />
          <span>Dictate notes</span>
        </>
      )}
    </button>
  );
}
