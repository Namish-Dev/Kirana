/**
 * Voice flow state machine.
 *
 *  idle → listening → thinking → (pick | ask) → confirm → [risky] → saved → idle
 *
 * Nothing is written without an explicit yes. Spoken corrections ("nahi, 250")
 * edit the draft and re-confirm. Silence or an unclear answer asks once
 * "Haan ya nahi?", then cancels.
 */
import type { Lang, ParseContext } from "./types";
import { logEvent, resetAll, saveSettings, store } from "./db";
import { buildVocabulary } from "./vocab";
import { parseUtterance, mockParse } from "./parser";
import { mentionsFullAmount } from "./parser/mockParser";
import {
  balanceReply,
  buildDraft,
  confirmPrompt,
  customerBalance,
  duesListReply,
  findCustomerByName,
  findItem,
  isRisky,
  lastLiveEntry,
  learnCustomerAlias,
  learnItemAlias,
  missingField,
  orderMessage,
  recomputeAmount,
  reminderMessage,
  saveDraft,
  stockReply,
  summaryReply,
  waLink,
  type Draft,
} from "./actions";
import { balanceOf } from "./ledger";
import { reply, type Reply, type ReplyKey } from "./replies";
import { classifyAnswer, pickOption } from "./yesno";
import { listen, sttSupported, isAndroid, getRecognitionCtor, type ListenHandle } from "./speech/stt";
import { cancelSpeech, speak } from "./speech/tts";
import { openMic, sounds, unlockAudio, type MicHandle } from "./speech/audio";
import { findNumbers } from "./numbers";
import { tokenize } from "./text";

export type Phase = "idle" | "listening" | "thinking" | "speaking" | "confirm" | "risky" | "pick" | "ask" | "done";
type Purpose = "command" | "answer" | "pick" | "fill";

export interface ReminderPreview {
  name: string;
  phone: string;
  text: string;
  url: string;
  amount: number;
}

export interface EngineState {
  phase: Phase;
  listening: boolean;
  purpose: Purpose;
  interim: string;
  transcript: string;
  draft: Draft | null;
  message: Reply | null;
  tone: "info" | "success" | "error" | "question";
  reminder: ReminderPreview | null;
  order: { itemId: string; url: string } | null;
  analyser: AnalyserNode | null;
  demoRunning: boolean;
  supported: boolean;
  lastSource: "mock" | "llm" | null;
  /** Set when the recogniser returned too little, e.g. Telugu spoken while listening in English. */
  langHint: boolean;
}

const LOCALE: Record<Lang, string> = { te: "te-IN", hi: "hi-IN", en: "en-IN" };

class VoiceEngine {
  state: EngineState = {
    phase: "idle",
    listening: false,
    purpose: "command",
    interim: "",
    transcript: "",
    draft: null,
    message: null,
    tone: "info",
    reminder: null,
    order: null,
    analyser: null,
    demoRunning: false,
    supported: typeof window !== "undefined" ? sttSupported() : false,
    lastSource: null,
    langHint: false,
  };
  private listeners = new Set<() => void>();
  private handle: ListenHandle | null = null;
  private mic: MicHandle | null = null;
  private flow = 0; // bumps on every new user action; stale async work checks it
  private answerStrikes = 0;
  private commandRetries = 0;
  private lastParty: string | null = null;
  private lastLang: Lang | null = null;
  private auto = false; // demo mode: auto-answer yes
  /** Pause between demo sentences (ms); tests set it to 0. */
  demoPauseMs: number | null = null;
  private riskyAt = 0; // when the "big amount, sure?" question was raised
  // Impact metrics for the command in progress.
  private cmdStart = 0;
  private cmdMode: "voice" | "typed" | "demo" = "voice";
  private corrections = 0;
  private beginCommand(mode: "voice" | "typed" | "demo") {
    this.cmdStart = Date.now();
    this.cmdMode = mode;
    this.corrections = 0;
  }

  subscribe(fn: () => void) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }
  private set(p: Partial<EngineState>) {
    this.state = { ...this.state, ...p };
    this.listeners.forEach((l) => l());
  }

  private settings() {
    return store.get().settings;
  }
  private vocab() {
    const d = store.get();
    return buildVocabulary(d.customers, d.items);
  }
  private replyLang(): Lang {
    return this.lastLang ?? this.settings().uiLang;
  }
  private recognitionLang(): string {
    const s = this.settings();
    if (s.voiceLang !== "auto") return LOCALE[s.voiceLang];
    return LOCALE[s.uiLang];
  }

  // ------------------------------------------------------------ speaking
  private async say(r: Reply, tone: EngineState["tone"] = "info") {
    const id = this.flow;
    this.set({ message: r, tone });
    await speak(r.say, r.show, r.lang, this.settings().speakReplies);
    return id === this.flow;
  }
  private async sayKey(key: ReplyKey, tone: EngineState["tone"] = "info", params = {}) {
    return this.say(reply(key, this.replyLang(), params), tone);
  }

  // ------------------------------------------------------------ mic
  /** Start listening. Called by mic tap, Space/Ctrl+M press, or the flow itself. */
  async startListening(purpose: Purpose = this.defaultPurpose(), held = false) {
    unlockAudio();
    if (this.state.listening) return;
    if (!this.state.supported) {
      this.set({ message: { show: "Voice is not supported in this browser. Type below.", say: "", lang: "en" }, tone: "error" });
      return;
    }
    cancelSpeech();
    if (purpose === "command") {
      this.flow++;
      this.beginCommand("voice");
      this.set({ draft: null, reminder: null, order: null, transcript: "", message: null });
    }
    const pushToTalk = held || this.settings().pushToTalk;
    // Noise-suppressed mic for the waveform; also fed to recognition where supported.
    const Ctor = getRecognitionCtor();
    const trackInputSupported = !!Ctor && "processLocally" in (Ctor as unknown as { prototype: object }).prototype;
    if (!isAndroid() || trackInputSupported) {
      if (!this.mic) this.mic = await openMic();
    }
    sounds.listen();
    this.set({ listening: true, purpose, interim: "", phase: purpose === "command" ? "listening" : this.state.phase, analyser: this.mic?.analyser ?? null });
    const track = trackInputSupported ? this.mic?.stream.getAudioTracks()[0] ?? null : null;
    this.handle = listen({
      lang: this.recognitionLang(),
      pushToTalk,
      silenceMs: 1500,
      noSpeechMs: purpose === "command" ? 8000 : 6000,
      track,
      onInterim: (t) => this.set({ interim: t }),
      onDone: (text, conf, reason, err) => {
        this.handle = null;
        this.releaseMic();
        this.set({ listening: false, interim: "" });
        void this.onHeard(purpose, text, conf, reason, err);
      },
    });
  }

  /** Key/button released: finish capture. */
  stopListening() {
    if (this.handle) {
      sounds.stop();
      this.handle.stop();
    }
  }

  private releaseMic() {
    // Keep the mic open on desktop for snappy re-listen; close on Android to free it.
    if (isAndroid() && this.mic) {
      this.mic.stop();
      this.mic = null;
    }
  }

  private defaultPurpose(): Purpose {
    const p = this.state.phase;
    if (p === "confirm" || p === "risky") return "answer";
    if (p === "pick") return "pick";
    if (p === "ask") return "fill";
    return "command";
  }

  /** Switch the recogniser language (te-IN / hi-IN / en-IN) and listen again if it was in use. */
  async setListeningLang(lang: Lang) {
    const wasListening = this.state.listening && this.state.purpose === "command";
    const retry = this.state.langHint;
    await saveSettings({ ...this.settings(), voiceLang: lang });
    if (wasListening) {
      this.handle?.abort();
      this.handle = null;
      this.set({ listening: false, interim: "" });
    }
    this.set({ langHint: false });
    if (wasListening || retry) void this.startListening("command");
  }

  currentListeningLang(): Lang {
    const s = this.settings();
    return s.voiceLang === "auto" ? s.uiLang : s.voiceLang;
  }

  /** Toggle for the big mic button (tap mode). */
  toggleMic() {
    if (this.state.listening) this.stopListening();
    else void this.startListening();
  }

  // ------------------------------------------------------------ input
  /** Typed text goes through exactly the same path as speech. */
  async submitText(text: string) {
    unlockAudio();
    if (!text.trim()) return;
    this.handle?.abort();
    this.handle = null;
    const purpose = this.defaultPurpose();
    if (purpose === "command") {
      this.flow++;
      this.beginCommand("typed");
      this.set({ draft: null, reminder: null, order: null });
    }
    await this.onHeard(purpose, text.trim(), 1, "stopped");
  }

  private async onHeard(purpose: Purpose, text: string, conf: number, reason: string, err?: string) {
    if (reason === "error" && !text) {
      const msg = err === "not-allowed" || err === "service-not-allowed" ? "Mic permission denied. Allow the microphone or type below." : err === "network" ? "Voice needs internet on this phone. Type below or try again." : `Mic error (${err ?? "unknown"}). Type below.`;
      sounds.error();
      this.set({ phase: purpose === "command" ? "idle" : this.state.phase, message: { show: msg, say: "", lang: "en" }, tone: "error" });
      return;
    }
    if (purpose === "answer") return this.onAnswer(text);
    if (purpose === "pick") return this.onPick(text);
    if (purpose === "fill") return this.onFill(text);

    if (!text) {
      this.set({ phase: "idle" });
      return;
    }
    this.set({ transcript: text });
    // Chrome's te-IN / hi-IN recognisers report low confidence (often 0.3-0.5) for
    // perfectly clear mixed-language speech, so confidence alone must not reject
    // input. Try to understand it first: nothing is saved without an explicit yes,
    // and the confirmation card shows exactly what was heard.
    await this.handleCommand(text, conf);
  }

  private async handleCommand(text: string, conf = 1) {
    const id = this.flow;
    this.set({ phase: "thinking" });
    const ctx: ParseContext = { lastParty: this.lastParty, uiLang: this.settings().uiLang };
    const parsed = await parseUtterance(text, this.vocab(), ctx);
    if (id !== this.flow) return;
    this.lastLang = parsed.language_detected;
    this.set({ lastSource: parsed.source ?? "mock", langHint: false });

    if (parsed.intent === "unknown" || parsed.confidence < 0.6) {
      sounds.error();
      // Only a word or two came through: most likely the wrong listening language.
      this.set({ draft: null, langHint: text.trim().split(/\s+/).length <= 2 });
      const hint = this.state.langHint;
      // Only blame the pace when the recogniser itself was very unsure.
      const key: ReplyKey = conf > 0 && conf < 0.35 && !hint ? "slower" : "unknown";
      const again = (await this.sayKey(key, "error")) && this.commandRetries++ < 2 && !this.auto && !hint;
      if (again) void this.startListening("command");
      else {
        this.commandRetries = 0;
        this.set({ phase: "idle" });
      }
      return;
    }
    this.commandRetries = 0;
    const d = buildDraft(parsed, text);
    if (d.intent === "undo") {
      const last = lastLiveEntry();
      if (!last) {
        await this.sayKey("nothing_to_undo", "error");
        this.set({ phase: "idle" });
        return;
      }
      d.undoEntryId = last.id;
    }
    await this.proceed(d);
  }

  /** Resolve ambiguity / missing fields, then confirm or answer. */
  private async proceed(d: Draft) {
    this.set({ draft: { ...d } });
    // Ambiguous name: "Ramesh Kumar ya Ramesh Naidu?"
    if (!d.customerName && d.candidates.length > 1) {
      this.set({ phase: "pick" });
      const or = d.lang === "en" ? " or " : d.lang === "hi" ? " ya " : " aa, ";
      const orSay = d.lang === "en" ? " or " : d.lang === "hi" ? " या " : " ఆ, ";
      const ok = await this.say(reply("which", d.lang, { options: { show: d.candidates.join(or), say: d.candidates.join(orSay) } }), "question");
      if (ok) this.autoOrListen("pick");
      return;
    }
    // "Lakshmi ne baaki de diya": the amount is whatever she owes right now.
    if (d.intent === "record_payment" && d.settle && !d.amount && d.customerName) {
      const bal = customerBalance(d.customerId);
      if (bal <= 0) {
        await this.sayKey("balance_zero", "info", { name: d.customerName });
        this.set({ phase: "done" });
        return;
      }
      d = { ...d, amount: bal, amountSpoken: true };
      this.set({ draft: { ...d } });
    }
    const miss = missingField(d);
    if (miss) {
      this.set({ phase: "ask", draft: { ...d, missing: miss } });
      const key: ReplyKey = miss === "amount" ? "ask_amount" : miss === "party" ? "ask_party" : miss === "qty" ? "ask_qty" : "ask_item";
      const unknown = d.items.find((i) => !i.itemId);
      const ok = await this.say(reply(key, d.lang, { item: d.items[0]?.name ?? "", word: unknown?.name ?? "" }), "question");
      if (ok) this.autoOrListen("fill");
      return;
    }
    if (d.customerId) this.lastParty = d.customerName;

    switch (d.intent) {
      case "check_balance": {
        if (!d.customerId) {
          await this.sayKey("balance_zero", "info", { name: d.customerName ?? "" });
        } else await this.say(balanceReply(d), "success");
        this.set({ phase: "done" });
        return;
      }
      case "list_dues": {
        await this.say(duesListReply(d.lang), "success");
        this.set({ phase: "done" });
        return;
      }
      case "daily_summary": {
        await this.say(summaryReply(d.lang), "success");
        this.set({ phase: "done" });
        return;
      }
      case "check_stock": {
        const r = stockReply(d);
        if (r.low && r.itemId) {
          const url = `https://wa.me/?text=${encodeURIComponent(orderMessage(r.itemId, d.lang))}`;
          this.set({ phase: "confirm", order: { itemId: r.itemId, url } });
          this.answerStrikes = 0;
          if (await this.say(r.reply, "question")) this.autoOrListen("answer");
        } else {
          await this.say(r.reply, "success");
          this.set({ phase: "done" });
        }
        return;
      }
      case "send_reminder": {
        const c = d.customerId ? store.get().customers.find((x) => x.id === d.customerId) : null;
        const bal = c ? balanceOf(c.id, store.get().entries) : 0;
        if (!c || bal <= 0) {
          await this.sayKey("no_dues", "info", { name: d.customerName ?? "" });
          this.set({ phase: "done" });
          return;
        }
        const text = reminderMessage(c, bal, d.lang);
        const preview: ReminderPreview = { name: c.name, phone: c.phone, text, url: waLink(c.phone, text), amount: bal };
        d.amount = bal;
        this.set({ phase: "confirm", reminder: preview, draft: { ...d } });
        this.answerStrikes = 0;
        if (await this.say(confirmPrompt(d), "question")) this.autoOrListen("answer");
        return;
      }
      default: {
        this.set({ phase: "confirm", draft: { ...d } });
        this.answerStrikes = 0;
        if (await this.say(confirmPrompt(d), "question")) this.autoOrListen("answer");
      }
    }
  }

  private autoOrListen(purpose: Purpose) {
    if (this.auto) {
      const id = this.flow;
      setTimeout(() => {
        if (id !== this.flow) return;
        if (purpose === "answer") void this.onAnswer("haan");
      }, this.demoPauseMs ?? 600);
      return;
    }
    if (this.state.supported) void this.startListening(purpose);
  }

  // ------------------------------------------------------------ answers
  /**
   * A double tap on Yes must not also answer the "big amount, pakka?" question that the
   * first tap raised. (Double saves are prevented by leaving the confirm phase before saving.)
   */
  private doubleTap(): boolean {
    return this.state.phase === "risky" && Date.now() - this.riskyAt < 700;
  }
  async confirmYes() {
    if (this.doubleTap()) return;
    this.handle?.abort();
    this.handle = null;
    this.set({ listening: false });
    await this.onAnswer("haan");
  }
  async confirmNo() {
    if (this.doubleTap()) return;
    this.handle?.abort();
    this.handle = null;
    this.set({ listening: false });
    await this.onAnswer("nahi");
  }
  async choose(option: string) {
    this.handle?.abort();
    this.handle = null;
    this.set({ listening: false });
    await this.onPick(option);
  }
  cancel() {
    this.flow++;
    this.handle?.abort();
    this.handle = null;
    cancelSpeech();
    this.set({ phase: "idle", listening: false, draft: null, reminder: null, order: null, interim: "" });
  }

  private async onAnswer(text: string) {
    const d = this.state.draft;
    const phase = this.state.phase;
    if (!d || (phase !== "confirm" && phase !== "risky")) return;
    const { answer, rest } = classifyAnswer(text);

    if (answer === "yes") {
      // Order suggestion after low stock
      // Leave the confirm phase before any await, so a second "yes" (double tap, or a
      // command typed right after "haan") finds nothing to confirm.
      if (this.state.order && d.intent === "check_stock") {
        const url = this.state.order.url;
        this.set({ phase: "thinking" });
        await this.sayKey("order_open", "success");
        if (!this.auto) window.open(url, "_blank");
        this.set({ phase: "done" });
        return;
      }
      if (d.intent === "send_reminder" && this.state.reminder) {
        const rem = this.state.reminder;
        const url = rem.url;
        this.set({ phase: "thinking" });
        sounds.success();
        void logEvent({ type: "reminder_sent", customerId: d.customerId, amount: rem.amount, source: this.cmdMode });
        await this.sayKey("whatsapp", "success");
        if (!this.auto) window.open(url, "_blank");
        this.set({ phase: "done" });
        return;
      }
      if (isRisky(d) && !d.riskyConfirmed) {
        const nd = { ...d, riskyConfirmed: true };
        this.riskyAt = Date.now();
        this.set({ phase: "risky", draft: nd });
        this.answerStrikes = 0;
        if (await this.sayKey("risky", "question", { amt: d.amount?.toLocaleString("en-IN") ?? "" })) this.autoOrListen("answer");
        return;
      }
      this.flow++;
      this.set({ phase: "thinking" });
      const result = await saveDraft(d, { input: this.cmdMode, ms: this.cmdStart ? Date.now() - this.cmdStart : null, corrections: this.corrections });
      sounds.success();
      this.set({ phase: "done" });
      await this.say(result, "success");
      return;
    }

    if (answer === "no") {
      if (this.state.order) {
        await this.sayKey("okay");
        this.set({ phase: "done", order: null });
        return;
      }
      if (rest && (await this.applyCorrection(d, rest))) return;
      // Plain "no": discard and listen again.
      this.set({ draft: null, reminder: null, phase: "idle" });
      if (await this.sayKey("retry", "info")) void this.startListening("command");
      return;
    }

    // Neither yes nor no (or silence): ask once, then cancel.
    if (this.answerStrikes++ === 0) {
      if (await this.sayKey("yesno", "question")) this.autoOrListen("answer");
    } else {
      this.answerStrikes = 0;
      sounds.error();
      this.set({ draft: null, reminder: null, order: null, phase: "idle" });
      await this.sayKey("cancelled", "error");
    }
  }

  /** "nahi, 250" / "nahi, Ramesh Naidu" / "nahi, cheeni": replace that value and re-confirm. */
  private async applyCorrection(d: Draft, rest: string): Promise<boolean> {
    const p = mockParse(rest, this.vocab(), { lastParty: null, uiLang: d.lang });
    const nd: Draft = { ...d, items: d.items.map((i) => ({ ...i })), riskyConfirmed: false };
    let changed = false;

    const party = p.party ? findCustomerByName(p.party) : null;
    if (party && party.id !== d.customerId && ["add_credit", "record_payment", "send_reminder"].includes(d.intent)) {
      await learnCustomerAlias(party.id, d.isNewCustomer ? d.customerName : d.spokenParty);
      nd.customerId = party.id;
      nd.customerName = party.name;
      nd.isNewCustomer = false;
      changed = true;
    }
    if (p.items.length && nd.items.length) {
      const newItem = findItem(p.items[0].name);
      if (newItem && newItem.id !== nd.items[0].itemId) {
        await learnItemAlias(newItem.id, nd.items[0].itemId ? nd.items[0].spoken : nd.items[0].name);
        nd.items[0] = { ...nd.items[0], itemId: newItem.id, name: newItem.name, unit: newItem.unit, price: newItem.price };
        changed = true;
      }
      if (p.items[0].qty > 0) {
        nd.items[0].qty = p.items[0].qty;
        changed = true;
      }
    }
    const nums = findNumbers(tokenize(rest));
    if (!changed || (nums.length && !p.items.some((i) => i.qty > 0))) {
      if (nums.length) {
        const v = nums[nums.length - 1].value;
        const qtyIntent = (d.intent === "cash_sale" || d.intent === "restock") && !d.amountSpoken && nd.items.length;
        if (qtyIntent) nd.items[0].qty = v;
        else {
          nd.amount = v;
          nd.amountSpoken = true;
          // "nahi, 150" on a part-credit bill corrects the credit part; a value >= the bill drops the split.
          if (nd.billTotal && v >= nd.billTotal) nd.billTotal = null;
        }
        changed = true;
      }
    }
    if (!changed) return false;
    this.corrections++;
    recomputeAmount(nd);
    await this.proceed(nd);
    return true;
  }

  private async onPick(text: string) {
    const d = this.state.draft;
    if (!d || this.state.phase !== "pick") return;
    const choice = pickOption(text, d.candidates);
    if (!choice) {
      if (this.answerStrikes++ === 0) {
        if (await this.say(reply("which", d.lang, { options: d.candidates.join(d.lang === "en" ? " or " : " ya ") }), "question")) this.autoOrListen("pick");
      } else {
        this.answerStrikes = 0;
        this.set({ draft: null, phase: "idle" });
        await this.sayKey("cancelled", "error");
      }
      return;
    }
    this.answerStrikes = 0;
    const c = findCustomerByName(choice)!;
    await this.proceed({ ...d, customerId: c.id, customerName: c.name, candidates: [], isNewCustomer: false });
  }

  private async onFill(text: string) {
    const d = this.state.draft;
    if (!d || this.state.phase !== "ask") return;
    const miss = d.missing;
    const nd: Draft = { ...d, items: d.items.map((i) => ({ ...i })) };
    let ok = false;
    if (text) {
      const p = mockParse(text, this.vocab(), { lastParty: this.lastParty, uiLang: d.lang });
      const nums = findNumbers(tokenize(text));
      if (miss === "amount" && nums.length) {
        nd.amount = nums[nums.length - 1].value;
        nd.amountSpoken = true;
        ok = true;
      } else if (miss === "amount" && nd.intent === "record_payment" && nd.customerId && mentionsFullAmount(text)) {
        // "Kitne rupaye?" -> "poora" / "full" / "motham baki"
        const bal = customerBalance(nd.customerId);
        if (bal > 0) {
          nd.amount = bal;
          nd.amountSpoken = true;
          nd.settle = true;
          ok = true;
        }
      } else if (miss === "qty" && nums.length) {
        const target = nd.items.find((i) => !(i.qty > 0)) ?? nd.items[0];
        target.qty = p.items[0]?.qty || nums[0].value;
        ok = true;
      } else if (miss === "party") {
        const c = p.party ? findCustomerByName(p.party) : null;
        if (c) {
          nd.customerId = c.id;
          nd.customerName = c.name;
          nd.isNewCustomer = false;
          ok = true;
        } else if (p.party_candidates && p.party_candidates.length > 1) {
          nd.candidates = p.party_candidates;
          ok = true;
        } else {
          const words = tokenize(text).filter((w) => /^[a-z]{3,}$/.test(w));
          if (words.length) {
            nd.customerName = words.slice(0, 2).map((w) => w[0].toUpperCase() + w.slice(1)).join(" ");
            nd.isNewCustomer = true;
            ok = true;
          }
        }
      } else if (miss === "item") {
        const it = p.items[0] ? findItem(p.items[0].name) : null;
        if (it) {
          const idx = nd.items.findIndex((i) => !i.itemId);
          const prev = idx >= 0 ? nd.items[idx] : null;
          if (prev) await learnItemAlias(it.id, prev.name);
          const line = { itemId: it.id, name: it.name, unit: it.unit, price: it.price, qty: prev?.qty || p.items[0].qty || 0 };
          if (idx >= 0) nd.items[idx] = line;
          else nd.items.push(line);
          ok = true;
        }
      }
    }
    if (!ok) {
      if (this.answerStrikes++ === 0) {
        if (await this.sayKey("unknown", "error")) this.autoOrListen("fill");
      } else {
        this.answerStrikes = 0;
        this.set({ draft: null, phase: "idle" });
        await this.sayKey("cancelled", "error");
      }
      return;
    }
    this.answerStrikes = 0;
    recomputeAmount(nd);
    await this.proceed({ ...nd, missing: null });
  }

  // ------------------------------------------------------------ demo
  async runDemo() {
    if (this.state.demoRunning) return;
    unlockAudio();
    this.cancel();
    this.auto = true;
    this.set({ demoRunning: true });
    // Start from the seed shop so the spoken totals match the script (Ramesh Kumar 100 + 200 = 300).
    await resetAll();
    this.lastParty = null;
    this.lastLang = null;
    const lines = ["Ramesh Kumar ko 200 udhaar", "10 kg rice sold", "Ramesh ko reminder bhejo", "Aaj ka hisaab"];
    try {
      for (const line of lines) {
        if (!this.state.demoRunning) break;
        this.flow++;
        this.beginCommand("demo");
        this.set({ transcript: line, draft: null, reminder: null, order: null, phase: "thinking" });
        await new Promise((r) => setTimeout(r, this.demoPauseMs ?? 500));
        await this.handleCommand(line);
        // wait until the flow settles
        const t0 = Date.now();
        while (this.state.phase !== "done" && this.state.phase !== "idle" && Date.now() - t0 < 20000) await new Promise((r) => setTimeout(r, 150));
        await new Promise((r) => setTimeout(r, this.demoPauseMs ?? (this.settings().speakReplies ? 900 : 1800)));
      }
    } finally {
      this.auto = false;
      this.set({ demoRunning: false });
    }
  }
  stopDemo() {
    this.set({ demoRunning: false });
    this.cancel();
  }
}

export const engine = new VoiceEngine();
