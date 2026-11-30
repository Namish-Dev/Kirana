import { phoneticKey, similarity, tokenize } from "./text";

// Includes how hi-IN / te-IN recognisers spell English words in native script
// (ఓకే / ओके -> "oke", కరెక్ట్ / करेक्ट -> "karekt", यस -> "yas").
const YES = ["haan", "han", "ha", "haa", "haam", "haanji", "hanji", "ji", "ji haan", "sahi", "sahi hai", "theek", "thik", "theek hai", "thik hai", "ok", "okay", "oke", "okey", "okk", "yes", "yas", "yeah", "yep", "yup", "correct", "karekt", "karect", "korekt", "right", "rait", "avunu", "avnu", "aunu", "avun", "avunandi", "avnandi", "sare", "sari", "saree", "sarenandi", "sare andi", "bhejo", "bhej do", "kar do", "karo", "pampu", "pampandi", "cheyyi", "chey", "cheyandi", "raasuko", "rasuko", "rayi", "raayi", "confirm", "done", "pakka", "bilkul", "ho", "hoon", "hmm haan", "save", "likho", "likh do", "likh lo", "order karo", "kardo"];
const NO = ["nahi", "nahin", "naheen", "nai", "na", "naa", "no", "nope", "galat", "galat hai", "kaadu", "kadu", "kaad", "kaadandi", "vaddu", "vadhu", "vaddandi", "mat", "mat karo", "cancel", "radd", "rehne do", "rahne do", "wrong", "not", "ledu", "ledandi", "tappu", "thappu"];

const keyset = (xs: string[]) => new Set(xs.map((x) => x.split(" ").map(phoneticKey).join(" ")));
const YES_K = keyset(YES);
const NO_K = keyset(NO);

export type Answer = "yes" | "no" | "other";

/**
 * Classify a spoken answer. "nahi, 250" is "no" with leftover text the caller
 * treats as a correction. Returns the rest of the utterance after the yes/no word.
 */
export function classifyAnswer(raw: string): { answer: Answer; rest: string } {
  const tokens = tokenize(raw);
  if (!tokens.length) return { answer: "other", rest: "" };
  const keys = tokens.map(phoneticKey);
  // Polite suffixes fused onto the word: అవునండి, సరేనండి, हाँजी.
  const forms = (k: string) => [k, k.replace(/andi$/, ""), k.replace(/nandi$/, ""), k.replace(/ji$/, "")].filter((x) => x.length >= 2);
  const hit = (set: Set<string>, i: number) =>
    forms(keys[i]).some((f) => set.has(f)) || (i + 1 < keys.length && set.has(`${keys[i]} ${keys[i + 1]}`));
  let yes = -1;
  let no = -1;
  for (let i = 0; i < keys.length; i++) {
    if (no < 0 && hit(NO_K, i)) no = i;
    if (yes < 0 && hit(YES_K, i)) yes = i;
  }
  if (no >= 0 && (yes < 0 || no <= yes)) {
    return { answer: "no", rest: tokens.filter((_, i) => i !== no).join(" ").trim() };
  }
  if (yes >= 0) {
    // "haan" within a long sentence that is clearly a new command is still a yes for
    // the pending entry only if it comes first.
    return { answer: "yes", rest: tokens.slice(yes + 1).join(" ").trim() };
  }
  return { answer: "other", rest: tokens.join(" ") };
}

/** Pick among options by voice: "Naidu", "Kumar wala", "pehla", "second", "rendo". */
export function pickOption(raw: string, options: string[]): string | null {
  const tokens = tokenize(raw);
  const ordinals: Record<string, number> = {
    pehla: 0, pahla: 0, pehle: 0, first: 0, one: 0, ek: 0, modati: 0, modatidi: 0, okati: 0, "1": 0,
    dusra: 1, doosra: 1, dusre: 1, second: 1, two: 1, do: 1, rendo: 1, rendodi: 1, rendu: 1, "2": 1,
    teesra: 2, tisra: 2, third: 2, three: 2, teen: 2, moodo: 2, "3": 2,
  };
  // Distinctive word match first (surname etc.).
  let best: { opt: string; score: number } | null = null;
  for (const opt of options) {
    const words = opt.toLowerCase().split(/\s+/);
    for (const w of words) {
      // skip words shared by all options ("Ramesh")
      if (options.every((o) => o.toLowerCase().split(/\s+/).includes(w))) continue;
      for (const t of tokens) {
        const kt = phoneticKey(t);
        const kw = phoneticKey(w);
        const sim = similarity(t, w);
        const score = kt === kw ? 1 : kt.length >= 3 && kw.startsWith(kt) ? 0.85 : sim >= 0.75 ? sim : 0;
        if (score > (best?.score ?? 0)) best = { opt, score };
      }
    }
  }
  if (best) return best.opt;
  for (const t of tokens) {
    const idx = ordinals[t];
    if (idx !== undefined && idx < options.length) return options[idx];
  }
  return null;
}
