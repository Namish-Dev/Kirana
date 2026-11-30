/** Soft beeps via WebAudio + a shared mic stream for the live waveform. */
let ctx: AudioContext | null = null;

function ac(): AudioContext | null {
  try {
    if (!ctx) ctx = new (window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)();
    if (ctx.state === "suspended") void ctx.resume();
    return ctx;
  } catch {
    return null;
  }
}

function tone(freq: number, start: number, dur: number, gain = 0.08, type: OscillatorType = "sine") {
  const c = ac();
  if (!c) return;
  const o = c.createOscillator();
  const g = c.createGain();
  o.type = type;
  o.frequency.value = freq;
  const t0 = c.currentTime + start;
  g.gain.setValueAtTime(0, t0);
  g.gain.linearRampToValueAtTime(gain, t0 + 0.015);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  o.connect(g).connect(c.destination);
  o.start(t0);
  o.stop(t0 + dur + 0.02);
}

export const sounds = {
  listen: () => tone(880, 0, 0.12),
  stop: () => tone(660, 0, 0.1),
  success: () => {
    tone(660, 0, 0.12, 0.09);
    tone(880, 0.12, 0.12, 0.09);
    tone(1175, 0.24, 0.22, 0.09);
  },
  error: () => {
    tone(330, 0, 0.18, 0.08, "triangle");
    tone(247, 0.18, 0.25, 0.08, "triangle");
  },
};

export interface MicHandle {
  stream: MediaStream;
  analyser: AnalyserNode | null;
  stop: () => void;
}

/**
 * Open the mic with noise suppression + echo cancellation (important in a noisy
 * shop). The same track is handed to SpeechRecognition when the browser
 * supports start(track), so recognition hears the cleaned-up audio.
 */
export async function openMic(): Promise<MicHandle | null> {
  if (!navigator.mediaDevices?.getUserMedia) return null;
  try {
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: { noiseSuppression: true, echoCancellation: true, autoGainControl: true, channelCount: 1 },
    });
    const c = ac();
    let analyser: AnalyserNode | null = null;
    if (c) {
      const src = c.createMediaStreamSource(stream);
      analyser = c.createAnalyser();
      analyser.fftSize = 256;
      analyser.smoothingTimeConstant = 0.6;
      src.connect(analyser);
    }
    return {
      stream,
      analyser,
      stop: () => stream.getTracks().forEach((t) => t.stop()),
    };
  } catch (err) {
    console.warn("getUserMedia failed", err);
    return null;
  }
}

export function unlockAudio() {
  ac();
}
