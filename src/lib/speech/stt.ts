/**
 * Thin wrapper over the Web Speech API (SpeechRecognition).
 * - captures until 1.5 s of silence (tap mode) or until stop() (push-to-talk / key release)
 * - streams interim text for the live transcript
 * - reports the recogniser's confidence so low-confidence input is re-asked, never guessed
 */

/* eslint-disable @typescript-eslint/no-explicit-any */
type SR = any;

export function getRecognitionCtor(): (new () => SR) | null {
  const w = window as any;
  return w.SpeechRecognition || w.webkitSpeechRecognition || null;
}

export const sttSupported = () => typeof window !== "undefined" && !!getRecognitionCtor();

export const isAndroid = () => typeof navigator !== "undefined" && /Android/i.test(navigator.userAgent);

export interface ListenOptions {
  lang: string;
  pushToTalk: boolean;
  silenceMs?: number;
  noSpeechMs?: number;
  track?: MediaStreamTrack | null;
  onInterim?: (text: string) => void;
  onSound?: () => void;
  /** Called once with the final text ("" if nothing heard). confidence 0 = unknown. */
  onDone: (text: string, confidence: number, reason: "silence" | "stopped" | "nospeech" | "error" | "ended", error?: string) => void;
}

export interface ListenHandle {
  stop: () => void; // finish and deliver what was heard
  abort: () => void; // discard
}

export function listen(opts: ListenOptions): ListenHandle {
  const Ctor = getRecognitionCtor();
  if (!Ctor) {
    setTimeout(() => opts.onDone("", 0, "error", "not-supported"), 0);
    return { stop: () => {}, abort: () => {} };
  }
  const silenceMs = opts.silenceMs ?? 1500;
  const noSpeechMs = opts.noSpeechMs ?? 6000;
  // Android Chrome duplicates results in continuous mode, so use single-shot there
  // and restart while the key/button is still held.
  const continuous = !isAndroid();

  let finalText = "";
  let interimText = "";
  const confidences: number[] = [];
  let stopRequested = false;
  let aborted = false;
  let delivered = false;
  let reason: "silence" | "stopped" | "nospeech" | "error" | "ended" = "ended";
  let errorCode: string | undefined;
  let silenceTimer: ReturnType<typeof setTimeout> | undefined;
  let noSpeechTimer: ReturnType<typeof setTimeout> | undefined;
  let rec: SR = null;
  let heardAnything = false;

  const clearTimers = () => {
    clearTimeout(silenceTimer);
    clearTimeout(noSpeechTimer);
  };

  const deliver = () => {
    if (delivered) return;
    delivered = true;
    clearTimers();
    if (aborted) return;
    const text = (finalText + " " + interimText).replace(/\s+/g, " ").trim();
    const known = confidences.filter((c) => c > 0);
    const conf = known.length ? known.reduce((a, b) => a + b, 0) / known.length : 0;
    opts.onDone(text, conf, text ? reason : reason === "error" ? "error" : "nospeech", errorCode);
  };

  const armSilence = () => {
    if (opts.pushToTalk) return;
    clearTimeout(silenceTimer);
    silenceTimer = setTimeout(() => {
      reason = "silence";
      stopRequested = true;
      try {
        rec?.stop();
      } catch {
        deliver();
      }
    }, silenceMs);
  };

  const start = () => {
    rec = new Ctor();
    rec.lang = opts.lang;
    rec.continuous = continuous;
    rec.interimResults = true;
    rec.maxAlternatives = 1;

    let sessionFinal = "";
    rec.onresult = (e: any) => {
      heardAnything = true;
      clearTimeout(noSpeechTimer);
      let fin = "";
      let interim = "";
      for (let i = 0; i < e.results.length; i++) {
        const r = e.results[i];
        if (r.isFinal) {
          fin += r[0].transcript + " ";
          if (i >= e.resultIndex) confidences.push(r[0].confidence ?? 0);
        } else interim += r[0].transcript + " ";
      }
      sessionFinal = fin;
      interimText = interim;
      opts.onInterim?.((finalText + " " + fin + " " + interim).replace(/\s+/g, " ").trim());
      armSilence();
    };
    rec.onsoundstart = () => opts.onSound?.();
    rec.onspeechend = () => armSilence();
    rec.onerror = (e: any) => {
      if (e.error === "no-speech") reason = "nospeech";
      else if (e.error !== "aborted") {
        reason = "error";
        errorCode = e.error;
      }
    };
    rec.onend = () => {
      finalText = (finalText + " " + sessionFinal).trim();
      if (sessionFinal) interimText = "";
      // Android's single-shot recogniser ends at the first short pause ("Lakshmi … ki rendu
      // vandalu baki"). Keep restarting until our own 1.5 s silence timer, the key/button
      // release, or the no-speech timeout ends the capture.
      if (!stopRequested && !aborted && !continuous && reason !== "error") {
        try {
          start();
          return;
        } catch {
          /* fall through */
        }
      }
      deliver();
    };

    try {
      if (opts.track) rec.start(opts.track);
      else rec.start();
    } catch (err) {
      // start(track) not supported in this browser: fall back to the default mic.
      try {
        rec.start();
      } catch (err2) {
        reason = "error";
        errorCode = String((err2 as Error)?.message ?? err);
        deliver();
      }
    }
  };

  start();
  noSpeechTimer = setTimeout(() => {
    if (heardAnything) return;
    reason = "nospeech";
    stopRequested = true;
    try {
      rec?.stop();
    } catch {
      deliver();
    }
    // Safety: some engines never fire onend after stop().
    setTimeout(deliver, 800);
  }, noSpeechMs);

  return {
    stop: () => {
      if (delivered) return;
      stopRequested = true;
      reason = "stopped";
      try {
        rec?.stop();
      } catch {
        deliver();
      }
      setTimeout(deliver, 1500);
    },
    abort: () => {
      aborted = true;
      stopRequested = true;
      clearTimers();
      try {
        rec?.abort();
      } catch {
        /* ignore */
      }
      delivered = true;
    },
  };
}
