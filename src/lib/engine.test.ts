import "fake-indexeddb/auto";
import { beforeAll, describe, expect, it } from "vitest";
import { loadAll, store } from "./db";
import { engine } from "./engine";
import { balanceOf } from "./ledger";

// onHeard is the single entry point for both speech and typed text.
type Heard = (purpose: string, text: string, conf: number, reason: string) => Promise<void>;
const heard = (text: string, conf: number) => (engine as unknown as { onHeard: Heard }).onHeard("command", text, conf, "silence");
const lakshmi = () => store.get().customers.find((c) => c.name === "Lakshmi")!;
const suresh = () => store.get().customers.find((c) => c.name === "Suresh")!;
const bal = (id: string) => balanceOf(id, store.get().entries);

describe("voice flow", () => {
  beforeAll(async () => {
    await loadAll();
  });

  it("low recogniser confidence still reaches the confirmation (no 'speak slower' loop)", async () => {
    // Chrome's te-IN / hi-IN recognisers often report ~0.4 for clear mixed speech.
    await heard("Lakshmi ki 200 baaki", 0.42);
    expect(engine.state.phase).toBe("confirm");
    expect(engine.state.draft).toMatchObject({ intent: "add_credit", customerName: "Lakshmi", amount: 200 });
    await engine.confirmYes();
    expect(bal(lakshmi().id)).toBe(200);
  });

  it("Telugu credit, confirmed with అవునండి", async () => {
    const before = bal(suresh().id);
    await heard("సురేష్ కి రెండు వందలు బాకీ", 0.31);
    expect(engine.state.phase).toBe("confirm");
    await (engine as unknown as { onAnswer: (t: string) => Promise<void> }).onAnswer("అవునండి");
    expect(bal(suresh().id)).toBe(before + 200);
  });

  it("'Lakshmi ne baaki de diya' settles the whole balance", async () => {
    await heard("Lakshmi ne baaki de diya", 0.5);
    expect(engine.state.phase).toBe("confirm");
    expect(engine.state.draft).toMatchObject({ intent: "record_payment", amount: 200, settle: true });
    expect(engine.state.message?.show).toBe("Lakshmi ne poora baaki 200 rupaye de diya, sahi hai?");
    await engine.confirmYes();
    expect(bal(lakshmi().id)).toBe(0);
    expect(engine.state.message?.show).toBe("Lakshmi ne 200 diye. Ab koi baaki nahi.");
  });

  it("Telugu settle: సురేష్ మొత్తం బాకీ కట్టేశాడు", async () => {
    const due = bal(suresh().id);
    await heard("సురేష్ మొత్తం బాకీ కట్టేశాడు", 0.4);
    expect(engine.state.draft).toMatchObject({ intent: "record_payment", amount: due, settle: true, lang: "te" });
    await engine.confirmYes();
    expect(bal(suresh().id)).toBe(0);
  });

  it("settling with nothing due just says so", async () => {
    await heard("Lakshmi paid her dues", 0.9);
    expect(engine.state.phase).toBe("done");
    expect(engine.state.message?.show).toBe("Lakshmi has no dues.");
  });

  it("'paise diye' asks how much; 'poora' answers with the balance", async () => {
    await heard("Ramesh Kumar ko 300 udhaar", 0.9);
    await engine.confirmYes();
    const rk = store.get().customers.find((c) => c.name === "Ramesh Kumar")!;
    const due = bal(rk.id);
    await heard("Ramesh Kumar ne paise diye", 0.9);
    expect(engine.state.phase).toBe("ask");
    await (engine as unknown as { onFill: (t: string) => Promise<void> }).onFill("poora");
    expect(engine.state.draft).toMatchObject({ amount: due, settle: true });
    await engine.confirmYes();
    expect(bal(rk.id)).toBe(0);
  });

  it("'kitne logon ka baaki hai' lists everyone who owes, largest first", async () => {
    await heard("kitne logon ka baaki hai", 0.4);
    expect(engine.state.phase).toBe("done");
    // Seed: Ramesh Naidu 450, Suresh paid off above, Lakshmi 0, Ramesh Kumar 0.
    expect(engine.state.message?.show).toBe("Sirf Ramesh Naidu 450 ka baaki hai.");
    await heard("Suresh ko 1200 udhaar", 0.9);
    await engine.confirmYes();
    await heard("how many people are yet to pay", 0.9);
    expect(engine.state.message?.show).toBe("2 people owe you, total 1,650. Highest: Suresh 1,200, Ramesh Naidu 450.");
    await heard("ఎంత మంది బాకీ ఉన్నారు", 0.4);
    expect(engine.state.message?.show).toBe("2 mandi baki unnaru, motham 1,650. Ekkuva: Suresh 1,200, Ramesh Naidu 450.");
  });
});

