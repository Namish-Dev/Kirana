import { romanize } from "./translit";

/** Lowercase, romanise Indic scripts, strip punctuation, split ₹200 / 200rs / 10kg. */
export function normalizeText(raw: string): string {
  let s = romanize(raw).toLowerCase();
  s = s.replace(/₹\s*/g, " rs ");
  s = s.replace(/(\d),(?=\d{2,3}\b)/g, "$1"); // 4,200 -> 4200, 1,00,000 -> 100000
  s = s.replace(/(\d),(?=\d{2,3}\b)/g, "$1");
  s = s.replace(/(\d)([a-z])/g, "$1 $2"); // 10kg -> 10 kg
  s = s.replace(/([a-z])(\d)/g, "$1 $2");
  s = s.replace(/[^a-z0-9.\s]/g, " ");
  s = s.replace(/(?<!\d)\.|\.(?!\d)/g, " ");
  return s.replace(/\s+/g, " ").trim();
}

export function tokenize(raw: string): string[] {
  const n = normalizeText(raw);
  return n ? n.split(" ") : [];
}

/**
 * Phonetic key for fuzzy matching across romanisation styles:
 * "Ramesh" / "ramesh" / "rameš" / "rames", "chaawal" / "chaval", "cheeni" / "chini".
 */
export function phoneticKey(word: string): string {
  let w = word.toLowerCase().replace(/[^a-z]/g, "");
  w = w
    .replace(/ee|ii/g, "i")
    .replace(/oo|uu/g, "u")
    .replace(/aa/g, "a")
    .replace(/w/g, "v")
    .replace(/z/g, "j")
    .replace(/ph/g, "f")
    .replace(/q/g, "k")
    .replace(/sh/g, "s")
    .replace(/([bcdgjklmnprstvy])h/g, "$1") // aspirates: dh -> d, chh -> c
    .replace(/(.)\1+/g, "$1") // doubled letters
    .replace(/ayu/g, "ai"); // Telugu "nayudu" / "rayudu" = "naidu" / "raidu"
  return w;
}

export function levenshtein(a: string, b: string): number {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    for (let j = 1; j <= b.length; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    prev = cur;
  }
  return prev[b.length];
}

/** 0..1 similarity on phonetic keys. */
export function similarity(a: string, b: string): number {
  const ka = phoneticKey(a);
  const kb = phoneticKey(b);
  if (!ka || !kb) return 0;
  if (ka === kb) return 1;
  const d = levenshtein(ka, kb);
  return 1 - d / Math.max(ka.length, kb.length);
}

export function titleCase(s: string): string {
  return s.replace(/\b[a-z]/g, (c) => c.toUpperCase());
}

/** Indian digit grouping: 120000 -> 1,20,000 */
export function formatINR(n: number): string {
  const rounded = Math.round(n * 100) / 100;
  return rounded.toLocaleString("en-IN", { maximumFractionDigits: 2 });
}
