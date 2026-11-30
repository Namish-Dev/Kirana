import { useMemo, useState } from "react";
import { useShop } from "../hooks";
import { t } from "../i18n";
import { balances } from "../lib/ledger";
import { formatINR, similarity } from "../lib/text";
import { reminderMessage, waLink } from "../lib/actions";
import { logEvent } from "../lib/db";
import { EntryRow } from "../components/EntryRow";
import { SearchIcon, WhatsAppIcon } from "../components/Icons";

export function Customers() {
  const shop = useShop();
  const lang = shop.settings.uiLang;
  const [q, setQ] = useState("");
  const [open, setOpen] = useState<string | null>(null);
  const [remind, setRemind] = useState<string | null>(null);
  const bal = useMemo(() => balances(shop.customers, shop.entries), [shop.customers, shop.entries]);
  const list = useMemo(() => {
    const query = q.trim().toLowerCase();
    return shop.customers
      .filter((c) => !query || c.name.toLowerCase().includes(query) || c.aliases.some((a) => a.includes(query)) || similarity(query, c.name.split(" ")[0]) > 0.75)
      .sort((a, b) => (bal.get(b.id) ?? 0) - (bal.get(a.id) ?? 0));
  }, [shop.customers, q, bal]);
  const total = [...bal.values()].reduce((s, v) => s + Math.max(0, v), 0);

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-4 p-4">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4">
        <h1 className="text-3xl font-extrabold">{t("customers", lang)}</h1>
        <div className="text-xl font-bold text-orange-800">
          {t("totalDue", lang)}: ₹{formatINR(total)}
        </div>
      </div>
      <label className="flex items-center gap-2 rounded-xl border-2 border-gray-400 bg-white px-3">
        <SearchIcon />
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t("search", lang)} className="min-w-0 flex-1 py-3 text-xl focus:outline-none" />
      </label>
      <ul className="flex flex-col gap-3" data-testid="customer-list">
        {list.map((c) => {
          const b = bal.get(c.id) ?? 0;
          const msg = reminderMessage(c, b, lang);
          const history = shop.entries.filter((e) => e.customerId === c.id).sort((x, y) => y.ts - x.ts).slice(0, 10);
          return (
            <li key={c.id} className="rounded-2xl border-2 border-gray-200 bg-white">
              <div className="flex items-center gap-3 p-3">
                <button onClick={() => setOpen(open === c.id ? null : c.id)} className="min-w-0 flex-1 text-left">
                  <div className="text-2xl font-bold break-words">{c.name}</div>
                  <div className={`text-xl font-extrabold ${b > 0 ? "text-orange-700" : "text-green-700"}`}>
                    {b > 0 ? `${t("dues", lang)} ₹${formatINR(b)}` : t("noDues", lang)}
                  </div>
                </button>
                {b > 0 && (
                  <button onClick={() => setRemind(remind === c.id ? null : c.id)} className="flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-3 text-lg font-bold text-white active:bg-emerald-700">
                    <WhatsAppIcon /> {t("remind", lang)}
                  </button>
                )}
              </div>
              {remind === c.id && (
                <div className="mx-3 mb-3 rounded-xl border-2 border-emerald-500 bg-[#e7ffdb] p-3">
                  <pre className="font-sans text-lg whitespace-pre-wrap break-words">{msg}</pre>
                  {!c.phone && <div className="text-base text-gray-700">{t("noPhone", lang)}</div>}
                  <a href={c.phone ? waLink(c.phone, msg) : `https://wa.me/?text=${encodeURIComponent(msg)}`} target="_blank" rel="noreferrer" onClick={() => void logEvent({ type: "reminder_sent", customerId: c.id, amount: b, source: "button" })} className="mt-2 inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-3 text-xl font-bold text-white">
                    <WhatsAppIcon /> {t("openWhatsapp", lang)}
                  </a>
                </div>
              )}
              {open === c.id && (
                <div className="border-t-2 border-gray-100">
                  <div className="px-3 pt-2 text-lg font-bold text-gray-700">{t("history", lang)}</div>
                  <ul className="divide-y divide-gray-100">{history.map((e) => <EntryRow key={e.id} e={e} />)}</ul>
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
