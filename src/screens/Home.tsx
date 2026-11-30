import { useMemo, useState } from "react";
import { engine } from "../lib/engine";
import { store } from "../lib/db";
import { useEngine, useShop } from "../hooks";
import { t } from "../i18n";
import { dayTotals } from "../lib/ledger";
import { formatINR } from "../lib/text";
import { MicButton } from "../components/MicButton";
import { LangChips } from "../components/LangChips";
import { VoicePanel } from "../components/VoicePanel";
import { EntryRow } from "../components/EntryRow";
import { PlayIcon, SendIcon, StopIcon } from "../components/Icons";

export function Home() {
  const shop = useShop();
  const s = useEngine();
  const lang = shop.settings.uiLang;
  const [text, setText] = useState("");
  const totals = useMemo(() => dayTotals(shop.entries), [shop.entries]);
  const last5 = useMemo(
    () =>
      shop.entries
        .filter((e) => !e.id.startsWith("e-seed"))
        .slice()
        .sort((a, b) => b.ts - a.ts)
        .slice(0, 5),
    [shop.entries],
  );

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!text.trim()) return;
    void engine.submitText(text);
    setText("");
  };

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-5 p-4">
      <section className="grid grid-cols-3 gap-2" aria-label="today">
        <Tile label={t("todaySales", lang)} value={totals.sales} cls="bg-blue-50 border-blue-300 text-blue-950" testid="tile-sales" />
        <Tile label={t("collections", lang)} value={totals.collection} cls="bg-green-50 border-green-300 text-green-950" testid="tile-collection" />
        <Tile label={t("newCredit", lang)} value={totals.newCredit} cls="bg-orange-50 border-orange-300 text-orange-950" testid="tile-credit" />
      </section>

      {!s.supported && <div className="rounded-xl bg-yellow-100 p-3 text-lg font-semibold text-yellow-950">{t("voiceUnsupported", lang)}</div>}

      <section className="flex flex-col items-center gap-4 py-2">
        <MicButton />
        <LangChips />
        <div className="text-center text-base text-gray-600">
          {t("tryExamples", lang)}: “Ramesh Kumar ko 200 udhaar” · “10 kg rice sold” · “Suresh ki rendu vandalu baki”
        </div>
      </section>

      <VoicePanel />

      <form onSubmit={submit} className="flex gap-2">
        <input
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder={t("typeHere", lang)}
          aria-label={t("typeHere", lang)}
          className="min-w-0 flex-1 rounded-xl border-2 border-gray-400 px-3 py-3 text-xl focus:border-green-700 focus:outline-none"
          data-testid="type-box"
        />
        <button type="submit" className="flex items-center gap-1 rounded-xl bg-gray-900 px-4 text-xl font-bold text-white">
          <SendIcon size={20} /> {t("send", lang)}
        </button>
      </form>

      <button
        onClick={() => {
          if (s.demoRunning) return engine.stopDemo();
          // The demo starts from the seed shop; never wipe real entries without asking.
          const ownData = store.get().entries.some((e) => !e.id.startsWith("e-seed-") && e.meta?.input !== "demo");
          if (ownData && !confirm(t("demoResetConfirm", lang))) return;
          void engine.runDemo();
        }}
        className={`flex items-center justify-center gap-2 rounded-2xl py-4 text-2xl font-extrabold ${s.demoRunning ? "bg-red-600 text-white" : "bg-indigo-700 text-white"}`}
        data-testid="run-demo"
      >
        {s.demoRunning ? <StopIcon /> : <PlayIcon />} {s.demoRunning ? t("stopDemo", lang) : t("runDemo", lang)}
      </button>

      <section>
        <h2 className="mb-2 text-2xl font-bold">{t("lastEntries", lang)}</h2>
        {last5.length === 0 ? (
          <div className="rounded-xl bg-gray-100 p-4 text-lg text-gray-700">{t("noEntries", lang)}</div>
        ) : (
          <ul className="divide-y-2 divide-gray-200 rounded-2xl border-2 border-gray-200 bg-white" data-testid="last-entries">
            {last5.map((e) => (
              <EntryRow key={e.id} e={e} />
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

function Tile({ label, value, cls, testid }: { label: string; value: number; cls: string; testid: string }) {
  return (
    <div className={`rounded-2xl border-2 p-3 ${cls}`}>
      <div className="text-sm leading-tight font-semibold sm:text-base">{label}</div>
      <div className="mt-1 text-2xl font-extrabold sm:text-3xl" data-testid={testid}>
        ₹{formatINR(value)}
      </div>
    </div>
  );
}
