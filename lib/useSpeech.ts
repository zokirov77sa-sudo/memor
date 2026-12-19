"use client";
import { useCallback, useEffect, useRef, useState } from "react";

type SR = {
  lang: string; continuous: boolean; interimResults: boolean;
  start(): void; stop(): void;
  onresult: ((e: { resultIndex: number; results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void) | null;
  onend: (() => void) | null; onerror: ((e: { error: string }) => void) | null;
};

/** Brauzerning nutqni tanish xizmati orqali o'zbekcha diktovka. */
export function useSpeech(onFinal: (text: string) => void) {
  const [supported, setSupported] = useState(false);
  const [listening, setListening] = useState(false);
  const [interim, setInterim] = useState("");
  const [error, setError] = useState("");
  const rec = useRef<SR | null>(null);
  const want = useRef(false);
  const cb = useRef(onFinal);
  cb.current = onFinal;

  useEffect(() => {
    const W = window as unknown as { SpeechRecognition?: new () => SR; webkitSpeechRecognition?: new () => SR };
    const Ctor = W.SpeechRecognition || W.webkitSpeechRecognition;
    if (!Ctor) return;
    setSupported(true);
    const r = new Ctor();
    r.lang = "uz-UZ"; r.continuous = true; r.interimResults = true;
    r.onresult = (e) => {
      let live = "";
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const res = e.results[i];
        if (res.isFinal) cb.current(res[0].transcript.trim());
        else live += res[0].transcript;
      }
      setInterim(live);
    };
    r.onerror = (e) => { if (e.error !== "no-speech" && e.error !== "aborted") setError(e.error === "not-allowed" ? "Mikrofonga ruxsat berilmagan" : "Ovozni tanib bo'lmadi"); };
    r.onend = () => { if (want.current) { try { r.start(); } catch {} } else { setListening(false); setInterim(""); } };
    rec.current = r;
    return () => { want.current = false; try { r.stop(); } catch {} };
  }, []);

  const start = useCallback(() => {
    if (!rec.current) return;
    setError(""); want.current = true; setListening(true);
    try { rec.current.start(); } catch {}
  }, []);
  const stop = useCallback(() => { want.current = false; try { rec.current?.stop(); } catch {} setListening(false); }, []);

  return { supported, listening, interim, error, start, stop };
}
