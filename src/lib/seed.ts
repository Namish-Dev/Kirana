import type { Customer, Entry, Item, Settings } from "./types";

export const DEFAULT_SETTINGS: Settings = {
  id: "settings",
  shopName: "Sri Lakshmi Kirana",
  upiId: "srilakshmikirana@upi",
  gstin: "36ABCDE1234F1Z5",
  shopPhone: "",
  uiLang: "hi",
  voiceLang: "auto",
  pushToTalk: false,
  speakReplies: true,
  riskyAmount: 5000,
};

const now = Date.now();
const DAY = 86_400_000;

// Demo phone numbers (not real). wa.me needs country code + number.
export const SEED_CUSTOMERS: Customer[] = [
  { id: "c-ramesh-kumar", name: "Ramesh Kumar", phone: "919000000001", aliases: [], createdAt: now - 60 * DAY },
  { id: "c-ramesh-naidu", name: "Ramesh Naidu", phone: "919000000002", aliases: [], createdAt: now - 50 * DAY },
  { id: "c-suresh", name: "Suresh", phone: "919000000003", aliases: ["suresh garu", "suresh bhai"], createdAt: now - 40 * DAY },
  { id: "c-lakshmi", name: "Lakshmi", phone: "919000000004", aliases: ["lakshmi amma", "laxmi"], createdAt: now - 30 * DAY },
];

// GST rates reflect the Sept 2025 rationalisation for pre-packaged staples; edit per shop.
export const SEED_ITEMS: Item[] = [
  {
    id: "i-rice", name: "rice", labels: { en: "Rice", hi: "चावल", te: "బియ్యం" },
    aliases: ["chawal", "chaawal", "chaval", "biyyam", "biyam", "rice bag", "sona masoori", "masoori"],
    unit: "kg", price: 60, hsn: "1006", gstRate: 5, openingStock: 50, reorderLevel: 20,
  },
  {
    id: "i-sugar", name: "sugar", labels: { en: "Sugar", hi: "चीनी", te: "పంచదార" },
    aliases: ["cheeni", "chini", "shakkar", "shakar", "panchadara", "panchdara", "chakkera"],
    unit: "kg", price: 45, hsn: "1701", gstRate: 5, openingStock: 30, reorderLevel: 10,
  },
  {
    id: "i-atta", name: "atta", labels: { en: "Atta", hi: "आटा", te: "గోధుమ పిండి" },
    aliases: ["aata", "ata", "gehun atta", "wheat flour", "godhuma pindi", "godhuma", "godumapindi", "chakki atta"],
    unit: "kg", price: 50, hsn: "1101", gstRate: 5, openingStock: 15, reorderLevel: 10,
  },
  {
    id: "i-toor-dal", name: "toor dal", labels: { en: "Toor dal", hi: "तूर दाल", te: "కంది పప్పు" },
    aliases: ["dal", "daal", "dhal", "toor", "tur dal", "tuvar dal", "arhar", "arhar dal", "kandi pappu", "kandipappu", "pappu"],
    unit: "kg", price: 140, hsn: "0713", gstRate: 5, openingStock: 8, reorderLevel: 10,
  },
  {
    id: "i-oil", name: "oil", labels: { en: "Oil", hi: "तेल", te: "నూనె" },
    aliases: ["tel", "tael", "nune", "noone", "sunflower oil", "refined oil", "cooking oil", "groundnut oil", "palli nune"],
    unit: "litre", price: 150, hsn: "1512", gstRate: 5, openingStock: 25, reorderLevel: 8,
  },
  {
    id: "i-maggi", name: "maggi", labels: { en: "Maggi", hi: "मैगी", te: "మ్యాగీ" },
    aliases: ["magi", "maggie", "noodles", "maggi packet"],
    unit: "packet", price: 14, hsn: "1902", gstRate: 5, openingStock: 60, reorderLevel: 24,
  },
];

/** Opening balances so the demo reads like the spec: Ramesh Kumar 100 + 200 = 300. */
export const SEED_ENTRIES: Entry[] = [
  { id: "e-seed-1", ts: now - 5 * DAY, type: "add_credit", customerId: "c-ramesh-kumar", amount: 100, note: "Opening balance" },
  { id: "e-seed-2", ts: now - 4 * DAY, type: "add_credit", customerId: "c-ramesh-naidu", amount: 450, note: "Opening balance" },
  { id: "e-seed-3", ts: now - 3 * DAY, type: "add_credit", customerId: "c-suresh", amount: 1200, note: "Opening balance" },
  { id: "e-seed-4", ts: now - 2 * DAY, type: "add_credit", customerId: "c-lakshmi", amount: 300, note: "Opening balance" },
  { id: "e-seed-5", ts: now - 1 * DAY, type: "record_payment", customerId: "c-lakshmi", amount: 300, note: "Paid in full" },
];
