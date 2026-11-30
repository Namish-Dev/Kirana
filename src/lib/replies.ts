/**
 * Spoken replies (under 15 words, simple numbers). `show` is the Roman text
 * shown on screen (as shopkeepers type on WhatsApp); `say` is what the
 * speech engine reads — native script for Hindi/Telugu voices, which sound far
 * more natural than reading Roman Hinglish.
 */
import type { Lang } from "./types";

type T = Record<Lang, [show: string, say?: string]>;

export const REPLIES = {
  confirm_add_credit: {
    hi: ["{name} ko {amt} rupaye udhaar, sahi hai?", "{name} को {amt} रुपये उधार, सही है?"],
    te: ["{name} ki {amt} rupayalu baki, correct aa?", "{name} కి {amt} రూపాయలు బాకీ, కరెక్ట్ ఆ?"],
    en: ["{name}, {amt} rupees credit. Correct?"],
  },
  confirm_add_credit_items: {
    hi: ["{name} ko {items} udhaar, {amt} rupaye. Sahi hai?", "{name} को {items} उधार, {amt} रुपये. सही है?"],
    te: ["{name} ki {items} baki, {amt} rupayalu. Correct aa?", "{name} కి {items} బాకీ, {amt} రూపాయలు. కరెక్ట్ ఆ?"],
    en: ["{name}, {items} on credit, {amt} rupees. Correct?"],
  },
  confirm_bill: {
    hi: ["{name}: {total} ka saaman, {paid} diye, {amt} udhaar. Sahi hai?", "{name}: {total} का सामान, {paid} दिए, {amt} उधार. सही है?"],
    te: ["{name}: {total} saamanu, {paid} ichharu, {amt} baki. Correct aa?", "{name}: {total} సామాను, {paid} ఇచ్చారు, {amt} బాకీ. కరెక్ట్ ఆ?"],
    en: ["{name}: bill {total}, paid {paid}, {amt} on credit. Correct?"],
  },
  done_bill: {
    hi: ["{paid} nakad, {amt} udhaar likha. {name} ka total baaki {bal}.", "{paid} नकद, {amt} उधार लिखा. {name} का टोटल बाकी {bal}."],
    te: ["{paid} cash, {amt} baki raasanu. {name} motham baki {bal}.", "{paid} క్యాష్, {amt} బాకీ రాశాను. {name} మొత్తం బాకీ {bal}."],
    en: ["Saved {paid} cash and {amt} credit. {name} now owes {bal}."],
  },
  confirm_record_payment: {
    hi: ["{name} ne {amt} rupaye diye, sahi hai?", "{name} ने {amt} रुपये दिए, सही है?"],
    te: ["{name} {amt} rupayalu ichadu, correct aa?", "{name} {amt} రూపాయలు ఇచ్చాడు, కరెక్ట్ ఆ?"],
    en: ["{name} paid {amt} rupees. Correct?"],
  },
  confirm_settle: {
    hi: ["{name} ne poora baaki {amt} rupaye de diya, sahi hai?", "{name} ने पूरा बाकी {amt} रुपये दे दिया, सही है?"],
    te: ["{name} motham baki {amt} rupayalu kattesaru, correct aa?", "{name} మొత్తం బాకీ {amt} రూపాయలు కట్టేశారు, కరెక్ట్ ఆ?"],
    en: ["{name} paid all dues, {amt} rupees. Correct?"],
  },
  confirm_cash_sale: {
    hi: ["{items} becha, {amt} rupaye. Sahi hai?", "{items} बेचा, {amt} रुपये. सही है?"],
    te: ["{items} ammanu, {amt} rupayalu. Correct aa?", "{items} అమ్మాను, {amt} రూపాయలు. కరెక్ట్ ఆ?"],
    en: ["Sold {items}, {amt} rupees. Correct?"],
  },
  confirm_restock: {
    hi: ["{items} stock mein jodna hai, sahi hai?", "{items} स्टॉक में जोड़ना है, सही है?"],
    te: ["{items} stock lo kalapali, correct aa?", "{items} స్టాక్ లో కలపాలి, కరెక్ట్ ఆ?"],
    en: ["Add {items} to stock. Correct?"],
  },
  confirm_undo: {
    hi: ["Pichli entry hatani hai: {desc}. Sahi hai?", "पिछली एंट्री हटानी है: {desc}. सही है?"],
    te: ["Chivari entry teeseyali: {desc}. Correct aa?", "చివరి ఎంట్రీ తీసేయాలి: {desc}. కరెక్ట్ ఆ?"],
    en: ["Remove last entry: {desc}. Correct?"],
  },
  confirm_send_reminder: {
    hi: ["{name} ko {amt} rupaye ka reminder. Bhejun?", "{name} को {amt} रुपये का रिमाइंडर. भेजूं?"],
    te: ["{name} ki {amt} rupayala reminder. Pampanaa?", "{name} కి {amt} రూపాయల రిమైండర్. పంపనా?"],
    en: ["Reminder to {name} for {amt} rupees. Send?"],
  },
  risky: {
    hi: ["Bada amount hai, {amt} rupaye. Pakka sahi hai?", "बड़ा अमाउंट है, {amt} रुपये. पक्का सही है?"],
    te: ["Pedda amount, {amt} rupayalu. Khachitanga correct aa?", "పెద్ద మొత్తం, {amt} రూపాయలు. ఖచ్చితంగా కరెక్ట్ ఆ?"],
    en: ["That is a big amount, {amt} rupees. Are you sure?"],
  },
  done_add_credit: {
    hi: ["{name} ko {amt} udhaar likh diya. Total baaki {bal}.", "{name} को {amt} उधार लिख दिया. टोटल बाकी {bal}."],
    te: ["{name} ki {amt} baki raasanu. Motham baki {bal}.", "{name} కి {amt} బాకీ రాశాను. మొత్తం బాకీ {bal}."],
    en: ["Added {amt} credit for {name}. Total due {bal}."],
  },
  done_record_payment: {
    hi: ["{name} ne {amt} diye. Ab baaki {bal} hai.", "{name} ने {amt} दिए. अब बाकी {bal} है."],
    te: ["{name} {amt} ichadu. Inka baki {bal}.", "{name} {amt} ఇచ్చాడు. ఇంకా బాకీ {bal}."],
    en: ["{name} paid {amt}. Now due {bal}."],
  },
  done_settle: {
    hi: ["{name} ne {amt} diye. Ab koi baaki nahi.", "{name} ने {amt} दिए. अब कोई बाकी नहीं."],
    te: ["{name} {amt} kattesaru. Inka baki ledu.", "{name} {amt} కట్టేశారు. ఇంకా బాకీ లేదు."],
    en: ["{name} paid {amt}. No dues left."],
  },
  balance: {
    hi: ["{name} ka {bal} rupaye baaki hai.", "{name} का {bal} रुपये बाकी है."],
    te: ["{name} ki {bal} rupayalu baki undi.", "{name} కి {bal} రూపాయలు బాకీ ఉంది."],
    en: ["{name} owes {bal} rupees."],
  },
  balance_zero: {
    hi: ["{name} ka koi baaki nahi hai.", "{name} का कोई बाकी नहीं है."],
    te: ["{name} ki baki ledu.", "{name} కి బాకీ లేదు."],
    en: ["{name} has no dues."],
  },
  dues_list: {
    hi: ["{n} logon ka baaki hai, total {t}. Sabse zyada: {top}.", "{n} लोगों का बाकी है, टोटल {t}. सबसे ज़्यादा: {top}."],
    te: ["{n} mandi baki unnaru, motham {t}. Ekkuva: {top}.", "{n} మంది బాకీ ఉన్నారు, మొత్తం {t}. ఎక్కువ: {top}."],
    en: ["{n} people owe you, total {t}. Highest: {top}."],
  },
  dues_list_one: {
    hi: ["Sirf {top} ka baaki hai.", "सिर्फ {top} का बाकी है."],
    te: ["{top} ki maatrame baki undi.", "{top} కి మాత్రమే బాకీ ఉంది."],
    en: ["Only {top} owes you."],
  },
  dues_list_none: {
    hi: ["Kisi ka koi baaki nahi hai.", "किसी का कोई बाकी नहीं है."],
    te: ["Evariki baki ledu.", "ఎవరికీ బాకీ లేదు."],
    en: ["Nobody owes you anything."],
  },
  done_cash_sale: {
    hi: ["{items} becha. Stock mein {stock} bacha hai.", "{items} बेचा. स्टॉक में {stock} बचा है."],
    te: ["{items} ammanu. Stock lo {stock} undi.", "{items} అమ్మాను. స్టాక్ లో {stock} ఉంది."],
    en: ["Sold {items}. {stock} left in stock."],
  },
  done_cash_sale_amount: {
    hi: ["{amt} rupaye ki bikri likh di.", "{amt} रुपये की बिक्री लिख दी."],
    te: ["{amt} rupayala ammakam raasanu.", "{amt} రూపాయల అమ్మకం రాశాను."],
    en: ["Recorded a sale of {amt} rupees."],
  },
  done_restock: {
    hi: ["{items} jod diya. Ab total {stock}.", "{items} जोड़ दिया. अब टोटल {stock}."],
    te: ["{items} kalipanu. Ippudu motham {stock}.", "{items} కలిపాను. ఇప్పుడు మొత్తం {stock}."],
    en: ["Added {items}. Now {stock} in total."],
  },
  stock_low: {
    hi: ["{item} {stock} bacha hai, limit se kam hai. Order karna hai?", "{item} {stock} बचा है, लिमिट से कम है. ऑर्डर करना है?"],
    te: ["{item} {stock} undi, limit kanna takkuva. Order cheyyala?", "{item} {stock} ఉంది, లిమిట్ కంటే తక్కువ. ఆర్డర్ చేయాలా?"],
    en: ["{item}: {stock} left, below limit. Place an order?"],
  },
  stock_ok: {
    hi: ["{item} {stock} bacha hai.", "{item} {stock} बचा है."],
    te: ["{item} {stock} undi.", "{item} {stock} ఉంది."],
    en: ["{item}: {stock} in stock."],
  },
  summary: {
    hi: ["Aaj ki bikri {s}. Collection {c}. Naya udhaar {u}.", "आज की बिक्री {s}. कलेक्शन {c}. नया उधार {u}."],
    te: ["Eeroju ammakalu {s}. Vasulu {c}. Kotha baki {u}.", "ఈరోజు అమ్మకాలు {s}. వసూలు {c}. కొత్త బాకీ {u}."],
    en: ["Today's sales {s}. Collection {c}. New credit {u}."],
  },
  done_undo: {
    hi: ["Pichli entry hata di.", "पिछली एंट्री हटा दी."],
    te: ["Chivari entry teesesanu.", "చివరి ఎంట్రీ తీసేశాను."],
    en: ["Last entry removed."],
  },
  whatsapp: {
    hi: ["WhatsApp khol raha hoon.", "व्हाट्सऐप खोल रहा हूं."],
    te: ["WhatsApp teruchutunnanu.", "వాట్సాప్ తెరుస్తున్నాను."],
    en: ["Opening WhatsApp."],
  },
  unknown: {
    hi: ["Samajh nahi aaya, phir se boliye.", "समझ नहीं आया, फिर से बोलिए."],
    te: ["Ardham kaaledu, malli cheppandi.", "అర్థం కాలేదు, మళ్ళీ చెప్పండి."],
    en: ["Sorry, I didn't get that. Please say it again."],
  },
  slower: {
    hi: ["Saaf sunai nahi diya, ek baar phir boliye.", "साफ़ सुनाई नहीं दिया, एक बार फिर बोलिए."],
    te: ["Sariga vinapadaledu, malli cheppandi.", "సరిగ్గా వినపడలేదు, మళ్ళీ చెప్పండి."],
    en: ["I couldn't hear that clearly. Please say it again."],
  },
  retry: {
    hi: ["Theek hai, dobara boliye.", "ठीक है, दोबारा बोलिए."],
    te: ["Sare, malli cheppandi.", "సరే, మళ్ళీ చెప్పండి."],
    en: ["Okay, please say it again."],
  },
  yesno: {
    hi: ["Haan ya nahi?", "हां या नहीं?"],
    te: ["Avuna kaada?", "అవునా కాదా?"],
    en: ["Yes or no?"],
  },
  cancelled: {
    hi: ["Cancel kar diya.", "कैंसल कर दिया."],
    te: ["Cancel chesanu.", "క్యాన్సిల్ చేశాను."],
    en: ["Cancelled."],
  },
  which: {
    hi: ["{options}?", "{options}?"],
    te: ["{options}?", "{options}?"],
    en: ["{options}?"],
  },
  ask_amount: {
    hi: ["Kitne rupaye?", "कितने रुपये?"],
    te: ["Entha rupayalu?", "ఎన్ని రూపాయలు?"],
    en: ["How much, in rupees?"],
  },
  ask_party: {
    hi: ["Kis customer ka?", "किस कस्टमर का?"],
    te: ["Evari peru?", "ఎవరి పేరు?"],
    en: ["Which customer?"],
  },
  ask_qty: {
    hi: ["Kitna {item}?", "कितना {item}?"],
    te: ["{item} entha?", "{item} ఎంత?"],
    en: ["How much {item}?"],
  },
  ask_item: {
    hi: ["Kaunsa saaman? {word} list mein nahi hai.", "कौन सा सामान? {word} लिस्ट में नहीं है."],
    te: ["Ee saamanu? {word} list lo ledu.", "ఏ సామాను? {word} లిస్ట్ లో లేదు."],
    en: ["Which item? {word} is not in the list."],
  },
  nothing_to_undo: {
    hi: ["Hatane ke liye koi entry nahi.", "हटाने के लिए कोई एंट्री नहीं."],
    te: ["Teeseyadaniki entry ledu.", "తీసేయడానికి ఎంట్రీ లేదు."],
    en: ["Nothing to undo."],
  },
  no_dues: {
    hi: ["{name} ka koi baaki nahi, reminder ki zaroorat nahi.", "{name} का कोई बाकी नहीं, रिमाइंडर की ज़रूरत नहीं."],
    te: ["{name} ki baki ledu, reminder avasaram ledu.", "{name} కి బాకీ లేదు, రిమైండర్ అవసరం లేదు."],
    en: ["{name} has no dues, no reminder needed."],
  },
  not_enough_stock: {
    hi: ["Dhyan dein, {item} stock sirf {stock} hai.", "ध्यान दें, {item} स्टॉक सिर्फ {stock} है."],
    te: ["Gamaninchandi, {item} stock {stock} maatrame undi.", "గమనించండి, {item} స్టాక్ {stock} మాత్రమే ఉంది."],
    en: ["Note: only {stock} of {item} in stock."],
  },
  okay: {
    hi: ["Theek hai.", "ठीक है."],
    te: ["Sare.", "సరే."],
    en: ["Okay."],
  },
  order_open: {
    hi: ["Order ka message khol raha hoon.", "ऑर्डर का मैसेज खोल रहा हूं."],
    te: ["Order message teruchutunnanu.", "ఆర్డర్ మెసేజ్ తెరుస్తున్నాను."],
    en: ["Opening the order message."],
  },
} satisfies Record<string, T>;

export type ReplyKey = keyof typeof REPLIES;

/** A placeholder value can differ between the on-screen and spoken version. */
export type PVal = string | number | { show: string; say: string };

export interface Reply {
  show: string;
  say: string;
  lang: Lang;
}

function fill(tpl: string, params: Record<string, PVal>, which: "show" | "say"): string {
  return tpl.replace(/\{(\w+)\}/g, (_, k) => {
    const v = params[k];
    if (v === undefined) return "";
    if (typeof v === "object") return v[which];
    return String(v);
  });
}

export function reply(key: ReplyKey, lang: Lang, params: Record<string, PVal> = {}): Reply {
  const [show, say] = (REPLIES[key] as T)[lang];
  return { show: fill(show, params, "show"), say: fill(say ?? show, params, "say"), lang };
}

const UNIT_SAY: Record<string, Record<Lang, string>> = {
  kg: { en: "kg", hi: "किलो", te: "కిలో" },
  litre: { en: "litre", hi: "लीटर", te: "లీటర్" },
  packet: { en: "packets", hi: "पैकेट", te: "ప్యాకెట్లు" },
  piece: { en: "pieces", hi: "पीस", te: "పీసులు" },
};

export function qtyText(qty: number, unit: string, label: { show: string; say: string } | null, lang: Lang): { show: string; say: string } {
  const q = Number.isInteger(qty) ? String(qty) : String(Math.round(qty * 100) / 100);
  const u = unit === "packet" ? (qty === 1 ? "packet" : "packets") : unit === "piece" ? "pcs" : unit;
  const uSay = UNIT_SAY[unit]?.[lang] ?? unit;
  return {
    show: label ? `${q} ${u} ${label.show}` : `${q} ${u}`,
    say: label ? `${q} ${uSay} ${label.say}` : `${q} ${uSay}`,
  };
}
