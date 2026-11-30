import { describe, expect, it } from "vitest";
import { classifyAnswer, pickOption } from "./yesno";

describe("yes / no", () => {
  it.each(["haan", "Haan ji", "sahi hai", "avunu", "yes", "हाँ", "అవును", "theek hai", "అవునండి", "సరేనండి", "సరే అండి", "ఓకే", "కరెక్ట్", "ओके", "यस", "करेक्ट", "हाँ जी"])("%s is yes", (s) => {
    expect(classifyAnswer(s).answer).toBe("yes");
  });
  it.each(["nahi", "kaadu", "no", "नहीं", "కాదు", "galat hai", "లేదు", "కాదండి", "వద్దండి"])("%s is no", (s) => {
    expect(classifyAnswer(s).answer).toBe("no");
  });
  it("correction keeps the rest", () => {
    expect(classifyAnswer("nahi, 250")).toEqual({ answer: "no", rest: "250" });
  });
  it("other", () => expect(classifyAnswer("kya bola").answer).toBe("other"));
});

describe("pick option", () => {
  const opts = ["Ramesh Kumar", "Ramesh Naidu"];
  it("by surname", () => expect(pickOption("Naidu", opts)).toBe("Ramesh Naidu"));
  it("by full name", () => expect(pickOption("Ramesh Kumar", opts)).toBe("Ramesh Kumar"));
  it("by ordinal", () => expect(pickOption("doosra wala", opts)).toBe("Ramesh Naidu"));
  it("Devanagari", () => expect(pickOption("नायडू", opts)).toBe("Ramesh Naidu"));
});
