/**
 * Rule-based parser: transcript + shop vocabulary -> ParseResult (same JSON
 * contract as the LLM parser). Works offline and needs no API key, so the
 * demo always runs. Handles Hindi, Telugu, English and mixes of them in Roman,
 * Devanagari or Telugu script.
 */
import type { Intent, Lang, ParseContext, ParseResult, ParsedItem, Vocabulary } from "../types";
import { findNumbers, type NumberSpan } from "../numbers";
import { hasDevanagari, hasTelugu } from "../translit";
import { phoneticKey, similarity, titleCase, tokenize } from "../text";

// ---------------------------------------------------------------- keywords
const KW = {
  undo: ["undo", "cancel last", "last cancel", "pichla hatao", "pichli entry hatao", "galat entry", "galti ho gayi", "last entry delete", "delete last", "remove last", "last entry hatao", "aakhri entry hatao", "venakki", "chivari entry teeseyi", "teeseyi", "last wala hatao"],
  reminder: ["reminder", "remind", "yaad dilao", "yaad", "whatsapp", "message bhejo", "msg bhejo", "sms", "gurthu", "gurtu", "gurthu cheyyi", "message pampu", "sandesam"],
  summary: ["hisaab", "hisab", "hissab", "summary", "report", "aaj ki bikri", "aaj ka total", "din ka", "today total", "today sale", "today sales", "lekka", "lekkalu", "eeroju lekka", "ivala lekka", "total sale", "aaj ka", "eeroju", "ivala", "today"],
  credit: ["udhaar", "udhar", "udhaari", "udhari", "udaar", "udari", "credit", "khata", "khaate", "khate", "likh do", "likh lo", "likho", "likh", "baaki", "baki", "bakaya", "appu", "rasko", "raasuko", "raayi", "rayi", "rasuko"],
  payment: ["diye", "diya", "die", "dia", "diyaa", "de diye", "de diya", "de gaya", "de gaye", "de gayi", "jama", "paid", "pay kiya", "payment", "received", "mila", "mile", "wapas", "vapas", "chukaya", "lautaya", "ichadu", "icchadu", "ichindi", "icchindi", "icharu", "ichharu", "ichesadu", "ichesindi", "ichesaru", "kattadu", "kattindi", "kattaru", "kattesadu", "kattesindi", "kattesaru", "chellinchadu", "chellinchindi", "chellincharu", "jama chesadu", "jama chesindi", "returned", "gave", "lauta diya", "wapas kiya", "chuka diya", "chukaya", "chukayi", "chukai", "teerchadu", "teerchindi", "teercharu", "teerchesadu", "teerchesindi", "teerchesaru", "cleared", "settled"],
  balance: ["kitna", "kitne", "kitni", "entha", "enta", "enthaa", "how much", "balance", "dues", "outstanding", "bakaya kitna", "check"],
  sale: ["becha", "beche", "bechi", "bech", "bech diya", "bika", "bike", "biki", "sold", "sell", "sale", "cash", "nakad", "naqad", "ammanu", "ammaanu", "ammesa", "ammesanu", "ammina", "ammindi", "ammam", "kharida liya"],
  restock: ["aaya", "aya", "aaye", "aayi", "aa gaya", "aagaya", "jod", "jodo", "jodiye", "jod do", "add", "added", "restock", "refill", "purchase", "purchased", "bought", "kharida", "kharide", "maal aaya", "stock aaya", "vachindi", "vacchindi", "vachayi", "konnanu", "konna", "techanu", "teccha", "new stock", "stock in"],
  stock: ["stock", "bacha", "bachaa", "bache", "bachi", "left", "remaining", "undi", "unda", "maal", "kitna hai"],
};

// "Paid the dues / cleared the account" with no amount = settle the whole balance.
const SETTLE = {
  verb: ["chuka", "chukaya", "chukayi", "chukai", "chuka diya", "chukta", "chukti", "nipta", "nipta diya", "barabar", "baraabar", "saaf", "clear", "cleared", "clear kar diya", "settle", "settled", "teerchadu", "teerchindi", "teercharu", "teerchesadu", "teerchesindi", "teerchesaru", "teerchesi", "clear chesadu", "clear chesindi", "clear chesaru", "settle chesadu", "settle chesindi"],
  full: ["poora", "pura", "poore", "pure", "poori", "puri", "saara", "saare", "saari", "sab", "sabhi", "sara", "full", "fully", "all", "entire", "whole", "everything", "total", "motham", "mottham", "mothamu", "antha", "anta", "anni", "purthiga", "poorthiga", "purtiga", "poortiga", "purti"],
  dues: ["baaki", "baki", "bakaya", "udhaar", "udhar", "udhaari", "udhari", "appu", "dues", "due", "balance", "khata", "hisaab", "hisab", "lekka", "outstanding", "credit", "bill"],
};
// "Kitne logon ka baaki hai", "who owes me", "evariki baki undi": all customers with dues.
const DUES_LIST = {
  phrase: ["kaun kaun", "kis kis", "kitne log", "kitne logon", "kitne logo", "who owes", "who all", "how many people", "how many customers", "yet to pay", "not paid", "not yet paid", "pending dues", "pending payment", "pending payments", "dues list", "baaki list", "baki list", "udhaar list", "udhar list", "credit list", "evaru evaru", "enta mandi", "entha mandi", "evariki", "evaru ivvali", "nahi diya", "nahi diye", "ivvaledu"],
  who: ["kaun", "kis", "kiska", "kiske", "kinka", "log", "logon", "logo", "sab", "sabka", "sabke", "sabhi", "total", "who", "people", "customers", "everyone", "all", "list", "evaru", "evari", "mandi", "andariki", "andari", "motham", "mottham"],
  dues: ["baaki", "baki", "bakaya", "udhaar", "udhar", "appu", "dues", "due", "owe", "owes", "pending", "outstanding", "credit"],
};

/** Words that make a sentence a question ("poora baaki kitna hai?"), not a payment. */
const ASK = ["kitna", "kitne", "kitni", "entha", "enta", "enthaa", "how", "what", "kya", "enti", "check", "batao", "cheppu"];
/** Payment phrasing that beats a credit word: "Lakshmi ne 200 baaki diye", "200 baki ichindi". */
const STRONG_PAY = ["ne", "paid", "returned", "cleared", "settled", "received", "jama", "mila", "mile", "wapas", "vapas", "chukaya", "lautaya", "ichadu", "icchadu", "ichindi", "icchindi", "icharu", "ichharu", "ichesadu", "ichesindi", "ichesaru", "kattadu", "kattindi", "kattaru", "kattesadu", "kattesindi", "kattesaru", "chellinchadu", "chellinchindi", "teerchadu", "teerchindi", "teercharu"];

/** Telugu case endings fused onto a name: లక్ష్మికి -> lakshmiki, సురేష్ గారికి -> sureshgaariki. */
function stripCase(t: string): string {
  const m = t.match(/^(.{3,}?)(gaariki|gariki|gaaru|garu|daggara|nunchi|ki|ku|ko|ni|tho|ke)$/);
  return m ? m[1] : t;
}

const POSTPOSITIONS = new Set(["ko", "ka", "ki", "ke", "ne", "se", "ku", "kii", "daggara", "nunchi", "garu", "ji", "bhai"]);
const STOP = new Set([
  "hai", "hain", "tha", "the", "aur", "and", "ka", "ki", "ko", "ke", "ne", "se", "mein", "me", "main", "the", "is", "of", "to",
  "for", "a", "an", "rs", "rupaye", "rupay", "rupees", "rupee", "rupaya", "rupayalu", "rupayi", "rupai", "inr", "please", "ji", "bhai",
  "sir", "aaj", "today", "abhi", "now", "naya", "new", "total", "kya", "karo", "kar", "do", "dena", "lena", "hua", "ho", "gaya", "ga",
  "undi", "cheyyi", "chey", "andi", "ra", "le", "lo", "bhejo", "bhej", "send", "pampu", "pampandi", "ok", "okay", "haan", "nahi",
  "yes", "no", "ek", "entry", "customer", "garu", "amma", "ayya", "anna", "akka", "wala", "wali", "vala", "kilo", "kg",
]);

const CURRENCY = new Set(["rs", "rupaye", "rupay", "rupees", "rupee", "rupaya", "rupayalu", "rupayi", "rupai", "inr", "takka"]);

const UNIT_WORDS: Record<string, { unit: string; factor: number }> = {};
const unit = (u: string, factor: number, ...w: string[]) => w.forEach((x) => (UNIT_WORDS[x] = { unit: u, factor }));
unit("kg", 1, "kg", "kgs", "kilo", "kilos", "kila", "kilogram", "kilograms", "kelo", "kiloa", "kejee");
unit("kg", 1, "seru", "ser", "seer"); // local measure, treated as ~1 kg
unit("kg", 0.001, "g", "gm", "gms", "gram", "grams", "gramulu");
unit("litre", 1, "l", "lt", "ltr", "ltrs", "litre", "liter", "litres", "liters", "leetar", "litar", "leeter");
unit("litre", 0.001, "ml");
unit("packet", 1, "packet", "packets", "pkt", "pkts", "paket", "pack", "packs", "pottam", "dabba", "box");
unit("piece", 1, "piece", "pieces", "pcs", "pc", "nag");
unit("piece", 12, "dozen", "darjan");

// Words that make a following "do" mean "give/please" rather than 2.
const DO_VERBS = new Set(["likh", "de", "kar", "bhej", "rakh", "jod", "hata", "mita", "bata", "dikha", "chadha", "le", "bol", "suna", "nikal", "chala", "kat", "cancel", "delete"]);

// ---------------------------------------------------------------- helpers
type Span = { start: number; end: number };

function phraseKeys(list: string[]): string[][] {
  return list.map((p) => p.split(" ").map(phoneticKey));
}
const KW_KEYS = Object.fromEntries(Object.entries(KW).map(([k, v]) => [k, phraseKeys(v)])) as Record<keyof typeof KW, string[][]>;

/** Token spans where any phrase of a keyword list occurs (phonetic exact match). */
function findPhrases(keys: string[], phrases: string[][]): Span[] {
  const spans: Span[] = [];
  for (const ph of phrases) {
    for (let i = 0; i + ph.length <= keys.length; i++) {
      if (ph.every((p, k) => keys[i + k] === p)) spans.push({ start: i, end: i + ph.length });
    }
  }
  return spans;
}

const has = (keys: string[], kw: keyof typeof KW) => findPhrases(keys, KW_KEYS[kw]).length > 0;

const DUES_LIST_KEYS = { phrase: phraseKeys(DUES_LIST.phrase), who: phraseKeys(DUES_LIST.who), dues: phraseKeys(DUES_LIST.dues) };
const SETTLE_KEYS = { verb: phraseKeys(SETTLE.verb), full: phraseKeys(SETTLE.full), dues: phraseKeys(SETTLE.dues) };
const ASK_KEYS = phraseKeys(ASK);
const STRONG_PAY_KEYS = phraseKeys(STRONG_PAY);

/** "poora / full / motham" etc. in a short answer such as the reply to "Kitne rupaye?". */
export function mentionsFullAmount(text: string): boolean {
  const keys = tokenize(text).map(phoneticKey);
  return findPhrases(keys, SETTLE_KEYS.full).length > 0 || findPhrases(keys, SETTLE_KEYS.verb).length > 0 || findPhrases(keys, SETTLE_KEYS.dues).length > 0;
}

export function detectLanguage(raw: string, tokens: string[], fallback: Lang = "hi"): Lang {
  if (hasTelugu(raw)) return "te";
  if (hasDevanagari(raw)) return "hi";
  const TE = ["ku", "ichadu", "icchadu", "ichindi", "entha", "enta", "undi", "vandalu", "vandala", "vanda", "rendu", "cheyyi", "pampu", "lekka", "eeroju", "ivala", "ammanu", "vachindi", "garu", "kavali", "ivvu", "rasko", "appu", "biyyam", "panchadara", "nune", "pappu", "kattadu", "avunu", "kaadu", "okati", "moodu", "aidu", "padi", "veyyi", "rupayalu", "gurthu", "baki", "daggara", "andi", "amma"];
  const HI = ["ko", "ka", "ke", "ne", "hai", "hain", "kitna", "kitne", "udhaar", "udhar", "diye", "diya", "bhejo", "aaj", "hisaab", "hisab", "becha", "aaya", "baaki", "likh", "do", "sau", "rupaye", "chawal", "cheeni", "tel", "jama", "mila", "yaad", "haan", "nahi", "bacha", "kar", "mein", "hazaar", "dedh", "paanch", "teen", "char"];
  const EN = ["sold", "sell", "reminder", "send", "today", "summary", "credit", "paid", "payment", "balance", "stock", "how", "much", "rupees", "hundred", "thousand", "the", "to", "is", "of", "add", "added", "bought", "received", "left", "report", "undo", "cancel", "last", "please", "rice", "sugar", "oil"];
  const score = (list: string[]) => tokens.filter((t) => list.includes(t)).length;
  const te = score(TE), hi = score(HI), en = score(EN);
  if (te === 0 && hi === 0 && en === 0) return fallback;
  if (te > hi && te >= en) return "te";
  if (hi >= te && hi >= en && hi > 0) return "hi";
  if (en > hi && en > te) return "en";
  return fallback;
}

interface ItemMatch extends Span {
  name: string;
  unit: string;
  spoken: string;
  known: boolean;
}

function matchItems(tokens: string[], keys: string[], vocab: Vocabulary, taken: boolean[], keywordIdx: Set<number>): ItemMatch[] {
  const candidates: (ItemMatch & { score: number })[] = [];
  for (const item of vocab.items) {
    const forms = [item.name, ...item.aliases];
    for (const form of forms) {
      const fk = form.toLowerCase().split(/\s+/).map(phoneticKey);
      for (let i = 0; i + fk.length <= tokens.length; i++) {
        let ok = true;
        let score = 0;
        for (let k = 0; k < fk.length; k++) {
          const t = keys[i + k];
          if (t === fk[k]) score += 1;
          else if (fk[k].length >= 4 && !keywordIdx.has(i + k) && similarity(tokens[i + k], form.split(/\s+/)[k]) >= 0.75) score += 0.8;
          else {
            ok = false;
            break;
          }
        }
        if (ok) candidates.push({ start: i, end: i + fk.length, name: item.name, unit: item.unit, spoken: tokens.slice(i, i + fk.length).join(" "), known: true, score: score + fk.length * 0.01 });
      }
    }
  }
  // Longest / best first, no overlaps.
  candidates.sort((a, b) => b.end - b.start - (a.end - a.start) || b.score - a.score);
  const out: ItemMatch[] = [];
  for (const c of candidates) {
    let free = true;
    for (let k = c.start; k < c.end; k++) if (taken[k]) free = false;
    if (!free || out.some((o) => o.name === c.name)) continue;
    for (let k = c.start; k < c.end; k++) taken[k] = true;
    out.push(c);
  }
  return out.sort((a, b) => a.start - b.start);
}

interface PartyMatch {
  party: string | null;
  candidates: string[];
  spoken: string | null;
  isNew: boolean;
  span: Span | null;
}

function matchParty(tokens: string[], vocab: Vocabulary, taken: boolean[], ctx: ParseContext): PartyMatch {
  type Hit = { name: string; score: number; span: Span; full: boolean };
  const hits: Hit[] = [];
  for (const c of vocab.customers) {
    const forms = [c.name, ...c.aliases];
    for (const form of forms) {
      const parts = form.toLowerCase().split(/\s+/);
      const isAlias = form !== c.name;
      // Full-form match (all words)
      for (let i = 0; i + parts.length <= tokens.length; i++) {
        let s = 0;
        let ok = true;
        for (let k = 0; k < parts.length; k++) {
          if (taken[i + k]) { ok = false; break; }
          const sim = Math.max(similarity(tokens[i + k], parts[k]), k === parts.length - 1 ? similarity(stripCase(tokens[i + k]), parts[k]) : 0);
          if (sim < 0.75) { ok = false; break; }
          s += sim;
        }
        if (ok) hits.push({ name: c.name, score: s / parts.length + parts.length * 0.1, span: { start: i, end: i + parts.length }, full: parts.length > 1 || isAlias || c.name.split(" ").length === 1 });
      }
      // First-name only match for multi-word names ("Ramesh" -> Ramesh Kumar / Ramesh Naidu)
      if (parts.length > 1 && !isAlias) {
        for (let i = 0; i < tokens.length; i++) {
          if (taken[i]) continue;
          const sim = Math.max(similarity(tokens[i], parts[0]), similarity(stripCase(tokens[i]), parts[0]));
          if (sim >= 0.8) hits.push({ name: c.name, score: sim, span: { start: i, end: i + 1 }, full: false });
        }
      }
    }
  }
  if (hits.length) {
    hits.sort((a, b) => b.score - a.score);
    const best = hits[0];
    const fullHits = hits.filter((h) => h.full && h.span.end - h.span.start > 1 && h.score >= best.score - 0.05);
    if (fullHits.length && fullHits[0].name === best.name) {
      return { party: best.name, candidates: [best.name], spoken: tokens.slice(best.span.start, best.span.end).join(" "), isNew: false, span: best.span };
    }
    // Every customer whose hit is as good as the best one on the same span.
    const tied = Array.from(new Set(hits.filter((h) => h.score >= best.score - 0.1 && h.span.start === best.span.start).map((h) => h.name)));
    const spoken = tokens.slice(best.span.start, best.span.end).join(" ");
    if (tied.length === 1) return { party: tied[0], candidates: tied, spoken, isNew: false, span: best.span };
    if (ctx.lastParty && tied.includes(ctx.lastParty)) return { party: ctx.lastParty, candidates: tied, spoken, isNew: false, span: best.span };
    return { party: null, candidates: tied, spoken, isNew: false, span: best.span };
  }
  return { party: null, candidates: [], spoken: null, isNew: false, span: null };
}

/** A name nobody knows yet: unknown word(s) right before ko/ka/ki/ne/ku. */
function guessNewParty(tokens: string[], taken: boolean[], keywordIdx: Set<number>): PartyMatch {
  for (let i = 1; i < tokens.length; i++) {
    if (!POSTPOSITIONS.has(tokens[i])) continue;
    const isFree = (k: number) => k >= 0 && !taken[k] && !keywordIdx.has(k) && !STOP.has(tokens[k]) && /^[a-z]{3,}$/.test(tokens[k]);
    if (!isFree(i - 1)) continue;
    let start = i - 1;
    if (isFree(i - 2)) start = i - 2;
    const words = tokens.slice(start, i);
    return { party: titleCase(words.join(" ")), candidates: [], spoken: words.join(" "), isNew: true, span: { start, end: i } };
  }
  return { party: null, candidates: [], spoken: null, isNew: false, span: null };
}

// ---------------------------------------------------------------- main
export function mockParse(transcript: string, vocab: Vocabulary, ctx: ParseContext = {}): ParseResult {
  const tokens = tokenize(transcript);
  const keys = tokens.map(phoneticKey);
  const lang = detectLanguage(transcript, tokens, ctx.uiLang ?? "hi");

  const base: ParseResult = {
    intent: "unknown", party: null, items: [], amount: null, language_detected: lang, confidence: 0.2,
    needs_clarification: false, party_candidates: [], clarification_question: null, spoken_party: null, spoken_items: [], missing: null, source: "mock",
  };
  if (!tokens.length) return base;

  // Neutralise number-words that are really verbs/postpositions ("likh do", "ke saath").
  const numTokens = tokens.map((t, i) => {
    const prev = tokens[i - 1];
    if (t === "do" && prev && DO_VERBS.has(prev)) return "_";
    if ((t === "saath" || t === "sath") && prev && ["ke", "ki", "ka"].includes(prev)) return "_";
    if (t === "ek" && tokens[i + 1] === "entry") return "_";
    return t;
  });

  // Keyword positions (so they are never mistaken for names).
  const keywordIdx = new Set<number>();
  for (const kw of Object.keys(KW) as (keyof typeof KW)[]) {
    for (const sp of findPhrases(keys, KW_KEYS[kw])) for (let k = sp.start; k < sp.end; k++) keywordIdx.add(k);
  }

  const taken = tokens.map(() => false);
  const numbers: NumberSpan[] = findNumbers(numTokens);
  for (const n of numbers) for (let k = n.start; k < n.end; k++) taken[k] = true;
  tokens.forEach((t, i) => {
    if (UNIT_WORDS[t] || CURRENCY.has(t)) taken[i] = true;
  });

  const items = matchItems(tokens, keys, vocab, taken, keywordIdx);
  // Names may not sit on keyword tokens.
  const nameTaken = taken.map((t, i) => t || keywordIdx.has(i));
  let party = matchParty(tokens, vocab, nameTaken, ctx);
  if (party.span) for (let k = party.span.start; k < party.span.end; k++) taken[k] = true;

  // Unknown item word right after a unit ("2 kg besan").
  const unknownItems: ItemMatch[] = [];
  tokens.forEach((t, i) => {
    if (!UNIT_WORDS[t]) return;
    const nxt = tokens[i + 1];
    if (nxt && !taken[i + 1] && !keywordIdx.has(i + 1) && !STOP.has(nxt) && !POSTPOSITIONS.has(nxt) && /^[a-z]{3,}$/.test(nxt) && !items.some((it) => it.start === i + 1)) {
      unknownItems.push({ start: i + 1, end: i + 2, name: nxt, unit: UNIT_WORDS[t].unit, spoken: nxt, known: false });
      taken[i + 1] = true;
    }
  });
  const allItems = [...items, ...unknownItems].sort((a, b) => a.start - b.start);

  // ---- assign numbers: quantity (next to a unit or item) vs amount (next to rupees)
  const parsedItems: (ParsedItem & { hasQty: boolean; known: boolean; spoken: string })[] = allItems.map((it) => ({ name: it.name, qty: 0, unit: it.unit, hasQty: false, known: it.known, spoken: it.spoken }));
  let amount: number | null = null;
  const leftovers: NumberSpan[] = [];
  for (const n of numbers) {
    const after = tokens[n.end];
    const before = tokens[n.start - 1];
    if (CURRENCY.has(after ?? "") || CURRENCY.has(before ?? "")) {
      amount = (amount ?? 0) + n.value;
      continue;
    }
    const u = after ? UNIT_WORDS[after] : undefined;
    // Item that this quantity belongs to: right after (unit) or right before.
    const idxAfter = allItems.findIndex((it) => it.start === n.end + (u ? 1 : 0) || it.start === n.end + (u ? 2 : 1));
    const idxBefore = allItems.findIndex((it) => it.end === n.start || it.end === n.start - 1);
    const target = idxAfter >= 0 && !parsedItems[idxAfter].hasQty ? idxAfter : idxBefore >= 0 && !parsedItems[idxBefore].hasQty ? idxBefore : -1;
    if (u || (target >= 0 && allItems[target].start === n.end)) {
      if (target >= 0) {
        const p = parsedItems[target];
        p.qty = n.value * (u?.factor ?? 1);
        if (u && u.unit !== p.unit && !(u.unit === "kg" && p.unit === "litre")) p.unit = u.unit;
        p.hasQty = true;
      } else if (u) {
        leftovers.push({ ...n, value: n.value * u.factor });
      }
      continue;
    }
    leftovers.push(n);
  }

  // ---- bill split: "200 kurkure aur 100 udhaar", "500 ka saaman, 300 diye", "200 diye 100 baaki"
  // One number is the bill, one is the credit part and/or the part paid now.
  let billTotal: number | null = null;
  let billCredit: number | null = null;
  {
    const money = numbers.filter((n) => !UNIT_WORDS[tokens[n.end] ?? ""] && !UNIT_WORDS[tokens[n.start - 1] ?? ""]);
    const creditSpans = findPhrases(keys, KW_KEYS.credit);
    const paySpans = findPhrases(keys, KW_KEYS.payment);
    if (money.length >= 2 && money.length <= 3 && (creditSpans.length || paySpans.length)) {
      // A keyword belongs to the number it follows, never across another number ("200 diye 100 baaki").
      const nextStart = (n: NumberSpan) => numbers.find((m) => m.start >= n.end)?.start ?? tokens.length;
      const after = (n: NumberSpan, spans: Span[]) => spans.some((s) => s.start >= n.end && s.start - n.end <= 2 && s.start < nextStart(n));
      const before = (n: NumberSpan, spans: Span[]) => spans.some((s) => s.end === n.start);
      const tag = (n: NumberSpan) =>
        after(n, creditSpans) ? "credit" : after(n, paySpans) ? "paid" : before(n, creditSpans) ? "credit" : before(n, paySpans) ? "paid" : "total";
      const tagged = money.map((n) => ({ v: n.value, t: tag(n) }));
      const one = (t: string) => {
        const xs = tagged.filter((x) => x.t === t);
        return xs.length === 1 ? xs[0].v : xs.length ? NaN : null;
      };
      const total = one("total"), cr = one("credit"), paid = one("paid");
      if (![total, cr, paid].some((x) => Number.isNaN(x))) {
        let T: number | null = null, C: number | null = null;
        if (total !== null && cr !== null) { T = total; C = cr; }
        else if (total !== null && paid !== null) { T = total; C = total - paid; }
        else if (paid !== null && cr !== null) { T = paid + cr; C = cr; }
        if (T !== null && C !== null && C > 0 && C < T) {
          billTotal = T;
          billCredit = C;
        }
      }
    }
  }

  // ---- intent
  const hasParty = !!party.party || party.candidates.length > 0;
  const hasItems = parsedItems.length > 0;
  const anyQty = parsedItems.some((p) => p.hasQty);
  let intent: Intent = "unknown";
  let confidence = 0.9;

  const credit = has(keys, "credit");
  const payment = has(keys, "payment");
  const question = has(keys, "balance");
  const isUndo = has(keys, "undo") || (/(^| )(cancel|hatao|mitao|delete|remove)( |$)/.test(tokens.join(" ")) && /(^| )(last|pichla|pichli|aakhri|chivari)( |$)/.test(tokens.join(" ")));

  const settleSaid = findPhrases(keys, SETTLE_KEYS.verb).length > 0;
  const fullSaid = findPhrases(keys, SETTLE_KEYS.full).length > 0;
  const duesSaid = findPhrases(keys, SETTLE_KEYS.dues).length > 0;
  const asking = findPhrases(keys, ASK_KEYS).length > 0;
  const toThem = tokens.includes("ko") && !tokens.includes("ne"); // "Ramesh ko ... diya" = gave on credit
  // "Lakshmi ne baaki de diya", "Lakshmi paid her dues", "లక్ష్మి బాకీ కట్టింది", "Suresh ne poora hisaab chuka diya"
  const settle = hasParty && !numbers.length && !asking && !toThem && (settleSaid || (fullSaid && (payment || duesSaid)) || (payment && duesSaid));
  const strongPay = findPhrases(keys, STRONG_PAY_KEYS).length > 0 && !toThem;

  const listPhrase = findPhrases(keys, DUES_LIST_KEYS.phrase).length > 0;
  const listWho = findPhrases(keys, DUES_LIST_KEYS.who).length > 0;
  const listDues = findPhrases(keys, DUES_LIST_KEYS.dues).length > 0;
  const duesList = !hasParty && !numbers.length && !hasItems && (listPhrase || (listWho && listDues));

  if (isUndo) intent = "undo";
  else if (billTotal !== null) intent = "add_credit";
  else if (duesList) intent = "list_dues";
  else if (settle) intent = "record_payment";
  else if (has(keys, "reminder")) intent = "send_reminder";
  else if (has(keys, "summary") && !(credit && hasParty && numbers.length) && !(payment && hasParty)) intent = "daily_summary";
  else if (hasParty && question && !numbers.length) intent = "check_balance";
  else if (hasParty && payment && strongPay && numbers.length) intent = "record_payment";
  else if (hasParty && credit && (numbers.length || hasItems)) intent = "add_credit";
  else if (hasParty && payment && numbers.length) intent = "record_payment";
  else if (hasParty && payment && !asking && !toThem) intent = "record_payment"; // "Lakshmi ne paise diye": ask how much
  else if (hasItems && has(keys, "restock") && (anyQty || leftovers.length)) intent = "restock";
  else if (has(keys, "sale") && (hasItems || leftovers.length || amount !== null)) intent = "cash_sale";
  else if (hasItems && (has(keys, "stock") || question) && !anyQty) intent = "check_stock";
  else if (hasParty && credit) {
    intent = "check_balance"; // "Ramesh baaki?"
    confidence = 0.75;
  } else if (hasParty && (amount !== null || leftovers.length)) {
    intent = "add_credit"; // "Ramesh 200" - most common shop shorthand, but ask
    confidence = 0.55;
  } else if (hasItems && anyQty) {
    intent = "cash_sale";
    confidence = 0.55;
  } else if (hasItems && !anyQty) {
    intent = "check_stock";
    confidence = 0.65;
  }

  // New customer name (only for intents that take a party).
  const needsParty = ["add_credit", "record_payment", "check_balance", "send_reminder"].includes(intent);
  if (!hasParty && (needsParty || intent === "unknown")) {
    const guess = guessNewParty(tokens, taken, keywordIdx);
    if (guess.party) {
      party = guess;
      if (intent === "unknown" && credit && numbers.length) intent = "add_credit";
      if (intent === "unknown" && payment && numbers.length) intent = "record_payment";
    }
  }

  if (billTotal !== null) {
    // The numbers were rupees, not quantities ("200 kurkure" = kurkure worth 200); items are just description.
    amount = billCredit;
    parsedItems.length = 0;
    leftovers.length = 0;
  }

  // Remaining numbers: an amount for money intents, a quantity for stock intents.
  if (["add_credit", "record_payment", "cash_sale"].includes(intent) && amount === null && leftovers.length) {
    const qtyless = parsedItems.find((p) => !p.hasQty);
    if (intent === "cash_sale" && qtyless && leftovers.length === 1 && !anyQty) {
      qtyless.qty = leftovers[0].value;
      qtyless.hasQty = true;
    } else amount = leftovers[leftovers.length - 1].value;
  }
  if (intent === "restock" && leftovers.length) {
    const qtyless = parsedItems.find((p) => !p.hasQty);
    if (qtyless) {
      qtyless.qty = leftovers[0].value;
      qtyless.hasQty = true;
    }
  }
  // An item said without a number in a sale/restock/credit means 1 unit only for packets.
  for (const p of parsedItems) {
    if (!p.hasQty && ["cash_sale", "restock", "add_credit"].includes(intent) && p.unit === "packet" && intent !== "add_credit") {
      p.qty = 1;
      p.hasQty = true;
      confidence = Math.min(confidence, 0.7);
    }
  }

  // ---- completeness / clarification
  let missing: ParseResult["missing"] = null;
  let needs = false;
  const ambiguous = !party.party && party.candidates.length > 1;
  if (ambiguous && needsParty) {
    needs = true;
    missing = "party";
  }
  if (needsParty && !party.party && !ambiguous) {
    needs = true;
    missing = "party";
    confidence = Math.min(confidence, 0.6);
  }
  if (intent === "add_credit" && amount === null && !parsedItems.some((p) => p.hasQty)) { needs = true; missing = missing ?? "amount"; }
  if (intent === "record_payment" && amount === null && !settle) { needs = true; missing = missing ?? "amount"; }
  if ((intent === "cash_sale" || intent === "restock") && !hasItems && amount === null) { needs = true; missing = missing ?? "item"; }
  if ((intent === "cash_sale" || intent === "restock") && hasItems && parsedItems.some((p) => !p.hasQty)) { needs = true; missing = missing ?? "qty"; }
  if (parsedItems.some((p) => !p.known) && ["cash_sale", "restock", "check_stock", "add_credit"].includes(intent)) {
    needs = true;
    missing = missing ?? "item";
    confidence = Math.min(confidence, 0.65);
  }
  if (party.isNew) confidence = Math.min(confidence, 0.8);
  if (intent === "unknown") confidence = 0.2;

  const outItems: ParsedItem[] = parsedItems
    .map((p) => ({ name: p.name, qty: p.qty, unit: p.unit }));

  return {
    ...base,
    intent,
    party: needsParty || party.party ? party.party : null,
    items: ["check_balance", "send_reminder", "daily_summary", "list_dues", "undo", "record_payment"].includes(intent) ? [] : outItems,
    amount: ["check_balance", "check_stock", "send_reminder", "daily_summary", "list_dues", "undo", "restock"].includes(intent) ? null : amount,
    confidence: Math.round(confidence * 100) / 100,
    needs_clarification: needs,
    party_candidates: party.candidates,
    spoken_party: party.spoken,
    spoken_items: parsedItems.map((p) => p.spoken),
    missing,
    settle: intent === "record_payment" && settle,
    bill_total: intent === "add_credit" ? billTotal : null,
  };
}
