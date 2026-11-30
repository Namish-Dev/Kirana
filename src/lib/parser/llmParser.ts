/**
 * LLM parser (only used when VITE_LLM_API_KEY is set).
 *
 * Sends the transcript plus the shop's vocabulary to Claude and gets back the
 * strict ParseResult JSON via structured outputs. Any failure (offline,
 * timeout, bad key, refusal) returns null and the caller falls back to the
 * rule-based parser, so the app never blocks on the network.
 *
 * NOTE: a key in a VITE_ variable is shipped to the browser. Fine for a
 * prototype on your own phone; for production put this call behind a server.
 */
import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { z } from "zod";
import type { ParseContext, ParseResult, Vocabulary } from "../types";

import { LLM_API_KEY as API_KEY, LLM_MODEL as MODEL } from "./config";

const TIMEOUT_MS = Number(import.meta.env.VITE_LLM_TIMEOUT_MS ?? 6000);

const ParseSchema = z.object({
  intent: z.enum(["add_credit", "record_payment", "check_balance", "cash_sale", "restock", "check_stock", "send_reminder", "daily_summary", "list_dues", "undo", "unknown"]),
  party: z.string().nullable(),
  items: z.array(z.object({ name: z.string(), qty: z.number(), unit: z.string() })),
  amount: z.number().nullable(),
  language_detected: z.enum(["te", "hi", "en"]),
  confidence: z.number(),
  needs_clarification: z.boolean(),
  party_candidates: z.array(z.string()),
  missing: z.enum(["amount", "party", "item", "qty", "none"]),
  settle: z.boolean(),
  bill_total: z.number().nullable(),
});

const SYSTEM = `You turn one spoken sentence from an Indian kirana (grocery) shopkeeper into JSON for their credit (udhaar) and stock book.

The speech-to-text transcript may mix Telugu, Hindi and English in one sentence, in Roman, Devanagari or Telugu script, and may contain recognition errors from shop noise.

Intents:
- add_credit: customer takes goods/money on credit ("Ramesh ko 200 udhaar", "Suresh ki rendu vandalu baki", "Lakshmi ko 2 kilo cheeni udhaar").
- record_payment: customer pays back ("Ramesh ne 100 diye", "Suresh 500 ichadu", "Lakshmi ne 200 baaki diye", "Lakshmi 200 baki kattindi"). A dues word (baaki/baki/udhaar/appu) next to a payment verb (diye/de diya/ichindi/kattindi/paid) is a payment, not credit.
  If the customer cleared their whole balance without an amount being said ("Lakshmi ne poora baaki de diya", "Lakshmi paid her dues", "Suresh cleared his account", "లక్ష్మి బాకీ కట్టేసింది", "Suresh motham baki teerchadu"), set settle true and amount null; the app fills in the balance. Otherwise settle is false.
- add_credit with part payment: a customer buys for one amount, pays part now and owes the rest ("Ramesh 200 kurkure aur 100 udhaar" = bill 200, 100 credit; "Lakshmi 500 ka saaman, 300 diye" = bill 500, 200 credit; "Suresh 200 diye 100 baaki" = bill 300, 100 credit). Set intent add_credit, amount = the credit part, bill_total = the whole bill. In every other case bill_total is null. Numbers here are rupees, not quantities; leave items empty.
- check_balance: ask what a customer owes ("Ramesh ka kitna baaki hai").
- cash_sale: goods sold for cash ("10 kg rice sold", "2 maggi becha", "5 kilo biyyam ammanu").
- restock: stock arrived ("50 kilo atta aaya", "oil 5 litre vachindi").
- check_stock: ask how much of an item is left ("dal kitna bacha hai").
- send_reminder: send a payment reminder to a customer ("Ramesh ko reminder bhejo").
- daily_summary: today's totals ("aaj ka hisaab", "eeroju lekka").
- list_dues: who still owes money / how many customers have dues / total outstanding, with no specific customer named ("kitne logon ka baaki hai", "kaun kaun baaki hai", "total baaki kitna hai", "who owes me", "how many people are yet to pay", "evariki baki undi", "entha mandi baki").
- undo: remove the last entry ("undo", "cancel last", "pichli entry hatao").
- unknown: anything else.

Rules:
- Normalise number words to digits: "do sau" = 200, "dedh sau" = 150, "rendu vandalu" = 200, "rendu vandala yabhai" = 250, "two hundred" = 200, "ek hazaar" = 1000. "likh do"/"de do" are verbs, not the number 2.
- Units: kilo/kg/kgs/seru -> "kg"; gram -> kg as a fraction; litre/liter/ltr -> "litre"; packet/pkt -> "packet".
- party: return the exact canonical customer name from the vocabulary when the spoken name fuzzily matches (accents, spelling, script). If the spoken name matches more than one customer equally (e.g. "Ramesh" with two Rameshes), set party to null, list them in party_candidates and set needs_clarification true and missing "party" — unless one of them is the recently mentioned customer, then use that one. A name not in the vocabulary is a new customer: return it in Title Case.
- items: use the canonical item name from the vocabulary (match aliases: "chawal"/"biyyam" = rice, "cheeni"/"panchadara" = sugar). qty in the item's unit. Leave amount null for sales unless a rupee amount was spoken; the app prices items itself.
- amount: rupees as a number, or null.
- Never guess. If the sentence is unclear, set intent "unknown" or a confidence below 0.6. needs_clarification is true when a required field is missing (credit/payment without amount, sale/restock without quantity, ambiguous name) and "missing" says which; otherwise missing is "none".
- language_detected: "te" if mostly Telugu, "hi" if Hindi/Hinglish, "en" if English.
- confidence: 0..1, how sure you are of the whole reading.`;

let client: Anthropic | null = null;
function getClient() {
  if (!client && API_KEY) client = new Anthropic({ apiKey: API_KEY, dangerouslyAllowBrowser: true, maxRetries: 0, timeout: TIMEOUT_MS });
  return client;
}

export async function llmParse(transcript: string, vocab: Vocabulary, ctx: ParseContext = {}): Promise<ParseResult | null> {
  const c = getClient();
  if (!c) return null;
  if (typeof navigator !== "undefined" && navigator.onLine === false) return null;
  const vocabText = JSON.stringify({ customers: vocab.customers, items: vocab.items });
  const user = `Shop vocabulary (customers and items with aliases):\n${vocabText}\n\nRecently mentioned customer: ${ctx.lastParty ?? "none"}\n\nTranscript: ${JSON.stringify(transcript)}`;
  try {
    const res = await c.beta.messages.parse(
      {
        model: MODEL,
        max_tokens: 2000,
        betas: ["server-side-fallback-2026-07-01"],
        fallbacks: "default",
        // The vocabulary is stable between utterances, so cache the system prompt prefix.
        system: [{ type: "text", text: SYSTEM, cache_control: { type: "ephemeral" } }],
        messages: [{ role: "user", content: user }],
        output_config: { effort: "low", format: betaZodOutputFormat(ParseSchema) },
      },
      { timeout: TIMEOUT_MS },
    );
    if (res.stop_reason === "refusal" || !res.parsed_output) return null;
    const p = res.parsed_output;
    return {
      intent: p.intent,
      party: p.party,
      items: p.items,
      amount: p.amount,
      language_detected: p.language_detected,
      confidence: Math.max(0, Math.min(1, p.confidence)),
      needs_clarification: p.needs_clarification,
      party_candidates: p.party_candidates,
      missing: p.missing === "none" || (p.settle && p.intent === "record_payment") ? null : p.missing,
      settle: p.settle && p.intent === "record_payment" && p.amount === null,
      bill_total: p.intent === "add_credit" && p.bill_total && p.amount && p.bill_total > p.amount ? p.bill_total : null,
      spoken_party: p.party,
      spoken_items: p.items.map((i) => i.name),
      clarification_question: null,
      source: "llm",
    };
  } catch (err) {
    console.warn("LLM parse failed, using rule-based parser", err);
    return null;
  }
}
