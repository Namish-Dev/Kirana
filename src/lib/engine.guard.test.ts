import "fake-indexeddb/auto";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { addEntry, loadAll, resetAll, store, uid } from "./db";
import { engine } from "./engine";
import { balanceOf, dayTotals, stockOf } from "./ledger";
import { impactStats } from "./metrics";

type Priv = {
  onHeard: (purpose: string, text: string, conf: number, reason: string) => Promise<void>;
  onAnswer: (t: string) => Promise<void>;
};
const p = engine as unknown as Priv;
const heard = (text: string) => p.onHeard("command", text, 0.9, "silence");
const cust = (name: string) => store.get().customers.find((c) => c.name === name)!;
const bal = (name: string) => balanceOf(cust(name).id, store.get().entries);
const live = () => store.get().entries.filter((e) => !e.deleted);

describe("no double saves", () => {
  beforeAll(async () => {
    await loadAll();
    engine.demoPauseMs = 0;
  });
  beforeEach(async () => {
    engine.cancel();
    await resetAll();
  });

  it("double-tapping Yes saves once", async () => {
    const before = bal("Suresh");
    const n = live().length;
    await heard("Suresh ko 100 udhaar");
    expect(engine.state.phase).toBe("confirm");
    await Promise.all([engine.confirmYes(), engine.confirmYes()]);
    expect(bal("Suresh")).toBe(before + 100);
    expect(live().length).toBe(n + 1);
  });

  it("two spoken yeses at once save once", async () => {
    const n = live().length;
    await heard("10 kg rice sold");
    await Promise.all([p.onAnswer("haan"), p.onAnswer("haan")]);
    expect(live().length).toBe(n + 1);
    expect(stockOf(store.get().items.find((i) => i.name === "rice")!, store.get().entries)).toBe(40);
  });

  it("a command typed right after 'haan' is not taken as a second yes", async () => {
    const n = live().length;
    await heard("10 kg rice sold");
    const first = engine.submitText("haan");
    // "bhejo" is also a yes-word; it must start a new command, not re-save the sale.
    const second = engine.submitText("Ramesh Kumar ko reminder bhejo");
    await Promise.all([first, second]);
    expect(store.get().entries.filter((e) => e.type === "cash_sale" && !e.deleted).length).toBe(1);
    expect(live().length).toBe(n + 1);
  });

  it("a double tap does not also confirm the 'big amount' question", async () => {
    await heard("Lakshmi ko 8000 udhaar");
    await Promise.all([engine.confirmYes(), engine.confirmYes()]);
    expect(engine.state.phase).toBe("risky");
    expect(bal("Lakshmi")).toBe(0);
  });
});

describe("Run demo", () => {
  beforeAll(async () => {
    await loadAll();
    engine.demoPauseMs = 0;
  });

  it("resets to the seed shop and plays the 4 sentences with the README totals", async () => {
    engine.cancel();
    // Leftover data from earlier use must not change the spoken totals.
    await addEntry({ id: uid("e"), ts: Date.now(), type: "add_credit", customerId: "c-ramesh-kumar", amount: 200, meta: { input: "typed", ms: 1000, corrections: 0 } });
    const said: string[] = [];
    const off = engine.subscribe(() => {
      const m = engine.state.message?.show;
      if (m && said[said.length - 1] !== m) said.push(m);
    });
    await engine.runDemo();
    off();
    expect(said).toContain("Ramesh Kumar ko 200 rupaye udhaar, sahi hai?");
    expect(said).toContain("Ramesh Kumar ko 200 udhaar likh diya. Total baaki 300.");
    expect(said).toContain("Sold 10 kg Rice. 40 kg left in stock.");
    expect(said).toContain("Ramesh Kumar ko 300 rupaye ka reminder. Bhejun?");
    expect(said).toContain("Aaj ki bikri 800. Collection 600. Naya udhaar 200.");
    expect(dayTotals(store.get().entries)).toMatchObject({ sales: 800, collection: 600, newCredit: 200 });
    // Demo runs never count toward impact metrics.
    const s = impactStats(store.get().entries, store.get().events);
    expect(s.entries).toBe(0);
    expect(s.remindersSent).toBe(0);
  }, 15000);
});

describe("impact metrics", () => {
  beforeAll(async () => {
    await loadAll();
    engine.demoPauseMs = 0;
  });

  it("records voice vs typed, time to save, corrections and reminders that bring money in", async () => {
    engine.cancel();
    await resetAll();
    // The WhatsApp step opens a tab; there is no window in node.
    (globalThis as unknown as { window?: unknown }).window ??= { open: () => null };
    // Voice entry with one spoken correction.
    (engine as unknown as { beginCommand: (m: string) => void }).beginCommand("voice");
    await heard("Suresh ko 200 udhaar");
    await p.onAnswer("nahi, 250");
    await engine.confirmYes();
    // Typed entry.
    await engine.submitText("Lakshmi ko 100 udhaar");
    await engine.confirmYes();
    // Reminder by voice, then Lakshmi pays.
    await engine.submitText("Lakshmi ko reminder bhejo");
    await engine.confirmYes();
    await engine.submitText("Lakshmi ne 100 diye");
    await engine.confirmYes();

    const last = live().filter((e) => e.meta);
    expect(last.map((e) => e.meta!.input)).toEqual(["voice", "typed", "typed"]);
    expect(last[0].meta!.corrections).toBe(1);
    expect(last[0].amount).toBe(250);
    expect(last.every((e) => typeof e.meta!.ms === "number")).toBe(true);

    const s = impactStats(store.get().entries, store.get().events);
    expect(s).toMatchObject({ entries: 3, voice: 1, typed: 2, remindersSent: 1, collectedAfterReminders: 100 });
    expect(s.correctedShare).toBeCloseTo(1 / 3);
  });
});
