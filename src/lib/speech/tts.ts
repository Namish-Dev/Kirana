import type { Lang } from "../types";

const LOCALE: Record<Lang, string> = { te: "te-IN", hi: "hi-IN", en: "en-IN" };

let voices: SpeechSynthesisVoice[] = [];
function loadVoices() {
  try {
    voices = window.speechSynthesis?.getVoices() ?? [];
  } catch {
    voices = [];
  }
}
if (typeof window !== "undefined" && "speechSynthesis" in window) {
  loadVoices();
  window.speechSynthesis.onvoiceschanged = loadVoices;
}

function pickVoice(lang: Lang): SpeechSynthesisVoice | null {
  if (!voices.length) loadVoices();
  const loc = LOCALE[lang].toLowerCase();
  const exact = voices.filter((v) => v.lang.toLowerCase().replace("_", "-") === loc);
  if (exact.length) return exact.find((v) => /google/i.test(v.name)) ?? exact[0];
  const sameLang = voices.find((v) => v.lang.toLowerCase().startsWith(lang));
  return sameLang ?? null;
}

export function hasVoiceFor(lang: Lang): boolean {
  return !!pickVoice(lang);
}

export function ttsSupported() {
  return typeof window !== "undefined" && "speechSynthesis" in window;
}

export function cancelSpeech() {
  try {
    window.speechSynthesis?.cancel();
  } catch {
    /* ignore */
  }
}

/**
 * Speak and resolve when finished. `say` is native-script text; if the phone has
 * no voice for that language we fall back to the Roman `show` text read by an
 * Indian-English voice (Telugu voices are missing on many phones).
 */
export function speak(say: string, show: string, lang: Lang, enabled = true): Promise<void> {
  if (!enabled || !ttsSupported() || !say) return Promise.resolve();
  return new Promise((resolve) => {
    cancelSpeech();
    let voice = pickVoice(lang);
    let text = say;
    let locale = LOCALE[lang];
    if (!voice && lang !== "en") {
      voice = pickVoice("en") ?? pickVoice("hi");
      text = show;
      locale = voice?.lang ?? "en-IN";
    }
    const u = new SpeechSynthesisUtterance(text);
    u.lang = locale;
    if (voice) u.voice = voice;
    u.rate = 0.95;
    u.pitch = 1;
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      resolve();
    };
    // Some Android builds never fire onend; cap by length.
    const timer = setTimeout(finish, Math.min(10000, 1000 + text.length * 75));
    u.onend = finish;
    u.onerror = finish;
    try {
      window.speechSynthesis.speak(u);
    } catch {
      finish();
    }
  });
}
