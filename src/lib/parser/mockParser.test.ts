import { describe, expect, it } from "vitest";
import { mockParse } from "./mockParser";
import { buildVocabulary } from "../vocab";
import { SEED_CUSTOMERS, SEED_ITEMS } from "../seed";
import { findNumbers } from "../numbers";
import { tokenize } from "../text";

const vocab = buildVocabulary(SEED_CUSTOMERS, SEED_ITEMS);
const num = (s: string) => findNumbers(tokenize(s)).map((n) => n.value);

describe("number words", () => {
  it("Hindi: do sau = 200", () => expect(num("do sau")).toEqual([200]));
  it("Telugu: rendu vandalu = 200", () => expect(num("rendu vandalu")).toEqual([200]));
  it("English: two hundred = 200", () => expect(num("two hundred")).toEqual([200]));
  it("compound forms", () => {
    expect(num("dedh sau")).toEqual([150]);
    expect(num("dhai sau")).toEqual([250]);
    expect(num("rendu vandala yabhai")).toEqual([250]);
    expect(num("do sau pachas")).toEqual([250]);
    expect(num("ek hazaar do sau")).toEqual([1200]);
    expect(num("saadhe teen")).toEqual([3.5]);
    expect(num("iravai aidu")).toEqual([25]);
    expect(num("two hundred fifty")).toEqual([250]);
    expect(num("aidu vandalu")).toEqual([500]);
    expect(num("rendu velu")).toEqual([2000]);
  });
  it("tolerates recogniser spellings", () => {
    expect(num("rendu vandulu")).toEqual([200]);
    expect(num("rendu vandhalu")).toEqual([200]);
    expect(num("do hajar")).toEqual([2000]);
    expect(num("aidhu vandala")).toEqual([500]);
    expect(num("Vandana")).toEqual([]);
  });
  it("digits, rupee sign and grouping", () => {
    expect(num("₹4,200")).toEqual([4200]);
    expect(num("10kg")).toEqual([10]);
    expect(num("2.5 litre")).toEqual([2.5]);
  });
  it("native scripts", () => {
    expect(num("दो सौ")).toEqual([200]);
    expect(num("రెండు వందలు")).toEqual([200]);
    expect(num("२००")).toEqual([200]);
  });
});

describe("demo sentences", () => {
  it("Ramesh Kumar ko 200 udhaar", () => {
    const r = mockParse("Ramesh Kumar ko 200 udhaar", vocab);
    expect(r.intent).toBe("add_credit");
    expect(r.party).toBe("Ramesh Kumar");
    expect(r.amount).toBe(200);
    expect(r.language_detected).toBe("hi");
    expect(r.needs_clarification).toBe(false);
    expect(r.confidence).toBeGreaterThanOrEqual(0.6);
  });

  it("10 kg rice sold", () => {
    const r = mockParse("10 kg rice sold", vocab);
    expect(r.intent).toBe("cash_sale");
    expect(r.items).toEqual([{ name: "rice", qty: 10, unit: "kg" }]);
    expect(r.language_detected).toBe("en");
    expect(r.needs_clarification).toBe(false);
  });

  it("Ramesh ko reminder bhejo (uses the recently mentioned Ramesh)", () => {
    const r = mockParse("Ramesh ko reminder bhejo", vocab, { lastParty: "Ramesh Kumar" });
    expect(r.intent).toBe("send_reminder");
    expect(r.party).toBe("Ramesh Kumar");
    expect(r.language_detected).toBe("hi");
  });

  it("Ramesh ko reminder bhejo (no context -> asks which Ramesh)", () => {
    const r = mockParse("Ramesh ko reminder bhejo", vocab);
    expect(r.intent).toBe("send_reminder");
    expect(r.party).toBeNull();
    expect(r.needs_clarification).toBe(true);
    expect(r.party_candidates?.sort()).toEqual(["Ramesh Kumar", "Ramesh Naidu"]);
  });

  it("Aaj ka hisaab", () => {
    const r = mockParse("Aaj ka hisaab", vocab);
    expect(r.intent).toBe("daily_summary");
    expect(r.language_detected).toBe("hi");
  });
});

describe("other intents and languages", () => {
  it("number words inside a sentence; 'likh do' is not 2", () => {
    const r = mockParse("Ramesh Kumar ko do sau udhaar likh do", vocab);
    expect(r.intent).toBe("add_credit");
    expect(r.amount).toBe(200);
  });
  it("Telugu romanised: Suresh ki rendu vandalu baki", () => {
    const r = mockParse("Suresh ki rendu vandalu baki", vocab);
    expect(r.intent).toBe("add_credit");
    expect(r.party).toBe("Suresh");
    expect(r.amount).toBe(200);
    expect(r.language_detected).toBe("te");
  });
  it("Telugu sentence as the user said it", () => {
    const r = mockParse("Lakshmi ki rendu vandulu baki unnayi", vocab);
    expect(r.intent).toBe("add_credit");
    expect(r.party).toBe("Lakshmi");
    expect(r.amount).toBe(200);
    expect(r.language_detected).toBe("te");
  });
  it("Telugu script", () => {
    const r = mockParse("సురేష్ కి రెండు వందలు బాకీ", vocab);
    expect(r.intent).toBe("add_credit");
    expect(r.party).toBe("Suresh");
    expect(r.amount).toBe(200);
    expect(r.language_detected).toBe("te");
  });
  it("Devanagari", () => {
    const r = mockParse("रमेश कुमार को 200 उधार", vocab);
    expect(r.intent).toBe("add_credit");
    expect(r.party).toBe("Ramesh Kumar");
    expect(r.amount).toBe(200);
    expect(r.language_detected).toBe("hi");
  });
  it("payment", () => {
    const r = mockParse("Ramesh Naidu ne 100 diye", vocab);
    expect(r.intent).toBe("record_payment");
    expect(r.party).toBe("Ramesh Naidu");
    expect(r.amount).toBe(100);
  });
  it("payment in Devanagari", () => {
    const r = mockParse("रमेश नायडू ने 100 दिए", vocab);
    expect(r.intent).toBe("record_payment");
    expect(r.party).toBe("Ramesh Naidu");
    expect(r.amount).toBe(100);
  });
  it("check balance", () => {
    const r = mockParse("Suresh ka kitna baaki hai", vocab);
    expect(r.intent).toBe("check_balance");
    expect(r.party).toBe("Suresh");
  });
  it("restock with alias", () => {
    const r = mockParse("50 kilo aata aaya", vocab);
    expect(r.intent).toBe("restock");
    expect(r.items).toEqual([{ name: "atta", qty: 50, unit: "kg" }]);
  });
  it("check stock", () => {
    const r = mockParse("dal kitna bacha hai", vocab);
    expect(r.intent).toBe("check_stock");
    expect(r.items[0].name).toBe("toor dal");
  });
  it("Telugu sale with alias biyyam", () => {
    const r = mockParse("5 kilo biyyam ammanu", vocab);
    expect(r.intent).toBe("cash_sale");
    expect(r.items).toEqual([{ name: "rice", qty: 5, unit: "kg" }]);
    expect(r.language_detected).toBe("te");
  });
  it("credit with items", () => {
    const r = mockParse("Lakshmi ko 2 kilo cheeni udhaar", vocab);
    expect(r.intent).toBe("add_credit");
    expect(r.party).toBe("Lakshmi");
    expect(r.items).toEqual([{ name: "sugar", qty: 2, unit: "kg" }]);
  });
  it("new customer name", () => {
    const r = mockParse("Raju ko 300 udhaar", vocab);
    expect(r.intent).toBe("add_credit");
    expect(r.party).toBe("Raju");
    expect(r.amount).toBe(300);
  });
  it("undo", () => {
    expect(mockParse("undo", vocab).intent).toBe("undo");
    expect(mockParse("cancel last", vocab).intent).toBe("undo");
  });
  it("gibberish is unknown with low confidence", () => {
    const r = mockParse("hello there how are you", vocab);
    expect(r.intent).toBe("unknown");
    expect(r.confidence).toBeLessThan(0.6);
  });
});

describe("Telugu credit in native script", () => {
  it.each([
    ["లక్ష్మి కి 200 బాకీ", "Lakshmi", 200],
    ["లక్ష్మికి రెండు వందలు బాకీ", "Lakshmi", 200],
    ["లక్ష్మి గారికి 200 అప్పు", "Lakshmi", 200], // "appu" is credit, not the item "pappu"
    ["సురేష్‌కి 500 బాకీ", "Suresh", 500], // case ending fused onto the name
    ["సురేష్ గారికి 500 బాకీ రాసుకో", "Suresh", 500],
  ])("%s", (s, party, amount) => {
    const r = mockParse(s, vocab);
    expect(r).toMatchObject({ intent: "add_credit", party, amount, language_detected: "te" });
  });
});

describe("customer paid their dues", () => {
  it.each([
    "Lakshmi ne baaki de diya",
    "Lakshmi ne saara udhaar chuka diya",
    "लक्ष्मी ने पूरा बाकी दे दिया",
    "Lakshmi paid her dues",
    "Lakshmi cleared her dues",
    "Lakshmi paid full",
    "Suresh ne hisaab clear kar diya",
    "లక్ష్మి బాకీ కట్టింది",
    "లక్ష్మి బాకీ తీర్చింది",
    "సురేష్ మొత్తం బాకీ కట్టేశాడు",
    "Suresh motham baki teerchadu",
  ])("%s -> settle full balance", (s) => {
    const r = mockParse(s, vocab);
    expect(r.intent).toBe("record_payment");
    expect(r.settle).toBe(true);
    expect(r.amount).toBeNull();
    expect(r.needs_clarification).toBe(false);
  });
  it.each([
    ["Lakshmi ne 200 baaki diye", 200],
    ["లక్ష్మి 200 బాకీ ఇచ్చింది", 200],
    ["Lakshmi paid 200", 200],
  ])("%s -> partial payment, not credit", (s, amount) => {
    const r = mockParse(s, vocab);
    expect(r).toMatchObject({ intent: "record_payment", amount, settle: false });
  });
  it("payment without amount asks how much", () => {
    const r = mockParse("లక్ష్మి డబ్బులు ఇచ్చింది", vocab);
    expect(r).toMatchObject({ intent: "record_payment", amount: null, missing: "amount", settle: false });
  });
  it("questions stay balance checks", () => {
    expect(mockParse("Suresh ka poora baaki kitna hai", vocab).intent).toBe("check_balance");
    expect(mockParse("లక్ష్మి కి బాకీ ఎంత", vocab).intent).toBe("check_balance");
  });
  it("credit given with 'ko ... diya' stays credit", () => {
    expect(mockParse("Ramesh Kumar ko 200 udhaar diya", vocab).intent).toBe("add_credit");
  });
  it("ambiguous name asks which customer", () => {
    const r = mockParse("Ramesh ne poora baaki de diya", vocab);
    expect(r).toMatchObject({ intent: "record_payment", settle: true, party: null, missing: "party" });
  });
});

describe("who still owes money", () => {
  it.each([
    "kitne logon ka baaki hai",
    "kaun kaun baaki hai",
    "kis kis ka udhaar baaki hai",
    "total baaki kitna hai",
    "कितने लोगों का बाकी है",
    "how many people are yet to pay",
    "who owes me money",
    "who has pending dues",
    "evariki baki undi",
    "ఎవరికి బాకీ ఉంది",
    "ఎంత మంది బాకీ ఉన్నారు",
    "motham baki entha",
  ])("%s -> list_dues", (s) => {
    const r = mockParse(s, vocab);
    expect(r.intent).toBe("list_dues");
    expect(r.party).toBeNull();
    expect(r.needs_clarification).toBe(false);
  });
  it.each([
    "Ramesh Naidu ka kitna baaki hai",
    "how much does Ramesh Naidu still owe",
    "రమేష్ నాయుడు కి బాకీ ఎంత", // Telugu "nayudu" = Naidu
    "रमेश नायडू का कितना बाकी है",
  ])("%s -> Ramesh Naidu's balance", (s) => {
    expect(mockParse(s, vocab)).toMatchObject({ intent: "check_balance", party: "Ramesh Naidu" });
  });
});

describe("bill paid partly now, rest on credit", () => {
  it.each([
    ["Ramesh Kumar 200 kurkure and 100 udhar", 200, 100],
    ["Ramesh Kumar ne 200 ka kurkure liya 100 udhaar", 200, 100],
    ["Suresh 200 rupaye ka saaman 100 udhaar", 200, 100],
    ["Lakshmi 500 ka saman, 300 diye", 500, 200],
    ["Suresh 200 diye 100 baaki", 300, 100],
    ["Suresh 200 ka saman liya 100 diye 100 baaki", 200, 100],
    ["సురేష్ 300 సామాను 100 బాకీ", 300, 100],
    ["Lakshmi bought for 400 and 150 credit", 400, 150],
  ])("%s -> bill %i, credit %i", (s, total, credit) => {
    const r = mockParse(s, vocab);
    expect(r).toMatchObject({ intent: "add_credit", amount: credit, bill_total: total, items: [] });
  });
  it("no name: still splits, then asks whose", () => {
    const r = mockParse("200 kurkure and 100 udhar", vocab);
    expect(r).toMatchObject({ intent: "add_credit", amount: 100, bill_total: 200, missing: "party" });
  });
  it("single amounts are unchanged", () => {
    expect(mockParse("Lakshmi ki 200 baaki", vocab).bill_total).toBeNull();
    expect(mockParse("Lakshmi ne 200 baaki diye", vocab)).toMatchObject({ intent: "record_payment", amount: 200 });
    expect(mockParse("Lakshmi ko 2 kilo cheeni udhaar", vocab).items).toEqual([{ name: "sugar", qty: 2, unit: "kg" }]);
  });
});
