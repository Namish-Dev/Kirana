import type { ParseContext, ParseResult, Vocabulary } from "../types";
import { similarity } from "../text";
import { mockParse } from "./mockParser";
import { llmEnabled } from "./config";

export { mockParse, llmEnabled };

/** Snap LLM-returned names onto the vocabulary so the ledger never forks a customer. */
function reconcile(r: ParseResult, vocab: Vocabulary): ParseResult {
  const out = { ...r, items: r.items.map((i) => ({ ...i })) };
  if (out.party) {
    let best: { name: string; s: number } | null = null;
    for (const c of vocab.customers) {
      for (const form of [c.name, ...c.aliases]) {
        const s = similarity(out.party.replace(/\s+/g, ""), form.replace(/\s+/g, ""));
        if (!best || s > best.s) best = { name: c.name, s };
      }
    }
    if (best && best.s >= 0.85) out.party = best.name;
  }
  out.items = out.items.map((it) => {
    let best: { name: string; s: number } | null = null;
    for (const v of vocab.items) {
      for (const form of [v.name, ...v.aliases]) {
        const s = similarity(it.name.replace(/\s+/g, ""), form.replace(/\s+/g, ""));
        if (!best || s > best.s) best = { name: v.name, s };
      }
    }
    return best && best.s >= 0.8 ? { ...it, name: best.name } : it;
  });
  return out;
}

/**
 * Parse an utterance. Uses Claude when VITE_LLM_API_KEY is set, otherwise (or on
 * any failure / timeout / offline) the rule-based parser, so the demo always works.
 */
export async function parseUtterance(transcript: string, vocab: Vocabulary, ctx: ParseContext = {}): Promise<ParseResult> {
  if (llmEnabled()) {
    // Loaded lazily so the SDK is not in the bundle when no key is configured.
    const { llmParse } = await import("./llmParser");
    const r = await llmParse(transcript, vocab, ctx);
    if (r) return reconcile(r, vocab);
  }
  return mockParse(transcript, vocab, ctx);
}
