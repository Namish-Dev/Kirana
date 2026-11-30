import { levenshtein, phoneticKey } from "./text";

/**
 * Number words in Hindi, Telugu and English (romanised) -> numbers.
 * "do sau" = 200, "rendu vandalu" = 200, "two hundred" = 200,
 * "dedh sau" = 150, "rendu vandala yabhai" = 250, "saadhe teen" = 3.5.
 */

const UNITS: Record<string, number> = {};
const add = (n: number, ...words: string[]) => words.forEach((w) => (UNITS[w] = n));

// ---- Hindi / Hinglish ----
add(0, "zero", "shunya", "sunna");
add(1, "ek", "ekk");
add(2, "do", "doh");
add(3, "teen", "tin", "theen");
add(4, "char", "chaar", "chaar");
add(5, "paanch", "panch", "paach", "pach");
add(6, "chhe", "chhah", "chah", "che", "chha", "chheh");
add(7, "saat", "sat");
add(8, "aath", "ath", "aat");
add(9, "nau", "nao");
add(10, "das", "dus");
add(11, "gyarah", "gyaarah", "gyara", "gyaara");
add(12, "barah", "baarah", "bara", "baara");
add(13, "terah", "tera");
add(14, "chaudah", "chauda", "chodah");
add(15, "pandrah", "pandra", "pandhrah");
add(16, "solah", "sola");
add(17, "satrah", "satra");
add(18, "atharah", "athaarah", "athara", "attharah");
add(19, "unnis", "unnees", "unees");
add(20, "bees", "bis");
add(21, "ikkees", "ikkis");
add(22, "baees", "bais", "baais");
add(23, "teyees", "teis", "tees ek");
add(24, "chaubees", "chaubis", "chobis");
add(25, "pachees", "pachchees", "pachis", "pacchis");
add(26, "chhabbees", "chhabbis");
add(27, "sattaees", "sattais");
add(28, "atthaees", "athais", "atthais");
add(29, "untees", "untis");
add(30, "tees", "tis");
add(35, "paintees", "paintis");
add(40, "chalees", "chaalees", "chalis", "chaalis");
add(45, "paintalees", "paintalis");
add(50, "pachas", "pachaas", "pachaas");
add(60, "saath", "sath");
add(70, "sattar", "sattar");
add(75, "pachhattar", "pachattar");
add(80, "assi", "assee", "asi");
add(90, "nabbe", "nabbay", "nabbe");
// ---- Telugu ----
add(1, "okati", "oka", "okka", "okkati");
add(2, "rendu", "rend", "rendo");
add(3, "moodu", "mudu", "mooḍu");
add(4, "nalugu", "naalugu", "nalgu");
add(5, "aidu", "ayidu", "aydu", "ayudu");
add(6, "aaru", "aru");
add(7, "edu", "eedu", "yedu");
add(8, "enimidi", "enmidi", "yenimidi");
add(9, "tommidi", "thommidi");
add(10, "padi", "padhi");
add(11, "padakondu");
add(12, "pannendu");
add(13, "padamoodu", "padamudu");
add(14, "padnalugu", "padhnalugu");
add(15, "padihenu", "padhihenu", "padhihedu");
add(16, "padahaaru", "padaharu");
add(17, "padihedu");
add(18, "paddenimidi");
add(19, "pandommidi");
add(20, "iravai", "iruvai", "iravay");
add(30, "muppai", "muppay");
add(40, "nalabhai", "nalabai", "nalabay", "nalubhai");
add(50, "yabhai", "yabai", "ebhai", "ebai", "yabay");
add(60, "aravai", "aravay");
add(70, "debbai", "debbay");
add(80, "enabhai", "enabai", "yenabhai");
add(90, "tombhai", "thombhai", "tombai");
// ---- English ----
"zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen"
  .split(" ")
  .forEach((w, i) => add(i, w));
"twenty thirty forty fifty sixty seventy eighty ninety"
  .split(" ")
  .forEach((w, i) => add((i + 2) * 10, w));
add(40, "fourty");

const HUNDRED = new Set(["sau", "so", "sou", "sow", "hundred", "hundreds", "vanda", "vandha", "vandalu", "vandala", "vandhalu", "nooru", "nuru", "vandelu"]);
const THOUSAND = new Set(["hazar", "hazaar", "hajar", "hajaar", "hazaar", "hazzar", "thousand", "thousands", "veyyi", "veyi", "vela", "velu", "velalu", "k"]);
const LAKH = new Set(["lakh", "lac", "lakhs", "laakh", "laksha", "lakshalu"]);
const FRACTIONS: Record<string, number> = {
  dedh: 1.5, dedgh: 1.5, dhai: 2.5, dhaai: 2.5, adhai: 2.5, aadha: 0.5, adha: 0.5, aadhi: 0.5, half: 0.5,
  paav: 0.25, pav: 0.25, pao: 0.25, quarter: 0.25, ara: 0.5, arra: 0.5, pavu: 0.25,
};
const PLUS_HALF = new Set(["saadhe", "sade", "sadhe", "saade", "sarhe"]);
const MINUS_QUARTER = new Set(["paune", "pone"]);
const PLUS_QUARTER = new Set(["sava", "savaa"]);

export interface NumberSpan {
  value: number;
  start: number; // token index
  end: number; // exclusive
}

// ---- Tolerance for recogniser / romanisation spelling ("vandulu", "hajar", "aidhu")
const ALL_WORDS = [...Object.keys(UNITS), ...HUNDRED, ...THOUSAND, ...LAKH, ...Object.keys(FRACTIONS)];
const BY_KEY = new Map<string, string>();
for (const w of ALL_WORDS) {
  const k = phoneticKey(w);
  if (k.length >= 4 && !BY_KEY.has(k)) BY_KEY.set(k, w);
}
const MULTIPLIERS = [...HUNDRED, ...THOUSAND, ...LAKH].filter((w) => w.length >= 5);

/**
 * Map a token to a known number word when it is spelled a little differently.
 * Exact phonetic matches are always accepted (4+ letters). One-letter-off
 * matches are accepted only for multipliers right after another number word
 * ("rendu vandulu"), so names like "Vandana" are never read as 100.
 */
export function canonicalNumberWord(t: string, prev: string | null): string {
  if (isNumberToken(t) || /\d/.test(t)) return t;
  if (t.length >= 4) {
    const hit = BY_KEY.get(phoneticKey(t));
    if (hit) return hit;
  }
  if (prev && isNumberToken(prev) && t.length >= 5) {
    const k = phoneticKey(t);
    for (const m of MULTIPLIERS) {
      const mk = phoneticKey(m);
      if (mk[0] === k[0] && Math.abs(mk.length - k.length) <= 1 && levenshtein(mk, k) <= 1) return m;
    }
  }
  return t;
}

export function isNumberToken(t: string): boolean {
  return (
    /^\d+(\.\d+)?$/.test(t) ||
    t in UNITS ||
    HUNDRED.has(t) ||
    THOUSAND.has(t) ||
    LAKH.has(t) ||
    t in FRACTIONS ||
    PLUS_HALF.has(t) ||
    MINUS_QUARTER.has(t) ||
    PLUS_QUARTER.has(t)
  );
}

/**
 * Find all number expressions in a token list. Adjacent number tokens are
 * combined ("do sau pachas" -> 250). "k" alone is only a multiplier after a digit.
 */
export function findNumbers(rawTokens: string[]): NumberSpan[] {
  const tokens: string[] = [];
  rawTokens.forEach((t, i) => tokens.push(canonicalNumberWord(t, i > 0 ? tokens[i - 1] : null)));
  const spans: NumberSpan[] = [];
  let i = 0;
  while (i < tokens.length) {
    const t = tokens[i];
    const startsNumber = isNumberToken(t) && t !== "k" && t !== "so" && t !== "oka" && t !== "sat" && t !== "ara";
    // Ambiguous words that are also common non-number words: accept only when
    // followed by another number word / unit-like context.
    const ambiguousStart = (t === "so" || t === "oka" || t === "sat" || t === "ara") && i + 1 < tokens.length && isNumberToken(tokens[i + 1]);
    if (!startsNumber && !ambiguousStart) {
      i++;
      continue;
    }
    let total = 0;
    let current = 0;
    let modifier: null | "half" | "quarter" | "minusQuarter" = null;
    // What the previous token contributed: a multiplier (sau/hazaar), a tens word, or a plain value.
    let last: "none" | "mult" | "tens" | "value" = "none";
    let j = i;
    const canAddValue = (v: number) => last === "none" || last === "mult" || (last === "tens" && v < 10);
    while (j < tokens.length && isNumberToken(tokens[j])) {
      const w = tokens[j];
      if (w === "k" && last === "none") break;
      if (/^\d+(\.\d+)?$/.test(w)) {
        const v = parseFloat(w);
        if (!canAddValue(v)) break;
        current += v;
        last = v >= 20 && v < 100 && v % 10 === 0 ? "tens" : "value";
      } else if (w in UNITS) {
        let v = UNITS[w];
        if (!canAddValue(v)) break;
        if (modifier === "half") v += 0.5;
        if (modifier === "quarter") v += 0.25;
        if (modifier === "minusQuarter") v -= 0.25;
        modifier = null;
        current += v;
        last = v >= 20 && v % 10 === 0 ? "tens" : "value";
      } else if (w in FRACTIONS) {
        if (last === "value" || last === "tens") break;
        current += FRACTIONS[w];
        last = "value";
      } else if (PLUS_HALF.has(w) || PLUS_QUARTER.has(w) || MINUS_QUARTER.has(w)) {
        if (last === "value" || last === "tens") break;
        modifier = PLUS_HALF.has(w) ? "half" : PLUS_QUARTER.has(w) ? "quarter" : "minusQuarter";
      } else if (HUNDRED.has(w)) {
        if (w === "so" && last === "none") break;
        current = (current || 1) * 100;
        last = "mult";
      } else if (THOUSAND.has(w)) {
        total += (current || 1) * 1000;
        current = 0;
        last = "mult";
      } else if (LAKH.has(w)) {
        total += (current || 1) * 100000;
        current = 0;
        last = "mult";
      }
      j++;
    }
    if (j === i) {
      i++;
      continue;
    }
    const value = total + current;
    // A lone modifier ("saadhe") with no number is not a number.
    if (value > 0 || tokens.slice(i, j).some((w) => w === "0" || w === "zero")) {
      spans.push({ value: Math.round(value * 1000) / 1000, start: i, end: j });
    }
    i = j;
  }
  return spans;
}

/** Convenience: first number in a free-form string (already normalised tokens). */
export function firstNumber(tokens: string[]): number | null {
  const s = findNumbers(tokens);
  return s.length ? s[0].value : null;
}
