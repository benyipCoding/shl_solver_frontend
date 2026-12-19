"use client";

import { useCallback, useEffect, useRef, useState } from "react";

export interface AudioChunkPayload {
  seq: number;
  mime?: string | null;
  data?: string | null;
  text?: string;
  audio_fallback?: boolean;
}

function base64ToBlobUrl(base64: string, mime: string): string {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  const blob = new Blob([bytes], { type: mime });
  return URL.createObjectURL(blob);
}

/**
 * Plays sentence-level MP3 chunks emitted over SSE in strict `seq` order,
 * supporting seamless queuing, SpeechSynthesis fallback, and instant barge-in stop.
 */
export function useAudioQueuePlayer(speechLang: "en-US" | "zh-CN" = "en-US") {
  const [isSpeaking, setIsSpeaking] = useState(false);
  const queueRef = useRef<AudioChunkPayload[]>([]);
  const playingRef = useRef(false);
  const currentAudioRef = useRef<HTMLAudioElement | null>(null);
  const currentBlobUrlRef = useRef<string | null>(null);
  const playbackGenRef = useRef(0);

  const cleanupCurrent = useCallback(() => {
    if (currentAudioRef.current) {
      currentAudioRef.current.onended = null;
      currentAudioRef.current.onerror = null;
      currentAudioRef.current.pause();
      currentAudioRef.current.src = "";
      currentAudioRef.current = null;
    }
    if (currentBlobUrlRef.current) {
      URL.revokeObjectURL(currentBlobUrlRef.current);
      currentBlobUrlRef.current = null;
    }
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
  }, []);

  const playNext = useCallback(
    (gen: number) => {
      if (gen !== playbackGenRef.current) return;
      if (queueRef.current.length === 0) {
        playingRef.current = false;
        setIsSpeaking(false);
        return;
      }

      playingRef.current = true;
      setIsSpeaking(true);
      queueRef.current.sort((a, b) => a.seq - b.seq);
      const next = queueRef.current.shift()!;

      if (next.data && next.mime) {
        try {
          const url = base64ToBlobUrl(next.data, next.mime);
          currentBlobUrlRef.current = url;
          const audio = new Audio(url);
          currentAudioRef.current = audio;

          const finish = () => {
            if (currentBlobUrlRef.current === url) {
              URL.revokeObjectURL(url);
              currentBlobUrlRef.current = null;
            }
            if (currentAudioRef.current === audio) {
              currentAudioRef.current = null;
            }
            playNext(gen);
          };

          audio.onended = finish;
          audio.onerror = finish;
          audio.play().catch(() => {
            // Browser autoplay policy fallback
            if (next.text && typeof window !== "undefined" && "speechSynthesis" in window) {
              const utter = new SpeechSynthesisUtterance(next.text);
              utter.lang = speechLang;
              utter.onend = finish;
              utter.onerror = finish;
              window.speechSynthesis.speak(utter);
            } else {
              finish();
            }
          });
          return;
        } catch {
          playNext(gen);
          return;
        }
      }

      // SpeechSynthesis fallback if backend TTS returned audio_fallback
      if (next.text && typeof window !== "undefined" && "speechSynthesis" in window) {
        const utter = new SpeechSynthesisUtterance(next.text);
        utter.lang = speechLang;
        utter.onend = () => playNext(gen);
        utter.onerror = () => playNext(gen);
        window.speechSynthesis.speak(utter);
        return;
      }

      playNext(gen);
    },
    [speechLang]
  );

  const enqueueChunk = useCallback(
    (chunk: AudioChunkPayload) => {
      queueRef.current.push(chunk);
      if (!playingRef.current) {
        playNext(playbackGenRef.current);
      }
    },
    [playNext]
  );

  const stopAll = useCallback(() => {
    playbackGenRef.current += 1;
    queueRef.current = [];
    playingRef.current = false;
    cleanupCurrent();
    setIsSpeaking(false);
  }, [cleanupCurrent]);

  const speakFallbackText = useCallback(
    (text: string) => {
      stopAll();
      enqueueChunk({ seq: 0, text, audio_fallback: true });
    },
    [enqueueChunk, stopAll]
  );

  useEffect(() => {
    return () => {
      playbackGenRef.current += 1;
      cleanupCurrent();
    };
  }, [cleanupCurrent]);

  return {
    isSpeaking,
    enqueueChunk,
    stopAll,
    speakFallbackText,
  };
}
