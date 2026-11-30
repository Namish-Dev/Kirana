import { useMemo, useState } from "react";
import { useShop } from "../hooks";
import { t } from "../i18n";
import { balances, dayTotals, gstCsv, gstRows, stockOf } from "../lib/ledger";
import { formatINR } from "../lib/text";
import { summaryReply } from "../lib/actions";
import { impactStats } from "../lib/metrics";
import { speak } from "../lib/speech/tts";
import { DownloadIcon, SpeakerIcon } from "../components/Icons";

export function Reports() {
  const shop = useShop();
  const lang = shop.settings.uiLang;
  const now = new Date();
  const [month, setMonth] = useState(`${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`);
  const totals = useMemo(() => dayTotals(shop.entries), [shop.entries]);
  const [y, m] = month.split("-").map(Number);
  const rows = useMemo(() => gstRows(shop.entries, shop.items, y, m - 1), [shop.entries, shop.items, y, m]);
  const bal = balances(shop.customers, shop.entries);
  const top = shop.customers.map((c) => ({ c, b: bal.get(c.id) ?? 0 })).filter((x) => x.b > 0).sort((a, b) => b.b - a.b).slice(0, 3);
  const impact = useMemo(() => impactStats(shop.entries, shop.events), [shop.entries, shop.events]);
  const pct = (x: number) => `${Math.round(x * 100)}%`;
  const low = shop.items.filter((i) => stockOf(i, shop.entries) <= i.reorderLevel);
  const sum = (k: "taxableValue" | "cgst" | "sgst" | "total") => rows.reduce((s, r) => s + r[k], 0);

  const download = () => {
    const csv = gstCsv(rows, shop.settings.gstin, shop.settings.shopName);
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `gst-${month}.csv`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };

  const speakSummary = () => {
    const r = summaryReply(lang);
    void speak(r.say, r.show, lang, true);
  };

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-5 p-4">
      <h1 className="text-3xl font-extrabold">{t("reports", lang)}</h1>

      <section className="rounded-2xl border-2 border-gray-200 bg-white p-4">
        <div className="flex items-center justify-between">
          <h2 className="text-2xl font-bold">{t("dailySummary", lang)}</h2>
          <button onClick={speakSummary} className="flex items-center gap-2 rounded-xl bg-gray-900 px-3 py-2 text-lg font-bold text-white">
            <SpeakerIcon size={20} /> {t("speakSummary", lang)}
          </button>
        </div>
        <dl className="mt-3 grid grid-cols-2 gap-3 text-xl">
          <Stat label={t("todaySales", lang)} v={totals.sales} />
          <Stat label={t("collections", lang)} v={totals.collection} />
          <Stat label={t("newCredit", lang)} v={totals.newCredit} />
          <Stat label={t("paymentsReceived", lang)} v={totals.payments} />
          <Stat label={t("cashSales", lang)} v={totals.cashSales} />
          <div>
            <dt className="text-base text-gray-600">{t("entriesToday", lang)}</dt>
            <dd className="text-2xl font-extrabold">{totals.count}</dd>
          </div>
        </dl>
        {top.length > 0 && (
          <div className="mt-4">
            <div className="text-lg font-bold">{t("topCredit", lang)}</div>
            {top.map(({ c, b }) => (
              <div key={c.id} className="flex justify-between text-xl">
                <span>{c.name}</span>
                <span className="font-bold text-orange-700">₹{formatINR(b)}</span>
              </div>
            ))}
          </div>
        )}
        {low.length > 0 && (
          <div className="mt-4 text-xl">
            <span className="font-bold text-red-700">{t("lowStockItems", lang)}:</span> {low.map((i) => i.labels[lang]).join(", ")}
          </div>
        )}
      </section>

      <section className="rounded-2xl border-2 border-gray-200 bg-white p-4" data-testid="impact">
        <h2 className="text-2xl font-bold">{t("impact", lang)}</h2>
        <dl className="mt-3 grid grid-cols-2 gap-3 text-lg">
          {[
            [t("byVoice", lang), impact.entries ? `${pct(impact.voiceShare)} (${impact.voice}/${impact.entries})` : "–"],
            [t("timeToSave", lang), impact.medianSeconds !== null ? `${impact.medianSeconds} s` : "–"],
            [t("corrected", lang), impact.entries ? pct(impact.correctedShare) : "–"],
            [t("remindersSent", lang), String(impact.remindersSent)],
            [t("collectedAfter", lang), `₹${formatINR(impact.collectedAfterReminders)}`],
          ].map(([k, v]) => (
            <div key={k} className="rounded-xl bg-gray-50 p-3">
              <dt className="text-base text-gray-600">{k}</dt>
              <dd className="text-2xl font-extrabold">{v}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section className="rounded-2xl border-2 border-gray-200 bg-white p-4">
        <h2 className="text-2xl font-bold">{t("gstCsv", lang)}</h2>
        <div className="mt-2 text-base text-gray-700">GSTIN {shop.settings.gstin}</div>
        <div className="mt-3 flex flex-wrap items-center gap-3">
          <label className="text-xl">
            {t("month", lang)}{" "}
            <input type="month" value={month} onChange={(e) => setMonth(e.target.value)} className="rounded-lg border-2 border-gray-300 px-2 py-1 text-xl" />
          </label>
          <button onClick={download} className="flex items-center gap-2 rounded-xl bg-green-700 px-4 py-3 text-xl font-bold text-white" data-testid="download-csv">
            <DownloadIcon /> {t("download", lang)}
          </button>
        </div>
        <div className="mt-3 text-lg">
          {rows.length} {t("rows", lang)} · {t("taxable", lang)} ₹{formatINR(sum("taxableValue"))} · CGST ₹{formatINR(sum("cgst"))} · SGST ₹{formatINR(sum("sgst"))} · {t("total", lang)} ₹{formatINR(sum("total"))}
        </div>
        {rows.length > 0 && (
          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-left text-base">
              <thead>
                <tr className="border-b-2 border-gray-300">
                  <th className="py-1 pr-2">Invoice</th><th className="pr-2">Date</th><th className="pr-2">Item</th><th className="pr-2">HSN</th><th className="pr-2 text-right">Taxable</th><th className="pr-2 text-right">GST</th><th className="pr-2 text-right">CGST</th><th className="pr-2 text-right">SGST</th><th className="text-right">Total</th>
                </tr>
              </thead>
              <tbody>
                {rows.slice(-20).map((r, i) => (
                  <tr key={i} className="border-b border-gray-100">
                    <td className="py-1 pr-2 whitespace-nowrap">{r.invoiceNo}</td><td className="pr-2 whitespace-nowrap">{r.date}</td><td className="pr-2">{r.item}</td><td className="pr-2">{r.hsn}</td>
                    <td className="pr-2 text-right">{r.taxableValue.toFixed(2)}</td><td className="pr-2 text-right">{r.gstRate}%</td><td className="pr-2 text-right">{r.cgst.toFixed(2)}</td><td className="pr-2 text-right">{r.sgst.toFixed(2)}</td><td className="text-right font-bold">{r.total.toFixed(2)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}

function Stat({ label, v }: { label: string; v: number }) {
  return (
    <div>
      <dt className="text-base text-gray-600">{label}</dt>
      <dd className="text-2xl font-extrabold">₹{formatINR(v)}</dd>
    </div>
  );
}
