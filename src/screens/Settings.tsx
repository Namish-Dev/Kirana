import { useState } from "react";
import { useShop } from "../hooks";
import { t } from "../i18n";
import { deleteCustomer, resetAll, saveSettings, uid, upsertCustomer, upsertItem } from "../lib/db";
import { llmEnabled, llmModel } from "../lib/parser/config";
import type { Customer, Item, Lang, Settings as S } from "../lib/types";
import { PlusIcon } from "../components/Icons";

const LANGS: { v: Lang; label: string }[] = [
  { v: "te", label: "తెలుగు" },
  { v: "hi", label: "हिंदी" },
  { v: "en", label: "English" },
];

export function Settings() {
  const shop = useShop();
  const s = shop.settings;
  const lang = s.uiLang;
  const [form, setForm] = useState<S>(s);
  const [saved, setSaved] = useState(false);
  const set = <K extends keyof S>(k: K, v: S[K]) => {
    setForm((f) => ({ ...f, [k]: v }));
    setSaved(false);
  };
  const saveShop = async () => {
    await saveSettings({ ...s, shopName: form.shopName, upiId: form.upiId.trim(), gstin: form.gstin.trim().toUpperCase(), riskyAmount: Number(form.riskyAmount) || 5000 });
    setSaved(true);
  };
  const toggle = (k: "pushToTalk" | "speakReplies") => void saveSettings({ ...s, [k]: !s[k] });

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-5 p-4">
      <h1 className="text-3xl font-extrabold">{t("settings", lang)}</h1>

      <section className="flex flex-col gap-3 rounded-2xl border-2 border-gray-200 bg-white p-4">
        <Field label={t("shopName", lang)} value={form.shopName} onChange={(v) => set("shopName", v)} />
        <Field label={t("upiId", lang)} value={form.upiId} onChange={(v) => set("upiId", v)} placeholder="shopname@upi" />
        <Field label={t("gstin", lang)} value={form.gstin} onChange={(v) => set("gstin", v)} />
        <Field label={t("riskyAmount", lang)} value={String(form.riskyAmount)} onChange={(v) => set("riskyAmount", Number(v) as never)} type="number" />
        <button onClick={() => void saveShop()} className="self-start rounded-xl bg-green-700 px-6 py-3 text-xl font-bold text-white">
          {saved ? `✓ ${t("saved", lang)}` : t("save", lang)}
        </button>
      </section>

      <section className="flex flex-col gap-4 rounded-2xl border-2 border-gray-200 bg-white p-4">
        <div>
          <div className="mb-2 text-xl font-bold">{t("uiLanguage", lang)}</div>
          <Segmented value={s.uiLang} options={LANGS} onChange={(v) => void saveSettings({ ...s, uiLang: v })} />
        </div>
        <div>
          <div className="mb-2 text-xl font-bold">{t("voiceLanguage", lang)}</div>
          <Segmented value={s.voiceLang} options={[{ v: "auto", label: t("auto", lang) }, ...LANGS]} onChange={(v) => void saveSettings({ ...s, voiceLang: v })} />
        </div>
        <Toggle label={t("pushToTalk", lang)} help={t("pushToTalkHelp", lang)} on={s.pushToTalk} onClick={() => toggle("pushToTalk")} />
        <Toggle label={t("speakReplies", lang)} on={s.speakReplies} onClick={() => toggle("speakReplies")} />
        <div className="text-lg">
          {t("parser", lang)}:{" "}
          <span className="font-bold">{llmEnabled() ? `Claude (${llmModel()}) + rule-based fallback` : "Rule-based (offline). Set VITE_LLM_API_KEY for AI."}</span>
        </div>
      </section>

      <section className="flex flex-col gap-3 rounded-2xl border-2 border-gray-200 bg-white p-4">
        <h2 className="text-2xl font-bold">{t("vocabulary", lang)}</h2>
        <h3 className="text-xl font-bold">{t("customers", lang)}</h3>
        {shop.customers.map((c) => (
          <CustomerEditor key={c.id} c={c} lang={lang} />
        ))}
        <button
          onClick={() => void upsertCustomer({ id: uid("c"), name: "New Customer", phone: "", aliases: [], createdAt: Date.now() })}
          className="flex items-center gap-2 self-start rounded-xl border-2 border-gray-900 px-4 py-2 text-lg font-bold"
        >
          <PlusIcon /> {t("addCustomer", lang)}
        </button>

        <h3 className="mt-4 text-xl font-bold">{t("stock", lang)}</h3>
        {shop.items.map((i) => (
          <ItemEditor key={i.id} i={i} lang={lang} />
        ))}
        <button
          onClick={() =>
            void upsertItem({ id: uid("i"), name: "new item", labels: { en: "New item", hi: "नया सामान", te: "కొత్త సామాను" }, aliases: [], unit: "kg", price: 0, hsn: "", gstRate: 5, openingStock: 0, reorderLevel: 5 })
          }
          className="flex items-center gap-2 self-start rounded-xl border-2 border-gray-900 px-4 py-2 text-lg font-bold"
        >
          <PlusIcon /> {t("addItem", lang)}
        </button>
      </section>

      <button
        onClick={() => {
          if (confirm(t("resetConfirm", lang))) void resetAll();
        }}
        className="rounded-xl border-2 border-red-600 py-3 text-xl font-bold text-red-700"
      >
        {t("resetDemo", lang)}
      </button>
      <div className="pb-8 text-center text-sm text-gray-500">Kirana Voice Khata · data stays on this device (IndexedDB)</div>
    </div>
  );
}

function CustomerEditor({ c, lang }: { c: Customer; lang: Lang }) {
  const [name, setName] = useState(c.name);
  const [phone, setPhone] = useState(c.phone);
  const [aliases, setAliases] = useState(c.aliases.join(", "));
  const dirty = name !== c.name || phone !== c.phone || aliases !== c.aliases.join(", ");
  return (
    <div className="grid gap-2 rounded-xl border border-gray-200 p-3 sm:grid-cols-3">
      <Field label={t("name", lang)} value={name} onChange={setName} />
      <Field label={t("phone", lang)} value={phone} onChange={setPhone} placeholder="91XXXXXXXXXX" type="tel" />
      <Field label={t("aliases", lang)} value={aliases} onChange={setAliases} />
      <div className="flex gap-2 sm:col-span-3">
        {dirty && (
          <button
            onClick={() => void upsertCustomer({ ...c, name: name.trim() || c.name, phone: phone.replace(/[^\d]/g, ""), aliases: splitAliases(aliases) })}
            className="rounded-lg bg-green-700 px-4 py-2 text-lg font-bold text-white"
          >
            {t("save", lang)}
          </button>
        )}
        <button onClick={() => confirm(`${t("remove", lang)} ${c.name}?`) && void deleteCustomer(c.id)} className="rounded-lg px-3 py-2 text-lg text-red-700 underline">
          {t("remove", lang)}
        </button>
      </div>
    </div>
  );
}

function ItemEditor({ i, lang }: { i: Item; lang: Lang }) {
  const [f, setF] = useState({ en: i.labels.en, hi: i.labels.hi, te: i.labels.te, aliases: i.aliases.join(", "), price: String(i.price), unit: i.unit, hsn: i.hsn, gst: String(i.gstRate), opening: String(i.openingStock) });
  const [dirty, setDirty] = useState(false);
  const up = (k: keyof typeof f) => (v: string) => {
    setF((x) => ({ ...x, [k]: v }));
    setDirty(true);
  };
  const save = () => {
    void upsertItem({
      ...i,
      name: f.en.trim().toLowerCase() || i.name,
      labels: { en: f.en, hi: f.hi, te: f.te },
      aliases: splitAliases(f.aliases),
      price: Number(f.price) || 0,
      unit: f.unit,
      hsn: f.hsn,
      gstRate: Number(f.gst) || 0,
      openingStock: Number(f.opening) || 0,
    });
    setDirty(false);
  };
  return (
    <div className="grid gap-2 rounded-xl border border-gray-200 p-3 sm:grid-cols-3">
      <Field label="English" value={f.en} onChange={up("en")} />
      <Field label="हिंदी" value={f.hi} onChange={up("hi")} />
      <Field label="తెలుగు" value={f.te} onChange={up("te")} />
      <div className="sm:col-span-3">
        <Field label={t("aliases", lang)} value={f.aliases} onChange={up("aliases")} />
      </div>
      <Field label={t("price", lang)} value={f.price} onChange={up("price")} type="number" />
      <label className="flex flex-col text-base font-semibold text-gray-700">
        {t("unit", lang)}
        <select value={f.unit} onChange={(e) => up("unit")(e.target.value)} className="mt-1 rounded-lg border-2 border-gray-300 px-2 py-2 text-lg text-gray-900">
          {["kg", "litre", "packet", "piece"].map((u) => (
            <option key={u}>{u}</option>
          ))}
        </select>
      </label>
      <Field label={t("openingStock", lang)} value={f.opening} onChange={up("opening")} type="number" />
      <Field label={t("hsn", lang)} value={f.hsn} onChange={up("hsn")} />
      <Field label={t("gstRate", lang)} value={f.gst} onChange={up("gst")} type="number" />
      {dirty && (
        <button onClick={save} className="self-end rounded-lg bg-green-700 px-4 py-2 text-lg font-bold text-white">
          {t("save", lang)}
        </button>
      )}
    </div>
  );
}

const splitAliases = (s: string) =>
  s
    .split(",")
    .map((x) => x.trim().toLowerCase())
    .filter(Boolean);

function Field({ label, value, onChange, placeholder, type = "text" }: { label: string; value: string; onChange: (v: string) => void; placeholder?: string; type?: string }) {
  return (
    <label className="flex flex-col text-base font-semibold text-gray-700">
      {label}
      <input
        type={type}
        inputMode={type === "number" ? "decimal" : undefined}
        value={value}
        placeholder={placeholder}
        onChange={(e) => onChange(e.target.value)}
        className="mt-1 rounded-lg border-2 border-gray-300 px-3 py-2 text-lg text-gray-900 focus:border-green-700 focus:outline-none"
      />
    </label>
  );
}

function Segmented<V extends string>({ value, options, onChange }: { value: V; options: { v: V; label: string }[]; onChange: (v: V) => void }) {
  return (
    <div className="flex flex-wrap gap-2">
      {options.map((o) => (
        <button key={o.v} onClick={() => onChange(o.v)} className={`rounded-xl border-2 px-4 py-2 text-xl font-bold ${value === o.v ? "border-green-700 bg-green-700 text-white" : "border-gray-300 bg-white text-gray-900"}`}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

function Toggle({ label, help, on, onClick }: { label: string; help?: string; on: boolean; onClick: () => void }) {
  return (
    <button onClick={onClick} className="flex items-start gap-3 text-left" role="switch" aria-checked={on}>
      <span className={`mt-1 flex h-8 w-14 shrink-0 items-center rounded-full p-1 transition ${on ? "bg-green-700" : "bg-gray-300"}`}>
        <span className={`h-6 w-6 rounded-full bg-white shadow transition ${on ? "translate-x-6" : ""}`} />
      </span>
      <span>
        <span className="block text-xl font-bold">{label}</span>
        {help && <span className="block text-base text-gray-600">{help}</span>}
      </span>
    </button>
  );
}
