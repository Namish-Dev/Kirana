/**
 * Turning a parse into a draft entry, saving it, and computing the reply.
 * Pure-ish helpers used by the voice engine; all writes go through db.ts.
 */
import type { Customer, Entry, EntryMeta, Intent, Item, Lang, ParseResult } from "./types";
import { addEntry, markDeleted, store, uid, upsertCustomer, upsertItem } from "./db";
import { balanceOf, balances, customerAverage, dayTotals, nextInvoiceNo, stockOf } from "./ledger";
import { qtyText, reply, type Reply } from "./replies";
import { formatINR, phoneticKey, similarity, titleCase } from "./text";

export interface DraftItem {
  itemId: string | null;
  name: string; // canonical or raw unknown word
  qty: number;
  unit: string;
  price: number;
  spoken?: string;
}

export interface Draft {
  intent: Intent;
  lang: Lang;
  transcript: string;
  customerId: string | null;
  customerName: string | null;
  isNewCustomer: boolean;
  candidates: string[];
  items: DraftItem[];
  amount: number | null;
  amountSpoken: boolean;
  spokenParty: string | null;
  riskyConfirmed: boolean;
  undoEntryId?: string;
  missing: ParseResult["missing"];
  /** Payment of the customer's full balance; the amount comes from the ledger. */
  settle?: boolean;
  /** Whole bill when only part of it is on credit; the rest (billTotal - amount) was paid now. */
  billTotal?: number | null;
}

/** Cash paid now for a part-credit bill, or 0 when the whole amount is credit. */
export function billPaid(d: Pick<Draft, "intent" | "billTotal" | "amount">): number {
  if (d.intent !== "add_credit" || !d.billTotal || !d.amount) return 0;
  const paid = Math.round((d.billTotal - d.amount) * 100) / 100;
  return paid > 0 ? paid : 0;
}

const data = () => store.get();

export function findCustomerByName(name: string | null): Customer | null {
  if (!name) return null;
  const n = name.toLowerCase();
  return data().customers.find((c) => c.name.toLowerCase() === n || c.aliases.some((a) => a.toLowerCase() === n)) ?? null;
}

export function findItem(name: string): Item | null {
  const n = name.toLowerCase();
  return data().items.find((i) => i.name === n || i.aliases.includes(n)) ?? null;
}

export function buildDraft(p: ParseResult, transcript: string): Draft {
  const cust = findCustomerByName(p.party);
  const items: DraftItem[] = p.items.map((it) => {
    const item = findItem(it.name);
    return {
      itemId: item?.id ?? null,
      name: item?.name ?? it.name,
      qty: it.qty,
      unit: item?.unit ?? it.unit,
      price: item?.price ?? 0,
      spoken: undefined,
    };
  });
  (p.spoken_items ?? []).forEach((s, i) => items[i] && (items[i].spoken = s));
  const d: Draft = {
    intent: p.intent,
    lang: p.language_detected,
    transcript,
    customerId: cust?.id ?? null,
    customerName: cust?.name ?? (p.party ? titleCase(p.party) : null),
    isNewCustomer: !!p.party && !cust,
    candidates: p.party_candidates ?? [],
    items,
    amount: p.amount,
    amountSpoken: p.amount !== null,
    spokenParty: p.spoken_party ?? null,
    riskyConfirmed: false,
    missing: p.missing ?? null,
    settle: p.intent === "record_payment" && !!p.settle && p.amount === null,
    billTotal: p.intent === "add_credit" ? p.bill_total ?? null : null,
  };
  recomputeAmount(d);
  return d;
}

/** Sales priced from the item list unless the shopkeeper said a rupee amount. */
export function recomputeAmount(d: Draft) {
  if (d.amountSpoken) return;
  if ((d.intent === "cash_sale" || d.intent === "add_credit") && d.items.length && d.items.every((i) => i.itemId && i.qty > 0)) {
    d.amount = Math.round(d.items.reduce((s, i) => s + i.qty * i.price, 0) * 100) / 100;
  }
}

/** What is still missing before the draft can be confirmed. */
export function missingField(d: Draft): "party" | "amount" | "qty" | "item" | null {
  const needsParty = ["add_credit", "record_payment", "check_balance", "send_reminder"].includes(d.intent);
  if (needsParty && !d.customerName) return "party";
  if (["cash_sale", "restock", "check_stock", "add_credit"].includes(d.intent) && d.items.some((i) => !i.itemId)) return "item";
  if (["cash_sale", "restock"].includes(d.intent) && !d.items.length && !(d.intent === "cash_sale" && d.amount)) return "item";
  if (["cash_sale", "restock"].includes(d.intent) && d.items.some((i) => !(i.qty > 0))) return "qty";
  if (d.intent === "add_credit" && !d.amount) return d.items.length ? "qty" : "amount";
  if (d.intent === "record_payment" && !d.amount) return "amount";
  return null;
}

export function itemLabel(itemName: string, lang: Lang): { show: string; say: string } {
  const it = findItem(itemName);
  if (!it) return { show: itemName, say: itemName };
  return { show: lang === "en" ? it.labels.en : it.labels.en.toLowerCase() === "toor dal" ? "dal" : it.labels.en.toLowerCase(), say: it.labels[lang] };
}

export function itemsText(items: DraftItem[], lang: Lang) {
  const parts = items.map((i) => qtyText(i.qty, i.unit, itemLabel(i.name, lang), lang));
  const sep = lang === "en" ? " and " : lang === "hi" ? " aur " : " mariyu ";
  const sepSay = lang === "en" ? " and " : lang === "hi" ? " और " : " మరియు ";
  return { show: parts.map((p) => p.show).join(sep), say: parts.map((p) => p.say).join(sepSay) };
}

/** Current balance of a customer (0 if unknown or new). */
export function customerBalance(customerId: string | null): number {
  return customerId ? balanceOf(customerId, data().entries) : 0;
}

export function isRisky(d: Draft): boolean {
  // A full settlement's amount comes from the ledger, not from what was heard.
  if (d.settle) return false;
  if (!d.amount || !["add_credit", "record_payment", "cash_sale"].includes(d.intent)) return false;
  const limit = data().settings.riskyAmount || 5000;
  if (d.amount > limit) return true;
  if (d.customerId) {
    const { avg, count } = customerAverage(d.customerId, data().entries);
    if (count >= 3 && d.amount > Math.max(1000, avg * 4)) return true;
  }
  return false;
}

export function lastLiveEntry(): Entry | null {
  const xs = data().entries.filter((e) => !e.deleted && e.note !== "Opening balance");
  return xs.length ? xs.reduce((a, b) => (b.ts > a.ts ? b : a)) : null;
}

export function describeEntry(e: Entry, lang: Lang): { show: string; say: string } {
  const c = e.customerId ? data().customers.find((x) => x.id === e.customerId) : null;
  const items = (e.items ?? []).map((li) => {
    const it = data().items.find((i) => i.id === li.itemId);
    return { itemId: li.itemId, name: it?.name ?? "", qty: li.qty, unit: li.unit, price: li.price };
  });
  const words: Record<string, Record<Lang, string>> = {
    add_credit: { hi: "udhaar", te: "baki", en: "credit" },
    record_payment: { hi: "jama", te: "jama", en: "payment" },
    cash_sale: { hi: "bikri", te: "ammakam", en: "sale" },
    restock: { hi: "stock", te: "stock", en: "restock" },
    stock_adjust: { hi: "stock", te: "stock", en: "stock" },
  };
  const it = items.length ? itemsText(items, lang) : null;
  const parts = [c?.name, it?.show, e.amount ? `₹${formatINR(e.amount)}` : null, words[e.type][lang]].filter(Boolean);
  const partsSay = [c?.name, it?.say, e.amount ? `${formatINR(e.amount)}` : null, words[e.type][lang]].filter(Boolean);
  return { show: parts.join(" "), say: partsSay.join(" ") };
}

export function confirmPrompt(d: Draft): Reply {
  const amt = formatINR(d.amount ?? 0);
  const name = d.customerName ?? "";
  switch (d.intent) {
    case "add_credit":
      if (billPaid(d) > 0) return reply("confirm_bill", d.lang, { name, total: formatINR(d.billTotal!), paid: formatINR(billPaid(d)), amt });
      return d.items.length ? reply("confirm_add_credit_items", d.lang, { name, amt, items: itemsText(d.items, d.lang) }) : reply("confirm_add_credit", d.lang, { name, amt });
    case "record_payment":
      return reply(d.settle ? "confirm_settle" : "confirm_record_payment", d.lang, { name, amt });
    case "cash_sale":
      return d.items.length ? reply("confirm_cash_sale", d.lang, { items: itemsText(d.items, d.lang), amt }) : reply("confirm_cash_sale", d.lang, { items: "", amt });
    case "restock":
      return reply("confirm_restock", d.lang, { items: itemsText(d.items, d.lang) });
    case "undo": {
      const e = d.undoEntryId ? data().entries.find((x) => x.id === d.undoEntryId) : null;
      const group = e?.group ? data().entries.filter((x) => x.group === e.group && !x.deleted) : e ? [e] : [];
      const parts = group.map((x) => describeEntry(x, d.lang));
      return reply("confirm_undo", d.lang, { desc: { show: parts.map((p) => p.show).join(" + "), say: parts.map((p) => p.say).join(" + ") } });
    }
    case "send_reminder":
      return reply("confirm_send_reminder", d.lang, { name, amt });
    default:
      return reply("unknown", d.lang);
  }
}

export function stockText(itemId: string, lang: Lang) {
  const it = data().items.find((i) => i.id === itemId)!;
  return qtyText(stockOf(it, data().entries), it.unit, null, lang);
}

/** Learn an alias when the shopkeeper corrects a misheard name or item. */
export async function learnCustomerAlias(customerId: string, spoken: string | null) {
  if (!spoken) return;
  const c = data().customers.find((x) => x.id === customerId);
  if (!c) return;
  const s = spoken.toLowerCase().trim();
  if (s.length < 3) return;
  const known = [c.name, ...c.aliases].map((x) => x.toLowerCase());
  if (known.includes(s)) return;
  // "Ramesh" is already part of "Ramesh Naidu": not a new alias.
  if (c.name.toLowerCase().split(/\s+/).some((w) => similarity(w, s) >= 0.8)) return;
  await upsertCustomer({ ...c, aliases: [...c.aliases, s] });
}

export async function learnItemAlias(itemId: string, spoken: string | undefined) {
  if (!spoken) return;
  const it = data().items.find((x) => x.id === itemId);
  if (!it) return;
  const s = spoken.toLowerCase().trim();
  if (s.length < 3 || it.name === s || it.aliases.includes(s)) return;
  if (phoneticKey(s) === phoneticKey(it.name)) return;
  await upsertItem({ ...it, aliases: [...it.aliases, s] });
}

/** Persist a confirmed draft and return the spoken result. */
export async function saveDraft(d: Draft, meta?: EntryMeta): Promise<Reply> {
  const lang = d.lang;
  if (d.intent === "undo") {
    if (d.undoEntryId) {
      const e = data().entries.find((x) => x.id === d.undoEntryId);
      const ids = e?.group ? data().entries.filter((x) => x.group === e.group).map((x) => x.id) : [d.undoEntryId];
      for (const id of ids) await markDeleted(id);
    }
    return reply("done_undo", lang);
  }
  let customerId = d.customerId;
  if (!customerId && d.customerName && ["add_credit", "record_payment"].includes(d.intent)) {
    const c: Customer = { id: uid("c"), name: titleCase(d.customerName), phone: "", aliases: [], createdAt: Date.now() };
    await upsertCustomer(c);
    customerId = c.id;
  }
  let ts = Date.now();
  // Part-credit bill: the paid part is a cash sale, the rest is udhaar; saved (and undone) together.
  const paidNow = billPaid(d);
  const group = paidNow > 0 ? uid("g") : undefined;
  if (paidNow > 0) {
    await addEntry({
      id: uid("e"), ts, type: "cash_sale", customerId: customerId ?? null, items: [], amount: paidNow, invoiceNo: null,
      note: `Bill ${formatINR(d.billTotal!)}: paid now`, transcript: d.transcript, group, meta,
    });
    ts += 1;
  }
  const lineItems = d.items.filter((i) => i.itemId).map((i) => ({ itemId: i.itemId!, qty: i.qty, unit: i.unit, price: i.price }));
  const sale = d.intent === "cash_sale" || (d.intent === "add_credit" && lineItems.length > 0);
  const entry: Entry = {
    id: uid("e"),
    ts,
    type: d.intent as Entry["type"],
    customerId: customerId ?? null,
    items: lineItems,
    amount: d.intent === "restock" ? 0 : d.amount ?? 0,
    invoiceNo: sale ? nextInvoiceNo(data().entries, ts) : null,
    note: d.settle ? "Paid in full" : paidNow > 0 ? `Bill ${formatINR(d.billTotal!)}: on credit` : undefined,
    transcript: d.transcript,
    group,
    meta,
  };
  await addEntry(entry);
  const name = d.customerName ?? "";
  const amt = formatINR(entry.amount);
  switch (d.intent) {
    case "add_credit":
      if (paidNow > 0) return reply("done_bill", lang, { name, total: formatINR(d.billTotal!), paid: formatINR(paidNow), amt, bal: formatINR(balanceOf(customerId!, data().entries)) });
      return reply("done_add_credit", lang, { name, amt, bal: formatINR(balanceOf(customerId!, data().entries)) });
    case "record_payment": {
      const bal = balanceOf(customerId!, data().entries);
      if (bal <= 0) return reply("done_settle", lang, { name, amt });
      return reply("done_record_payment", lang, { name, amt, bal: formatINR(bal) });
    }
    case "cash_sale":
      if (!lineItems.length) return reply("done_cash_sale_amount", lang, { amt });
      return reply("done_cash_sale", lang, { items: itemsText(d.items, lang), stock: stockText(lineItems[0].itemId, lang) });
    case "restock":
      return reply("done_restock", lang, { items: itemsText(d.items, lang), stock: stockText(lineItems[0].itemId, lang) });
    default:
      return reply("okay", lang);
  }
}

export function balanceReply(d: Draft): Reply {
  const c = d.customerId ? data().customers.find((x) => x.id === d.customerId) : null;
  const name = d.customerName ?? "";
  const bal = c ? balanceOf(c.id, data().entries) : 0;
  return bal > 0 ? reply("balance", d.lang, { name, bal: formatINR(bal) }) : reply("balance_zero", d.lang, { name });
}

export function stockReply(d: Draft): { reply: Reply; low: boolean; itemId: string | null } {
  const it = d.items[0]?.itemId ? data().items.find((i) => i.id === d.items[0].itemId)! : null;
  if (!it) return { reply: reply("unknown", d.lang), low: false, itemId: null };
  const s = stockOf(it, data().entries);
  const low = s <= it.reorderLevel;
  const label = itemLabel(it.name, d.lang);
  const stock = qtyText(s, it.unit, null, d.lang);
  const r = reply(low ? "stock_low" : "stock_ok", d.lang, { item: { show: titleCase(label.show), say: label.say }, stock });
  return { reply: r, low, itemId: it.id };
}

/** Everyone who still owes money, largest first. */
export function duesList(): { name: string; bal: number }[] {
  const m = balances(data().customers, data().entries);
  return data()
    .customers.map((c) => ({ name: c.name, bal: Math.round((m.get(c.id) ?? 0) * 100) / 100 }))
    .filter((x) => x.bal > 0)
    .sort((a, b) => b.bal - a.bal);
}

/** "3 logon ka baaki hai, total 1,950. Sabse zyada: Suresh 1,200, Ramesh Naidu 450." */
export function duesListReply(lang: Lang): Reply {
  const xs = duesList();
  if (!xs.length) return reply("dues_list_none", lang);
  const total = xs.reduce((s, x) => s + x.bal, 0);
  // Top two keeps the spoken reply under 15 words in every language.
  const top = xs.slice(0, 2).map((x) => `${x.name} ${formatINR(x.bal)}`).join(", ");
  if (xs.length === 1) return reply("dues_list_one", lang, { top });
  return reply("dues_list", lang, { n: xs.length, t: formatINR(total), top });
}

export function summaryReply(lang: Lang): Reply {
  const t = dayTotals(data().entries);
  return reply("summary", lang, { s: formatINR(t.sales), c: formatINR(t.collection), u: formatINR(t.newCredit) });
}

export function upiLink(amount: number): string {
  const s = data().settings;
  const params = new URLSearchParams({ pa: s.upiId, pn: s.shopName, am: String(amount), cu: "INR", tn: "Kirana khata" });
  return `upi://pay?${params.toString()}`;
}

export function reminderMessage(customer: Customer, amount: number, lang: Lang): string {
  const s = data().settings;
  const amt = formatINR(amount);
  const upi = upiLink(amount);
  if (lang === "te")
    return `Namaskaram ${customer.name} garu, ${s.shopName} lo mee baki ₹${amt} undi. Dayachesi UPI dwara chellinchandi: ${s.upiId}\n${upi}\nDhanyavaadalu 🙏`;
  if (lang === "en")
    return `Hello ${customer.name}, your due at ${s.shopName} is ₹${amt}. Please pay by UPI: ${s.upiId}\n${upi}\nThank you 🙏`;
  return `Namaste ${customer.name} ji, ${s.shopName} mein aapka ₹${amt} baaki hai. Kripya UPI se bhejein: ${s.upiId}\n${upi}\nDhanyavaad 🙏`;
}

export function waLink(phone: string, text: string): string {
  const digits = phone.replace(/\D/g, "");
  return `https://wa.me/${digits}?text=${encodeURIComponent(text)}`;
}

export function orderMessage(itemId: string, lang: Lang): string {
  const it = data().items.find((i) => i.id === itemId)!;
  const s = data().settings;
  const qty = Math.max(it.reorderLevel * 2 - stockOf(it, data().entries), it.reorderLevel);
  if (lang === "te") return `${s.shopName} nunchi order: ${it.labels.en} ${qty} ${it.unit} pampandi.`;
  if (lang === "en") return `Order from ${s.shopName}: please send ${qty} ${it.unit} ${it.labels.en}.`;
  return `${s.shopName} se order: ${it.labels.en} ${qty} ${it.unit} bhej dijiye.`;
}
