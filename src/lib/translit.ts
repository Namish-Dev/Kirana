/**
 * Tiny Devanagari / Telugu -> Latin transliterator.
 *
 * Chrome's hi-IN recogniser returns Devanagari ("रमेश को 200 उधार") and te-IN
 * returns Telugu script ("రమేష్ కి రెండు వందలు"). Everything downstream
 * (keyword spotting, number words, fuzzy name matching) works on lowercase
 * Latin text, so we romanise first. It is deliberately simple: good enough for
 * matching, not for display.
 */

const DEVA_CONS: Record<string, string> = {
  क: "k", ख: "kh", ग: "g", घ: "gh", ङ: "n", च: "ch", छ: "chh", ज: "j", झ: "jh", ञ: "n",
  ट: "t", ठ: "th", ड: "d", ढ: "dh", ण: "n", त: "t", थ: "th", द: "d", ध: "dh", न: "n",
  प: "p", फ: "ph", ब: "b", भ: "bh", म: "m", य: "y", र: "r", ल: "l", व: "v", श: "sh",
  ष: "sh", स: "s", ह: "h", ळ: "l",
  // precomposed nukta forms
  क़: "k", ख़: "kh", ग़: "g", ज़: "z", ड़: "r", ढ़: "rh", फ़: "f", य़: "y",
};
const DEVA_NUKTA: Record<string, string> = { j: "z", d: "r", dh: "rh", ph: "f", k: "k", kh: "kh", g: "g" };
const DEVA_VOWELS: Record<string, string> = {
  अ: "a", आ: "aa", इ: "i", ई: "ee", उ: "u", ऊ: "oo", ऋ: "ri", ए: "e", ऐ: "ai", ओ: "o", औ: "au", ऑ: "o", ऍ: "e",
};
const DEVA_MATRAS: Record<string, string> = {
  "ा": "aa", "ि": "i", "ी": "ee", "ु": "u", "ू": "oo", "ृ": "ri", "े": "e", "ै": "ai", "ो": "o", "ौ": "au", "ॅ": "e", "ॉ": "o",
};

const TEL_CONS: Record<string, string> = {
  క: "k", ఖ: "kh", గ: "g", ఘ: "gh", ఙ: "n", చ: "ch", ఛ: "chh", జ: "j", ఝ: "jh", ఞ: "n",
  ట: "t", ఠ: "th", డ: "d", ఢ: "dh", ణ: "n", త: "t", థ: "th", ద: "d", ధ: "dh", న: "n",
  ప: "p", ఫ: "ph", బ: "b", భ: "bh", మ: "m", య: "y", ర: "r", ఱ: "r", ల: "l", ళ: "l",
  వ: "v", శ: "sh", ష: "sh", స: "s", హ: "h",
};
const TEL_VOWELS: Record<string, string> = {
  అ: "a", ఆ: "aa", ఇ: "i", ఈ: "ee", ఉ: "u", ఊ: "oo", ఋ: "ru", ఎ: "e", ఏ: "e", ఐ: "ai", ఒ: "o", ఓ: "o", ఔ: "au",
};
const TEL_MATRAS: Record<string, string> = {
  "ా": "aa", "ి": "i", "ీ": "ee", "ు": "u", "ూ": "oo", "ృ": "ru", "ె": "e", "ే": "e", "ై": "ai", "ొ": "o", "ో": "o", "ౌ": "au",
};

const VIRAMA = new Set(["्", "్"]);
const ANUSVARA = new Set(["ं", "ँ", "ం", "ఁ"]);
const VISARGA = new Set(["ः", "ః"]);
const NUKTA = "़";
const SCHWA = "\u0001";

const DIGITS: Record<string, string> = {};
"०१२३४५६७८९".split("").forEach((d, i) => (DIGITS[d] = String(i)));
"౦౧౨౩౪౫౬౭౮౯".split("").forEach((d, i) => (DIGITS[d] = String(i)));

export function hasDevanagari(s: string): boolean {
  return /[ऀ-ॿ]/.test(s);
}
export function hasTelugu(s: string): boolean {
  return /[ఀ-౿]/.test(s);
}

function translitWord(word: string, script: "deva" | "tel"): string {
  const cons = script === "deva" ? DEVA_CONS : TEL_CONS;
  const vowels = script === "deva" ? DEVA_VOWELS : TEL_VOWELS;
  const matras = script === "deva" ? DEVA_MATRAS : TEL_MATRAS;
  const chars = Array.from(word.normalize("NFC"));
  let out = "";
  // pending inherent vowel after a consonant
  let pendingA = false;
  for (let i = 0; i < chars.length; i++) {
    const c = chars[i];
    if (cons[c] !== undefined) {
      if (pendingA) out += SCHWA;
      let latin = cons[c];
      if (chars[i + 1] === NUKTA) {
        latin = DEVA_NUKTA[latin] ?? latin;
        i++;
      }
      out += latin;
      pendingA = true;
    } else if (matras[c] !== undefined) {
      out += matras[c];
      pendingA = false;
    } else if (VIRAMA.has(c)) {
      pendingA = false;
    } else if (ANUSVARA.has(c)) {
      if (pendingA) out += SCHWA;
      pendingA = false;
      const next = chars[i + 1];
      const nextLatin = next ? cons[next] : undefined;
      out += nextLatin && /^[pbm]/.test(nextLatin) ? "m" : nextLatin ? "n" : script === "tel" ? "m" : "n";
    } else if (VISARGA.has(c)) {
      if (pendingA) out += SCHWA;
      pendingA = false;
      out += "h";
    } else if (vowels[c] !== undefined) {
      if (pendingA) out += SCHWA;
      pendingA = false;
      out += vowels[c];
    } else if (DIGITS[c] !== undefined) {
      if (pendingA) out += SCHWA;
      pendingA = false;
      out += DIGITS[c];
    } else if (c === NUKTA) {
      // stray nukta, ignore
    } else {
      if (pendingA) out += SCHWA;
      pendingA = false;
      out += c;
    }
  }
  if (pendingA) out += SCHWA;
  // Telugu keeps every inherent vowel (వంద -> vanda). Long e/o are written e/o, as
  // Telugu speakers type them (లేదు -> ledu, సురేష్ -> suresh), so they match keywords.
  if (script === "tel") return out.split(SCHWA).join("a");
  // Hindi drops the final one (राम -> raam) and medial ones in V C _ C V (नायडू -> naaydoo).
  out = out.replace(new RegExp(SCHWA + "$"), "");
  const parts = out.split(SCHWA);
  let res = parts[0];
  for (let k = 1; k < parts.length; k++) {
    const before = res;
    const after = parts[k];
    const prevHasVowel = /[aeiou][^aeiou]+$/.test(before);
    const nextHasVowel = /^[^aeiou]+[aeiou]/.test(after);
    const deletedPrev = res.endsWith("\u0002");
    if (prevHasVowel && nextHasVowel && !deletedPrev && k > 0) res = before + "\u0002" + after;
    else res = before.replace(/\u0002$/, "") + "a" + after;
  }
  return res.replace(/\u0002/g, "");
}

/** Romanise any Devanagari / Telugu runs inside a string; Latin text passes through. */
export function romanize(text: string): string {
  return text.replace(/[ऀ-ॿఀ-౿]+/g, (run) =>
    translitWord(run, hasTelugu(run) ? "tel" : "deva"),
  );
}
