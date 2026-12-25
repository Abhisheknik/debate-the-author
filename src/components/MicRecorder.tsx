"use client";

import { useEffect, useRef, useState } from "react";
import { Loader2, Mic, Sparkles, Square } from "lucide-react";

interface MicRecorderProps {
  disabled?: boolean;
  isProcessing?: boolean;
  processingLabel?: string;
  onAudioSubmit: (blob: Blob, durationSeconds: number) => void;
  onSampleSubmit: () => void;
  sampleLabel?: string;
}

const MAX_SECONDS = 60;

export function MicRecorder({
  disabled = false,
  isProcessing = false,
  processingLabel = "Transcribing & critiquing…",
  onAudioSubmit,
  onSampleSubmit,
  sampleLabel = "Try sample voice answer",
}: MicRecorderProps) {
  const [isRecording, setIsRecording] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const [micError, setMicError] = useState<string | null>(null);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const secondsRef = useRef(0);

  const cleanup = () => {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    mediaRecorderRef.current = null;
  };

  useEffect(() => {
    return () => {
      cleanup();
    };
  }, []);

  const stopRecording = () => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== "inactive") {
      mediaRecorderRef.current.stop();
    }
    setIsRecording(false);
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
  };

  const startRecording = async () => {
    setMicError(null);
    if (typeof window === "undefined" || !navigator.mediaDevices?.getUserMedia) {
      setMicError("Microphone not available in this browser. Use the sample answer below.");
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;

      const mimeType =
        typeof MediaRecorder !== "undefined" &&
        MediaRecorder.isTypeSupported("audio/webm;codecs=opus")
          ? "audio/webm;codecs=opus"
          : typeof MediaRecorder !== "undefined" &&
            MediaRecorder.isTypeSupported("audio/webm")
          ? "audio/webm"
          : "";

      const recorder = mimeType
        ? new MediaRecorder(stream, { mimeType })
        : new MediaRecorder(stream);

      chunksRef.current = [];
      secondsRef.current = 0;
      setSeconds(0);

      recorder.ondataavailable = (event) => {
        if (event.data && event.data.size > 0) {
          chunksRef.current.push(event.data);
        }
      };

      recorder.onstop = () => {
        const recordedBlob = new Blob(chunksRef.current, {
          type: recorder.mimeType || "audio/webm",
        });
        const finalDuration = Math.max(1, secondsRef.current);
        cleanup();
        if (recordedBlob.size > 0) {
          onAudioSubmit(recordedBlob, finalDuration);
        }
      };

      mediaRecorderRef.current = recorder;
      recorder.start(250);
      setIsRecording(true);

      timerRef.current = setInterval(() => {
        secondsRef.current += 1;
        setSeconds(secondsRef.current);
        if (secondsRef.current >= MAX_SECONDS) {
          stopRecording();
        }
      }, 1000);
    } catch {
      cleanup();
      setMicError("Microphone access denied. Tap the sample answer below to continue.");
    }
  };

  const handleToggle = () => {
    if (disabled || isProcessing) return;
    if (isRecording) {
      stopRecording();
    } else {
      void startRecording();
    }
  };

  const formatTimer = (s: number) => {
    const mins = Math.floor(s / 60);
    const secs = s % 60;
    return `${mins}:${secs.toString().padStart(2, "0")}`;
  };

  return (
    <div className="flex flex-col gap-2.5">
      {micError && (
        <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
          {micError}
        </p>
      )}

      <button
        type="button"
        onClick={handleToggle}
        disabled={disabled || isProcessing}
        className={`relative flex min-h-[56px] w-full items-center justify-center gap-3 rounded-2xl px-5 py-3.5 text-[15px] font-medium transition-all active:scale-[0.985] disabled:cursor-not-allowed disabled:opacity-60 ${
          isRecording
            ? "bg-[#991B1B] text-white shadow-sm"
            : "bg-[#18181B] text-[#FAF9F6] shadow-sm hover:bg-[#27272A]"
        }`}
      >
        {isProcessing ? (
          <>
            <Loader2 className="h-5 w-5 animate-spin" />
            <span>{processingLabel}</span>
          </>
        ) : isRecording ? (
          <>
            <span className="h-2.5 w-2.5 rounded-full bg-white animate-pulse" />
            <Square className="h-4 w-4 fill-current" />
            <span>Stop &amp; Submit</span>
            <span className="ml-auto rounded-full bg-white/15 px-2.5 py-0.5 text-xs tabular-nums">
              {formatTimer(seconds)} / 1:00
            </span>
          </>
        ) : (
          <>
            <Mic className="h-5 w-5" />
            <span>Tap to Speak (30–60s)</span>
          </>
        )}
      </button>

      <button
        type="button"
        onClick={onSampleSubmit}
        disabled={disabled || isProcessing || isRecording}
        className="flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl border border-[#E5E7EB] bg-white px-4 py-2.5 text-xs font-medium text-[#52525B] transition-colors hover:border-[#D4D4D8] hover:text-[#18181B] disabled:cursor-not-allowed disabled:opacity-50"
      >
        <Sparkles className="h-3.5 w-3.5" />
        <span>{sampleLabel}</span>
      </button>
    </div>
  );
}
