/**
 * IndexedDB persistence (works offline). The whole shop fits in memory, so we
 * keep an in-memory mirror for instant reads and write-through to IndexedDB.
 * Balances and stock are derived from entries, so undo is just "mark deleted".
 */
import { openDB, type IDBPDatabase } from "idb";
import type { Customer, Entry, Item, Settings, ShopEvent } from "./types";
import { DEFAULT_SETTINGS, SEED_CUSTOMERS, SEED_ENTRIES, SEED_ITEMS } from "./seed";

export interface ShopData {
  settings: Settings;
  customers: Customer[];
  items: Item[];
  entries: Entry[];
  events: ShopEvent[];
}

const DB_NAME = "kirana-voice-khata";
let dbPromise: Promise<IDBPDatabase> | null = null;

function db() {
  if (!dbPromise) {
    // Keep version 1: a version bump waits until every open tab of the old app closes,
    // which would leave an updated tab stuck on the loading screen.
    dbPromise = openDB(DB_NAME, 1, {
      upgrade(d) {
        d.createObjectStore("settings", { keyPath: "id" });
        d.createObjectStore("customers", { keyPath: "id" });
        d.createObjectStore("items", { keyPath: "id" });
        const e = d.createObjectStore("entries", { keyPath: "id" });
        e.createIndex("ts", "ts");
      },
      // If a future version needs to upgrade, let it: close this connection.
      blocking() {
        void dbPromise?.then((x) => x.close());
        dbPromise = null;
      },
    });
  }
  return dbPromise;
}

let data: ShopData = {
  settings: DEFAULT_SETTINGS,
  customers: [],
  items: [],
  entries: [],
  events: [],
};
const listeners = new Set<() => void>();
let version = 0;

function emit() {
  version++;
  data = { ...data };
  listeners.forEach((l) => l());
}

export const store = {
  get: () => data,
  version: () => version,
  subscribe(fn: () => void) {
    listeners.add(fn);
    return () => listeners.delete(fn);
  },
};

async function seedIfEmpty(d: IDBPDatabase) {
  const count = await d.count("items");
  if (count > 0) return;
  const tx = d.transaction(["settings", "customers", "items", "entries"], "readwrite");
  await tx.objectStore("settings").put(DEFAULT_SETTINGS);
  for (const c of SEED_CUSTOMERS) await tx.objectStore("customers").put(c);
  for (const i of SEED_ITEMS) await tx.objectStore("items").put(i);
  for (const e of SEED_ENTRIES) await tx.objectStore("entries").put(e);
  await tx.done;
}

export async function loadAll(): Promise<ShopData> {
  try {
    const d = await db();
    await seedIfEmpty(d);
    const [settings, customers, items, entries, eventLog] = await Promise.all([
      d.get("settings", "settings"),
      d.getAll("customers"),
      d.getAll("items"),
      d.getAllFromIndex("entries", "ts"),
      d.get("settings", EVENTS_KEY) as Promise<{ id: string; list: ShopEvent[] } | undefined>,
    ]);
    data = { settings: { ...DEFAULT_SETTINGS, ...(settings ?? {}) }, customers, items, entries, events: eventLog?.list ?? [] };
  } catch (err) {
    // Private mode / blocked storage: run in memory so the demo still works.
    console.warn("IndexedDB unavailable, using memory only", err);
    data = { settings: DEFAULT_SETTINGS, customers: [...SEED_CUSTOMERS], items: [...SEED_ITEMS], entries: [...SEED_ENTRIES], events: [] };
  }
  emit();
  return data;
}

async function put(storeName: string, value: unknown) {
  try {
    const d = await db();
    await d.put(storeName, value);
  } catch (err) {
    console.warn("IndexedDB write failed", err);
  }
}

export const uid = (p: string) => `${p}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;

export async function addEntry(e: Entry) {
  data.entries = [...data.entries, e];
  emit();
  await put("entries", e);
}

/** Impact events (reminders sent) live as one small record in the settings store. */
const EVENTS_KEY = "events";

export async function logEvent(e: Omit<ShopEvent, "id" | "ts">) {
  const ev: ShopEvent = { id: uid("ev"), ts: Date.now(), ...e };
  data.events = [...data.events, ev];
  emit();
  await put("settings", { id: EVENTS_KEY, list: data.events });
}

export async function markDeleted(id: string) {
  const e = data.entries.find((x) => x.id === id);
  if (!e) return;
  const updated = { ...e, deleted: true };
  data.entries = data.entries.map((x) => (x.id === id ? updated : x));
  emit();
  await put("entries", updated);
}

export async function upsertCustomer(c: Customer) {
  data.customers = data.customers.some((x) => x.id === c.id) ? data.customers.map((x) => (x.id === c.id ? c : x)) : [...data.customers, c];
  emit();
  await put("customers", c);
}

export async function upsertItem(i: Item) {
  data.items = data.items.some((x) => x.id === i.id) ? data.items.map((x) => (x.id === i.id ? i : x)) : [...data.items, i];
  emit();
  await put("items", i);
}

export async function deleteCustomer(id: string) {
  data.customers = data.customers.filter((c) => c.id !== id);
  emit();
  try {
    await (await db()).delete("customers", id);
  } catch {
    /* ignore */
  }
}

export async function saveSettings(s: Settings) {
  data.settings = s;
  emit();
  await put("settings", s);
}

export async function resetAll() {
  try {
    const d = await db();
    const stores = ["settings", "customers", "items", "entries"];
    const tx = d.transaction(stores, "readwrite");
    await Promise.all(stores.map((n) => tx.objectStore(n).clear()));
    await tx.done;
  } catch {
    /* ignore */
  }
  await loadAll();
}
