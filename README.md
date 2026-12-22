# Kirana Voice Khata

A voice-first, mobile-first web app (installable PWA) for a kirana shopkeeper to run **udhaar (credit)** and **stock** by speaking — in Telugu, Hindi, English or a mix of all three.

> "Ramesh Kumar ko 200 udhaar" → card **Ramesh Kumar | Credit | ₹200** → *"Ramesh Kumar ko 200 rupaye udhaar, sahi hai?"* → "haan" → *"Ramesh Kumar ko 200 udhaar likh diya. Total baaki 300."*

- **One huge mic** on Home. Tap to talk, or **hold Space / Ctrl+M on any screen**.
- **Nothing is saved without a yes** (voice "haan / avunu / yes / sahi" or the big buttons). Corrections by voice: "nahi, 250".
- Customers never use the app; they get a **WhatsApp reminder** (wa.me link) with the shop's **UPI link**. The accountant gets a **month-end GST CSV**.
- Everything is stored in **IndexedDB** on the phone and works **offline**, from the first visit (the service worker caches the app and its bundles at install).
- **Impact is measured, not claimed:** Reports shows the share of entries made by voice, median time to save, how often a correction was needed, reminders sent, and money collected within 7 days of a reminder.

## How a correction works

```mermaid
flowchart TD
  A[Spoken entry] --> B[Parse customer, amount and action]
  B --> C[Review draft]
  C -->|Correction| B
  C -->|Confirmed| D[Save in IndexedDB]
  C -->|Cancelled or unclear after retry| E[Discard draft]
```

Try changing ₹200 to ₹250 before confirming. Check the ledger for a single ₹250 entry. [The voice state machine](src/lib/engine.ts) handles the conversation and [its tests](src/lib/engine.test.ts) cover the flow.

## Quick start

**Live app:** `<add deployed link here>` (open in Chrome; allow the microphone)

1. Press **Run demo** on Home. It resets to the demo shop and plays four sentences, each with its confirmation card and spoken reply:
   - "Ramesh Kumar ko 200 udhaar" → *Total baaki 300*
   - "10 kg rice sold" → *40 kg left in stock*
   - "Ramesh ko reminder bhejo" → WhatsApp preview with a UPI pay link
   - "Aaj ka hisaab" → *Aaj ki bikri 800. Collection 600. Naya udhaar 200.*
2. Tap the mic (or hold **Space**) and say **"Lakshmi ki 200 baaki"**, then **"haan"**. Switch the chip under the mic to తెలుగు and try **"సురేష్ కి రెండు వందలు బాకీ"** → **"అవునండి"**.
3. Try **"Ramesh 200 kurkure aur 100 udhaar"** (part paid, part credit), **"Lakshmi ne baaki de diya"** (pays off the balance) and **"kitne logon ka baaki hai"** (who owes).
4. No mic? Type the same sentences in the box under the mic: they go through exactly the same path.

## Setup

Requires Node 20.19+ or 22.12+.

```bash
npm install
npm run dev        # http://localhost:5173  (also on your LAN, see below)
npm test           # parser + flow unit tests (vitest)
npm run build      # production build in dist/
```

### API keys

**None are required.** Speech-to-text and text-to-speech are built into Chrome (Web Speech API), WhatsApp uses plain `wa.me` links, and the built-in parser understands the sentences. The only optional key is for AI parsing, below.

### Optional: AI understanding

Without a key the app uses a built-in **rule-based parser** (`src/lib/parser/mockParser.ts`) — the demo always works, offline.
To parse with Claude instead, copy `.env.example` to `.env` and set:

```
VITE_LLM_API_KEY=sk-ant-...
# optional: VITE_LLM_MODEL=claude-opus-5-5   VITE_LLM_TIMEOUT_MS=6000
```

The transcript plus the shop's vocabulary (customer names, items, aliases) and the recently mentioned customer are sent to the model, which returns strict JSON via structured outputs: `intent, party, items[name, qty, unit], amount, language_detected, confidence, needs_clarification` (+ `party_candidates`, `missing`). Server-side refusal fallbacks are enabled. On timeout, offline or any error the app silently falls back to the rule-based parser. The SDK is only downloaded when a key is set.

⚠️ `VITE_*` variables are compiled into the browser bundle. Use this only for demos on your own device; for production, move the call behind a small server/edge function. Never commit `.env` (it is git-ignored).

## Run the demo

1. Open the app (Chrome on Android or laptop).
2. On Home press **Run demo**. It plays, in order, showing each confirmation card and result and updating the dashboard:
   1. "Ramesh Kumar ko 200 udhaar" → credit saved, total due 300
   2. "10 kg rice sold" → ₹600 cash sale, rice stock 50 → 40 kg
   3. "Ramesh ko reminder bhejo" → resolves to Ramesh Kumar (just mentioned), shows the WhatsApp preview with UPI link and an **Open WhatsApp** button
   4. "Aaj ka hisaab" → "Aaj ki bikri 800. Collection 600. Naya udhaar 200."
3. If the mic fails, type any sentence in the box under the mic — it goes through exactly the same path as speech. Confirm with the Yes/No buttons or by typing "haan".

Things to try: "Suresh ki rendu vandalu baki" (Telugu), "रमेश नायडू ने 100 दिए", "Ramesh ne 100 diye" (asks *Ramesh Kumar ya Ramesh Naidu?*), "Lakshmi ne baaki de diya" / "Lakshmi paid her dues" / "లక్ష్మి బాకీ కట్టేసింది" (pays off the whole balance), "Suresh ne paise diye" (asks how much; answer a number or "poora"), "kitne logon ka baaki hai" / "who owes me" / "ఎవరికి బాకీ ఉంది" (how many customers owe, the total, and the top two), "Ramesh 200 kurkure aur 100 udhaar" / "Lakshmi 500 ka saaman, 300 diye" (part paid now, rest on credit: saved as a cash sale plus udhaar, undone together), "Lakshmi ko 8000 udhaar" (asks twice), "dal kitna bacha hai" (low stock → offers an order message), "2 kg besan becha" (unknown item → asks which; the answer is saved as an alias), "undo".

**Run demo** starts from the demo shop every time (it asks first if you have entries of your own). **Reset demo data** is at the bottom of Settings.

## How it works

| Step | Where |
|---|---|
| Speech to text: Web Speech API (`te-IN` / `hi-IN` / `en-IN`), stops after 1.5 s silence or on key release; push-to-talk mode for loud shops | `src/lib/speech/stt.ts` |
| Mic with `noiseSuppression` + `echoCancellation` for the live waveform, also fed to recognition where the browser supports `start(track)` | `src/lib/speech/audio.ts` |
| Devanagari/Telugu → Roman, number words ("do sau", "rendu vandalu", "two hundred", "dedh sau"), units (kilo, kg, seru, litre, gram, packet), fuzzy names and aliases | `translit.ts`, `numbers.ts`, `text.ts`, `parser/mockParser.ts` |
| Voice flow state machine: confirm, yes/no, corrections, "Haan ya nahi?" once then cancel, name pick, missing amount/qty/item questions, risky amounts (> ₹5,000 or > 4× the customer's usual), undo | `src/lib/engine.ts` |
| Spoken replies under 15 words: Roman text on screen, native script for the voice | `src/lib/replies.ts`, `speech/tts.ts` |
| Ledger: balances and stock are derived from entries (undo = mark deleted), daily totals, invoice numbers, GST rows | `src/lib/ledger.ts`, `db.ts`, `actions.ts` |

Daily summary definitions: **sales** = cash sales + sales on credit; **collection** = cash sales + payments received; **new udhaar** = credit given today.

GST CSV columns: invoice number, date, item, HSN, quantity, unit, taxable value, GST rate, CGST, SGST, total. Prices are treated as GST-inclusive, so tax is backed out of each line. Seed GST rates are 5% for all items (pre-packaged staples after the Sept 2025 rate change) — **check them with your accountant** and edit in Settings.

## Deploy (HTTPS is required for the mic)

- **Vercel:** import the repo, framework "Vite" (settings are in `vercel.json`). Add `VITE_LLM_API_KEY` in project env vars only if you want AI parsing.
- **Netlify:** import the repo; `netlify.toml` sets `npm run build` → `dist`.

To test on a phone during development, `npm run dev` prints a LAN URL, but browsers only allow the mic on `https://` or `localhost` — use a deploy preview or a tunnel (e.g. `npx localtunnel --port 5173`).

## Known limits

- **Speech recognition needs Chrome** (Android or desktop) or Edge/Safari with Web Speech support; Firefox has none (use the text box). On most phones Chrome's recogniser sends audio to Google, so voice needs internet even though data and parsing work offline.
- The browser can listen in **one language at a time**. Pick it with the **"I listen in: తెలుగు / हिंदी / English"** chips under the mic (default: the screen language). Telugu spoken while listening in English comes back as just the name (e.g. only "Lakshmi"); the app then shows what it heard and offers to switch. Hindi mode understands Hinglish and English words well; Telugu mode is best for Telugu and Telugu–English mixes. Replies are spoken in the language detected from what was said.
- **Telugu voice output depends on the phone**: many Android phones have no Telugu TTS voice installed. The app then reads the Roman Telugu text with an Indian-English voice. Install "Google Speech Services" Telugu voice data for best results.
- **Spacebar / Ctrl+M works on a laptop only** (physical keyboard). On phones, tap the mic (or hold it in push-to-talk mode).
- On Android the live waveform is animated rather than measured, because Chrome on Android may refuse a second open of the mic while recognition is running; noise suppression then comes from the phone's recogniser.
- Recogniser confidence is unreliable: some devices report 0, and Chrome's `te-IN` / `hi-IN` recognisers often report 0.3–0.5 for perfectly clear mixed-language speech. So confidence never blocks a sentence on its own: the app tries to understand it and shows the confirmation card (nothing is saved without a yes). Only when the sentence can't be understood *and* confidence is below 0.35 does it say it couldn't hear clearly.
- "seru" is treated as 1 kg. Customers' WhatsApp numbers in the seed data are placeholders — add real ones in Settings, otherwise WhatsApp asks whom to send to.
- **One command per sentence.** A bill that is partly paid and partly on credit works ("200 ka saaman, 100 udhaar"), but two separate commands in one breath ("Ramesh ko 200 udhaar aur Suresh ne 100 diye") are not split yet; say them one after the other. Planned for the Android app.
- Data lives only on this device (IndexedDB). Clearing browser data erases it; there is no sync or backup yet.
