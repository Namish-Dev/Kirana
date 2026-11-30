import type { Customer, Entry, Item } from "./types";

const live = (entries: Entry[]) => entries.filter((e) => !e.deleted);

export function balanceOf(customerId: string, entries: Entry[]): number {
  let b = 0;
  for (const e of live(entries)) {
    if (e.customerId !== customerId) continue;
    if (e.type === "add_credit") b += e.amount;
    if (e.type === "record_payment") b -= e.amount;
  }
  return Math.round(b * 100) / 100;
}

export function balances(customers: Customer[], entries: Entry[]): Map<string, number> {
  const m = new Map<string, number>();
  customers.forEach((c) => m.set(c.id, 0));
  for (const e of live(entries)) {
    if (!e.customerId) continue;
    const cur = m.get(e.customerId) ?? 0;
    if (e.type === "add_credit") m.set(e.customerId, cur + e.amount);
    if (e.type === "record_payment") m.set(e.customerId, cur - e.amount);
  }
  return m;
}

export function stockOf(item: Item, entries: Entry[]): number {
  let s = item.openingStock;
  for (const e of live(entries)) {
    for (const li of e.items ?? []) {
      if (li.itemId !== item.id) continue;
      if (e.type === "restock" || e.type === "stock_adjust") s += li.qty;
      if (e.type === "cash_sale" || e.type === "add_credit") s -= li.qty;
    }
  }
  return Math.round(s * 1000) / 1000;
}

export function startOfDay(ts = Date.now()): number {
  const d = new Date(ts);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

export interface DayTotals {
  sales: number; // cash sales + sales on credit
  collection: number; // cash sales + payments received
  newCredit: number;
  payments: number;
  cashSales: number;
  count: number;
}

export function dayTotals(entries: Entry[], dayStart = startOfDay()): DayTotals {
  const end = dayStart + 86_400_000;
  const t: DayTotals = { sales: 0, collection: 0, newCredit: 0, payments: 0, cashSales: 0, count: 0 };
  for (const e of live(entries)) {
    if (e.ts < dayStart || e.ts >= end) continue;
    if (e.note === "Opening balance") continue;
    t.count++;
    if (e.type === "cash_sale") {
      t.cashSales += e.amount;
      t.sales += e.amount;
      t.collection += e.amount;
    } else if (e.type === "add_credit") {
      t.newCredit += e.amount;
      t.sales += e.amount;
    } else if (e.type === "record_payment") {
      t.payments += e.amount;
      t.collection += e.amount;
    }
  }
  return t;
}

/** Sequential invoice number per month: INV-2611-0007 */
export function nextInvoiceNo(entries: Entry[], ts = Date.now()): string {
  const d = new Date(ts);
  const prefix = `INV-${String(d.getFullYear()).slice(2)}${String(d.getMonth() + 1).padStart(2, "0")}-`;
  let max = 0;
  for (const e of entries) {
    if (e.invoiceNo?.startsWith(prefix)) max = Math.max(max, parseInt(e.invoiceNo.slice(prefix.length), 10) || 0);
  }
  return prefix + String(max + 1).padStart(4, "0");
}

/** Typical transaction size for a customer, to flag unusual amounts. */
export function customerAverage(customerId: string, entries: Entry[]): { avg: number; count: number } {
  const xs = live(entries).filter((e) => e.customerId === customerId && (e.type === "add_credit" || e.type === "record_payment"));
  if (!xs.length) return { avg: 0, count: 0 };
  return { avg: xs.reduce((s, e) => s + e.amount, 0) / xs.length, count: xs.length };
}

export interface GstRow {
  invoiceNo: string;
  date: string;
  item: string;
  hsn: string;
  qty: number;
  unit: string;
  taxableValue: number;
  gstRate: number;
  cgst: number;
  sgst: number;
  total: number;
}

const r2 = (n: number) => Math.round(n * 100) / 100;
const localDate = (ts: number) => {
  const d = new Date(ts);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

/** Month-end GST rows. Prices are GST-inclusive, so tax is backed out of the line total. */
export function gstRows(entries: Entry[], items: Item[], year: number, month0: number): GstRow[] {
  const from = new Date(year, month0, 1).getTime();
  const to = new Date(year, month0 + 1, 1).getTime();
  const byId = new Map(items.map((i) => [i.id, i]));
  const rows: GstRow[] = [];
  for (const e of live(entries)) {
    if (e.ts < from || e.ts >= to) continue;
    if (e.type !== "cash_sale" && e.type !== "add_credit") continue;
    if (!e.items?.length) continue;
    for (const li of e.items) {
      const item = byId.get(li.itemId);
      if (!item) continue;
      const total = r2(li.qty * li.price);
      const taxable = r2(total / (1 + item.gstRate / 100));
      const tax = r2(total - taxable);
      const half = r2(tax / 2);
      rows.push({
        invoiceNo: e.invoiceNo ?? "",
        date: localDate(e.ts),
        item: item.labels.en,
        hsn: item.hsn,
        qty: li.qty,
        unit: li.unit,
        taxableValue: taxable,
        gstRate: item.gstRate,
        cgst: half,
        sgst: r2(tax - half),
        total,
      });
    }
  }
  return rows;
}

export function gstCsv(rows: GstRow[], gstin: string, shopName: string): string {
  const esc = (v: string | number) => {
    const s = String(v);
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const header = ["Invoice Number", "Date", "Item", "HSN", "Quantity", "Unit", "Taxable Value", "GST Rate %", "CGST", "SGST", "Total"];
  const lines = [
    `# ${shopName} GSTIN ${gstin}`,
    header.join(","),
    ...rows.map((r) => [r.invoiceNo, r.date, r.item, r.hsn, r.qty, r.unit, r.taxableValue.toFixed(2), r.gstRate, r.cgst.toFixed(2), r.sgst.toFixed(2), r.total.toFixed(2)].map(esc).join(",")),
  ];
  const sum = (k: "taxableValue" | "cgst" | "sgst" | "total") => r2(rows.reduce((s, r) => s + r[k], 0)).toFixed(2);
  lines.push(["TOTAL", "", "", "", "", "", sum("taxableValue"), "", sum("cgst"), sum("sgst"), sum("total")].join(","));
  return lines.join("\n");
}
