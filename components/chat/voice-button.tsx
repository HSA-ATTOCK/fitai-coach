"use client";

import { useEffect, useRef, useState } from "react";
import { LoaderCircle, Mic, Square, X } from "lucide-react";

import { toWav } from "@/lib/audio";

const MAX_SECONDS = 30;

type State = "idle" | "starting" | "recording" | "writing";

/**
 * Records a short voice note and turns it into text. The recording stays on
 * the phone until it is sent, and is not kept anywhere.
 */
export function VoiceButton({
  disabled,
  onText,
  onError,
  onRecording,
}: {
  disabled?: boolean;
  onRecording?: (recording: boolean) => void;
  onText: (text: string) => void;
  onError: (message: string) => void;
}) {
  const [state, setState] = useState<State>("idle");
  const [seconds, setSeconds] = useState(0);
  const recorder = useRef<MediaRecorder | null>(null);
  const chunks = useRef<Blob[]>([]);
  const cancelled = useRef(false);
  const timer = useRef(0);
  const [supported, setSupported] = useState(false);

  useEffect(() => onRecording?.(state === "recording"), [state, onRecording]);

  useEffect(() => {
    const ok = typeof window !== "undefined" && "MediaRecorder" in window && Boolean(navigator.mediaDevices?.getUserMedia);
    const id = window.setTimeout(() => setSupported(ok), 0);
    return () => window.clearTimeout(id);
  }, []);

  useEffect(
    () => () => {
      cancelled.current = true;
      window.clearInterval(timer.current);
      recorder.current?.stream.getTracks().forEach((track) => track.stop());
    },
    [],
  );

  async function start() {
    onError("");
    setState("starting");
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
      const media = new MediaRecorder(stream);
      chunks.current = [];
      cancelled.current = false;
      media.ondataavailable = (event) => event.data.size && chunks.current.push(event.data);
      media.onstop = () => {
        stream.getTracks().forEach((track) => track.stop());
        window.clearInterval(timer.current);
        if (!cancelled.current) void finish(new Blob(chunks.current, { type: media.mimeType }));
        else setState("idle");
      };
      recorder.current = media;
      media.start();
      setSeconds(0);
      setState("recording");
      navigator.vibrate?.(30);
      const began = Date.now();
      timer.current = window.setInterval(() => {
        const elapsed = Math.floor((Date.now() - began) / 1000);
        setSeconds(elapsed);
        if (elapsed >= MAX_SECONDS) stop();
      }, 250);
    } catch (error) {
      console.error("Microphone could not start:", error);
      setState("idle");
      onError(
        (error as DOMException)?.name === "NotAllowedError"
          ? "Microphone access is blocked. Allow it in your browser settings, or type instead."
          : "The microphone could not start. Please type instead.",
      );
    }
  }

  function stop() {
    if (recorder.current?.state === "recording") recorder.current.stop();
  }

  function cancel() {
    cancelled.current = true;
    stop();
  }

  async function finish(recording: Blob) {
    setState("writing");
    try {
      const { wav, silent, seconds: length } = await toWav(recording);
      if (length < 0.6 || silent) throw new Error("I didn't hear anything. Hold the phone closer and try again.");
      const response = await fetch("/api/voice", { method: "POST", headers: { "Content-Type": "audio/wav" }, body: wav });
      const result = (await response.json().catch(() => null)) as { text?: string; error?: string } | null;
      if (!response.ok || !result?.text) throw new Error(result?.error ?? "Your voice note could not be written down.");
      onText(result.text);
    } catch (error) {
      onError(
        error instanceof TypeError
          ? "Voice needs the internet. Please type instead."
          : (error as Error).message || "Your voice note could not be written down.",
      );
    } finally {
      setState("idle");
    }
  }

  if (!supported) return null;

  if (state === "recording") {
    return (
      <div className="flex min-h-11 flex-1 items-center gap-2 px-1" role="group" aria-label="Recording">
        <span className="relative flex h-3 w-3 shrink-0" aria-hidden="true">
          <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-red-400 opacity-75 motion-reduce:animate-none" />
          <span className="relative inline-flex h-3 w-3 rounded-full bg-red-500" />
        </span>
        <span role="status" className="flex-1 text-sm text-zinc-200">
          Listening… 0:{String(seconds).padStart(2, "0")}
        </span>
        <button type="button" onClick={cancel} aria-label="Cancel recording" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-zinc-400 hover:text-white">
          <X size={18} />
        </button>
        <button type="button" onClick={stop} aria-label="Done, send recording" className="flex h-11 shrink-0 items-center gap-2 rounded-xl bg-lime-300 px-3 text-sm font-bold text-zinc-950">
          <Square size={14} fill="currentColor" aria-hidden="true" /> Done
        </button>
      </div>
    );
  }

  return (
    <button
      type="button"
      onClick={start}
      disabled={disabled || state !== "idle"}
      aria-label={state === "writing" ? "Writing down your voice note" : "Speak your message"}
      title="Speak your message"
      className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-white/10 text-zinc-300 transition hover:border-lime-300/40 hover:text-lime-300 disabled:cursor-not-allowed disabled:opacity-40"
    >
      {state === "idle" ? <Mic size={18} /> : <LoaderCircle size={18} className="animate-spin" />}
    </button>
  );
}
