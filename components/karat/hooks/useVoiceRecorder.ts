"use client";

import { useCallback, useEffect, useRef, useState } from "react";

export interface RecordedAudioResult {
  blob: Blob;
  mimeType: string;
  durationMs: number;
}

/**
 * Browser microphone recorder with real-time RMS volume metering,
 * sustained vocal-energy gating, and optional auto-silence stop (VAD).
 */
export function useVoiceRecorder(options?: {
  autoStopOnSilence?: boolean;
  silenceThreshold?: number;
  silenceDurationMs?: number;
  onAutoStop?: (result: RecordedAudioResult) => void;
  onNoSpeech?: () => void;
}) {
  const [isRecording, setIsRecording] = useState(false);
  const [micLevel, setMicLevel] = useState(0); // 0..100
  const [micError, setMicError] = useState<string | null>(null);
  const [silenceRemainingMs, setSilenceRemainingMs] = useState<number | null>(null);

  const streamRef = useRef<MediaStream | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const rafRef = useRef<number | null>(null);
  const startTimeRef = useRef<number>(0);
  const resolveStopRef = useRef<((res: RecordedAudioResult | null) => void) | null>(
    null
  );
  const loudFramesRef = useRef(0);
  const lastLoudAtRef = useRef<number>(0);
  const autoStopTriggeredRef = useRef(false);

  const optionsRef = useRef(options);
  useEffect(() => {
    optionsRef.current = options;
  }, [options]);

  const stopMeterAndStream = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (audioCtxRef.current) {
      audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setMicLevel(0);
    setSilenceRemainingMs(null);
  }, []);

  const stopRecording = useCallback((): Promise<RecordedAudioResult | null> => {
    return new Promise((resolve) => {
      const recorder = recorderRef.current;
      if (!recorder || recorder.state === "inactive") {
        stopMeterAndStream();
        setIsRecording(false);
        resolve(null);
        return;
      }
      resolveStopRef.current = resolve;
      recorder.stop();
    });
  }, [stopMeterAndStream]);

  const startRecording = useCallback(async () => {
    setMicError(null);
    if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
      setMicError("当前浏览器不支持麦克风录制，请使用 Chrome/Edge 并确保 HTTPS 或 localhost 访问。");
      return false;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });
      streamRef.current = stream;

      const preferredTypes = [
        "audio/webm;codecs=opus",
        "audio/webm",
        "audio/mp4",
        "audio/ogg;codecs=opus",
      ];
      const mimeType =
        preferredTypes.find((t) => MediaRecorder.isTypeSupported(t)) || "";

      const recorder = mimeType
        ? new MediaRecorder(stream, { mimeType })
        : new MediaRecorder(stream);
      recorderRef.current = recorder;
      chunksRef.current = [];
      startTimeRef.current = Date.now();
      loudFramesRef.current = 0;
      lastLoudAtRef.current = Date.now();
      autoStopTriggeredRef.current = false;

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) {
          chunksRef.current.push(ev.data);
        }
      };

      recorder.onstop = () => {
        const finalMime = recorder.mimeType || mimeType || "audio/webm";
        const blob = new Blob(chunksRef.current, { type: finalMime });
        const durationMs = Date.now() - startTimeRef.current;
        const hadSustainedSpeech = loudFramesRef.current >= 4;
        stopMeterAndStream();
        setIsRecording(false);
        recorderRef.current = null;

        const result: RecordedAudioResult | null =
          hadSustainedSpeech && blob.size > 1000 && durationMs >= 400
            ? { blob, mimeType: finalMime, durationMs }
            : null;

        if (!result && durationMs >= 350 && optionsRef.current?.onNoSpeech) {
          optionsRef.current.onNoSpeech();
        }

        if (resolveStopRef.current) {
          const fn = resolveStopRef.current;
          resolveStopRef.current = null;
          fn(result);
        } else if (result && autoStopTriggeredRef.current && optionsRef.current?.onAutoStop) {
          optionsRef.current.onAutoStop(result);
        }
      };

      // Live volume analyzer + sustained-speech gated VAD auto-silence cutoff
      const audioCtx = new AudioContext();
      audioCtxRef.current = audioCtx;
      const source = audioCtx.createMediaStreamSource(stream);
      const analyser = audioCtx.createAnalyser();
      analyser.fftSize = 512;
      source.connect(analyser);
      const dataArray = new Uint8Array(analyser.fftSize);

      const tick = () => {
        if (!recorderRef.current || recorderRef.current.state !== "recording") return;
        analyser.getByteTimeDomainData(dataArray);
        let sumSq = 0;
        for (let i = 0; i < dataArray.length; i++) {
          const norm = (dataArray[i] - 128) / 128;
          sumSq += norm * norm;
        }
        const rms = Math.sqrt(sumSq / dataArray.length);
        const level = Math.min(100, Math.round(rms * 260));
        setMicLevel(level);

        const cfg = optionsRef.current;
        const threshold = cfg?.silenceThreshold ?? 8;
        const silenceMs = cfg?.silenceDurationMs ?? 3500;
        const now = Date.now();
        if (level >= threshold) {
          loudFramesRef.current += 1;
          lastLoudAtRef.current = now;
          setSilenceRemainingMs((prev) => (prev === null ? prev : null));
        } else if (
          cfg?.autoStopOnSilence &&
          loudFramesRef.current >= 6 &&
          now - startTimeRef.current >= 900
        ) {
          const quietElapsed = now - lastLoudAtRef.current;
          if (quietElapsed >= silenceMs) {
            setSilenceRemainingMs(null);
            autoStopTriggeredRef.current = true;
            recorderRef.current.stop();
            return;
          }
          // Show remaining countdown once user has paused for >= 900ms
          if (quietElapsed >= 900) {
            const rem = Math.max(0, silenceMs - quietElapsed);
            // Round to 100ms buckets to avoid excessive React re-renders
            const bucket = Math.ceil(rem / 100) * 100;
            setSilenceRemainingMs((prev) => (prev === bucket ? prev : bucket));
          } else {
            setSilenceRemainingMs((prev) => (prev === null ? prev : null));
          }
        } else {
          setSilenceRemainingMs((prev) => (prev === null ? prev : null));
        }

        rafRef.current = requestAnimationFrame(tick);
      };

      recorder.start(200);
      setIsRecording(true);
      rafRef.current = requestAnimationFrame(tick);
      return true;
    } catch (err) {
      stopMeterAndStream();
      const msg =
        err instanceof Error ? err.message : "无法访问麦克风，请检查浏览器权限。";
      setMicError(msg);
      return false;
    }
  }, [stopMeterAndStream]);

  const cancelRecording = useCallback(() => {
    resolveStopRef.current = null;
    autoStopTriggeredRef.current = false;
    if (recorderRef.current && recorderRef.current.state !== "inactive") {
      recorderRef.current.onstop = null;
      recorderRef.current.stop();
    }
    recorderRef.current = null;
    stopMeterAndStream();
    setIsRecording(false);
  }, [stopMeterAndStream]);

  useEffect(() => {
    return () => {
      cancelRecording();
    };
  }, [cancelRecording]);

  return {
    isRecording,
    micLevel,
    micError,
    silenceRemainingMs,
    startRecording,
    stopRecording,
    cancelRecording,
  };
}
