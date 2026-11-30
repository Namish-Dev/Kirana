# Demo video script — Kirana Voice Khata (≈ 2:45)

Every line below was run in this exact order on fresh demo data, and every reply and number shown here is what the app actually produced. Stick to the wording to stay on the tested path.

## Before you hit record (2 minutes)

1. **Chrome** on an Android phone (or a laptop), on the **HTTPS deploy link** or `localhost`. The mic does not work on a plain `http://` LAN address.
2. **Settings → डेमो डेटा रीसेट** (Reset demo data). All the numbers below assume a fresh reset. **Reset again before every take.**
3. Screen language **हिंदी**, listening chip **हिंदी**, "Speak replies" ON, volume up.
4. Allow the microphone once and say a throwaway line, so the permission popup doesn't appear on camera. Then **reset again**.
5. Quiet room; hold the phone ~20 cm from your mouth.

**Two rules while recording**
- **Wait for the app to finish speaking** before you answer. It opens the mic by itself after each question.
- If a line is misheard, **type it in the box under the mic**; it goes through exactly the same path. Then carry on.

---

## 0:00 – 0:20 · Hook (talk to camera, app on Home)

> "Every kirana shop in India runs udhaar in a paper notebook. Entries get missed, dues get forgotten, and nobody wants to type into an app with a queue at the counter. Kirana Voice Khata lets the shopkeeper just *say* it — in Hindi, Telugu, English, or all three at once."

*Show:* Home screen — three tiles at ₹0, the big green mic.

## 0:20 – 0:45 · Credit in one sentence

**Tap mic, say:** "Ramesh Kumar ko 200 udhaar"

App shows card **Ramesh Kumar | उधार | ₹200** and says *"Ramesh Kumar ko 200 rupaye udhaar, sahi hai?"*

**Say:** "haan"

App: *"Ramesh Kumar ko 200 udhaar likh diya. Total baaki 300."* Tiles → **₹200 · ₹0 · ₹200**

> "Nothing is ever saved without a yes. And it remembered he already owed 100."

## 0:45 – 1:05 · Sale + stock

**Tap mic, say:** "10 kg rice sold" → *"Sold 10 kg Rice, 600 rupees. Correct?"* → **"haan"**

App: *"Sold 10 kg Rice. 40 kg left in stock."* Tiles → **₹800 · ₹600 · ₹200**

> "It prices the sale from the item list and updates stock automatically."

## 1:05 – 1:25 · Fixing a mistake by voice

**Say:** "Lakshmi ko 300 udhaar" → *"…300 rupaye udhaar, sahi hai?"*

**Say:** "nahi, 250" → card changes to **₹250** and asks again → **"haan"**

App: *"Lakshmi ko 250 udhaar likh diya. Total baaki 250."* Tiles → **₹1,050 · ₹600 · ₹450**

> "Wrong amount? Just say 'nahi' and the right number."

## 1:25 – 1:45 · Two customers with the same name

**Say:** "Ramesh ne 100 diye" → *"Ramesh Kumar ya Ramesh Naidu?"*

**Say:** "Naidu" → confirms the payment → **"haan"**

App: *"Ramesh Naidu ne 100 diye. Ab baaki 350 hai."* Tiles → **₹1,050 · ₹700 · ₹450**

> "It never guesses between two Rameshes. It asks."

## 1:45 – 2:05 · Part paid, part credit

**Say:** "Suresh 500 ka saman, 300 diye"

Card shows **बिल ₹500 · अभी दिए ₹300**, app says *"Suresh: 500 ka saaman, 300 diye, 200 udhaar. Sahi hai?"* → **"haan"**

App: *"300 nakad, 200 udhaar likha. Suresh ka total baaki 1,400."* Tiles → **₹1,550 · ₹1,000 · ₹650**

> "That's how shops really work — one sentence, and it splits cash and credit."

## 2:05 – 2:20 · Telugu: customer clears her dues

**Tap the తెలుగు chip**, then tap mic and say: "Lakshmi baki kattindi"

App: *"Lakshmi motham baki 250 rupayalu kattesaru, correct aa?"* → **"avunu"**

App: *"Lakshmi 250 kattesaru. Inka baki ledu."* Tiles → **₹1,550 · ₹1,250 · ₹650**

**Tap the हिंदी chip** again.

> "Same app, Telugu. It looked up what Lakshmi owed and cleared it."

## 2:20 – 2:35 · Who owes me + WhatsApp reminder

**Say:** "kitne logon ka baaki hai"

App: *"3 logon ka baaki hai, total 2,050. Sabse zyada: Suresh 1,400, Ramesh Naidu 350."*

**Say:** "Ramesh Kumar ko reminder bhejo" → *"Ramesh Kumar ko 300 rupaye ka reminder. Bhejun?"* and the **WhatsApp preview with the UPI link** appears.

> "The customer never installs anything — they get a WhatsApp with a one-tap UPI payment."

**Tap the नहीं button** (don't say "nahi" here) → *"Theek hai, dobara boliye"* and the mic opens.

## 2:35 – 2:50 · Close with the day's hisaab

**Say:** "Aaj ka hisaab"

App: *"Aaj ki bikri 1,550. Collection 1,250. Naya udhaar 650."*

> "Every entry, the day's totals, and a month-end GST file for the accountant — all by voice, all on the phone, working offline. Kirana Voice Khata."

*End on the Home screen with the three tiles.*

---

## Cut-for-time options
- Short on time: drop **Two customers with the same name** (1:25–1:45). The numbers after it change: Ramesh Naidu stays at 450, collection is 100 lower, "who owes" says total 2,150.
- Spare 10 seconds: after the close, say **"undo"** → *"Remove last entry: … Correct?"* and tap **नहीं**. Shows that undo exists, without changing the numbers.

## Avoid on camera (not reliable yet)
- Two separate commands in one sentence ("Ramesh ko 200 udhaar aur Suresh ne 100 diye").
- Saying "nahi" to the WhatsApp reminder; tap the **नहीं** button instead.
- The **Run demo** button in the middle of a take: it now wipes the data first, so the tiles would jump back to ₹0.
- Tapping "Open WhatsApp": the demo customers have placeholder numbers.
