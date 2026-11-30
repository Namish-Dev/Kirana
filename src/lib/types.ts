export type Lang = "te" | "hi" | "en";

export type Intent =
  | "add_credit"
  | "record_payment"
  | "check_balance"
  | "cash_sale"
  | "restock"
  | "check_stock"
  | "send_reminder"
  | "daily_summary"
  | "list_dues"
  | "undo"
  | "unknown";

export interface ParsedItem {
  name: string; // canonical item name from the vocabulary (or the raw word if unknown)
  qty: number;
  unit: string;
}

/** Strict JSON contract shared by the mock parser and the LLM parser. */
export interface ParseResult {
  intent: Intent;
  party: string | null; // canonical customer name, or a new spoken name
  items: ParsedItem[];
  amount: number | null;
  language_detected: Lang;
  confidence: number; // 0..1
  needs_clarification: boolean;
  /** Extra, optional hints the app uses for follow-up questions. */
  party_candidates?: string[];
  clarification_question?: string | null;
  /** Raw spoken forms that were matched, so corrections can be saved as aliases. */
  spoken_party?: string | null;
  spoken_items?: string[];
  missing?: "amount" | "party" | "item" | "qty" | null;
  /** record_payment with no amount: the customer cleared their whole balance ("Lakshmi ne baaki de diya"). */
  settle?: boolean;
  /** add_credit that is only part of a bill: "200 ka saaman, 100 udhaar" -> bill_total 200, amount 100 (100 paid now). */
  bill_total?: number | null;
  source?: "mock" | "llm";
}

export interface EntryMeta {
  input: "voice" | "typed" | "demo";
  /** Mic start (or typed submit) -> saved, in ms. */
  ms: number | null;
  /** Spoken corrections used ("nahi, 250"). */
  corrections: number;
}

/** Things that are not ledger entries but matter for impact, e.g. WhatsApp reminders sent. */
export interface ShopEvent {
  id: string;
  ts: number;
  type: "reminder_sent";
  customerId: string | null;
  amount: number;
  source: "voice" | "typed" | "demo" | "button";
}

export interface Customer {
  id: string;
  name: string;
  phone: string; // digits incl. country code, e.g. 919876500001
  aliases: string[];
  createdAt: number;
}

export interface Item {
  id: string;
  name: string; // canonical, English, lowercase e.g. "rice"
  labels: Record<Lang, string>;
  aliases: string[];
  unit: string; // kg | litre | packet
  price: number; // selling price per unit, GST inclusive
  hsn: string;
  gstRate: number; // percent, e.g. 5
  openingStock: number;
  reorderLevel: number;
}

export type EntryType = "add_credit" | "record_payment" | "cash_sale" | "restock" | "stock_adjust";

export interface Entry {
  id: string;
  ts: number;
  type: EntryType;
  customerId?: string | null;
  items?: { itemId: string; qty: number; unit: string; price: number }[];
  amount: number; // rupees; 0 for restock
  invoiceNo?: string | null;
  note?: string;
  transcript?: string;
  deleted?: boolean;
  /** How the entry was made, for impact metrics (absent on seed / older entries). */
  meta?: EntryMeta;
  /** Entries saved together from one sentence (cash part + credit part of a bill); undone together. */
  group?: string;
}

export interface Settings {
  id: "settings";
  shopName: string;
  upiId: string;
  gstin: string;
  shopPhone: string;
  uiLang: Lang;
  voiceLang: "auto" | Lang;
  pushToTalk: boolean;
  speakReplies: boolean;
  riskyAmount: number;
}

/** Vocabulary handed to the parsers: names, items, aliases. */
export interface Vocabulary {
  customers: { name: string; aliases: string[] }[];
  items: { name: string; unit: string; aliases: string[] }[];
}

export interface ParseContext {
  /** Customer mentioned most recently in this session (used to break name ties). */
  lastParty?: string | null;
  uiLang?: Lang;
}
