import "fake-indexeddb/auto";
import { beforeAll, describe, expect, it } from "vitest";
import { loadAll, store } from "./db";
import { buildVocabulary } from "./vocab";
import { mockParse } from "./parser/mockParser";
import { buildDraft, saveDraft, summaryReply, reminderMessage, waLink } from "./actions";
import { balanceOf, dayTotals, gstRows, stockOf } from "./ledger";

const vocab = () => buildVocabulary(store.get().customers, store.get().items);

describe("demo sentences update the data", () => {
  beforeAll(async () => {
    await loadAll();
  });

  it("runs the four demo sentences end to end within 2 s", async () => {
    const t0 = performance.now();

    // 1. Ramesh Kumar ko 200 udhaar
    let d = buildDraft(mockParse("Ramesh Kumar ko 200 udhaar", vocab()), "");
    let r = await saveDraft(d);
    const rk = store.get().customers.find((c) => c.name === "Ramesh Kumar")!;
    expect(balanceOf(rk.id, store.get().entries)).toBe(300);
    expect(r.show).toBe("Ramesh Kumar ko 200 udhaar likh diya. Total baaki 300.");

    // 2. 10 kg rice sold
    d = buildDraft(mockParse("10 kg rice sold", vocab()), "");
    expect(d.amount).toBe(600);
    r = await saveDraft(d);
    const rice = store.get().items.find((i) => i.name === "rice")!;
    expect(stockOf(rice, store.get().entries)).toBe(40);
    expect(r.show).toBe("Sold 10 kg Rice. 40 kg left in stock.");

    // 3. Ramesh ko reminder bhejo (Ramesh Kumar was just mentioned)
    const p = mockParse("Ramesh ko reminder bhejo", vocab(), { lastParty: "Ramesh Kumar" });
    expect(p.party).toBe("Ramesh Kumar");
    const msg = reminderMessage(rk, 300, "hi");
    expect(msg).toContain("₹300");
    expect(msg).toContain("upi://pay?pa=");
    expect(waLink(rk.phone, msg)).toMatch(/^https:\/\/wa\.me\/91\d{10}\?text=/);

    // 4. Aaj ka hisaab
    const t = dayTotals(store.get().entries);
    expect(t).toMatchObject({ sales: 800, collection: 600, newCredit: 200 });
    expect(summaryReply("hi").show).toBe("Aaj ki bikri 800. Collection 600. Naya udhaar 200.");

    expect(performance.now() - t0).toBeLessThan(2000);
  });

  it("produces GST rows with CGST/SGST split", () => {
    const now = new Date();
    const rows = gstRows(store.get().entries, store.get().items, now.getFullYear(), now.getMonth());
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ hsn: "1006", gstRate: 5, total: 600, taxableValue: 571.43 });
    expect(rows[0].cgst + rows[0].sgst).toBeCloseTo(28.57, 2);
    expect(rows[0].invoiceNo).toMatch(/^INV-\d{4}-0001$/);
  });
});
