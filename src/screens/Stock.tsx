import { useShop } from "../hooks";
import { t } from "../i18n";
import { stockOf } from "../lib/ledger";
import { formatINR } from "../lib/text";
import { upsertItem } from "../lib/db";
import { AlertIcon, CheckIcon } from "../components/Icons";

export function Stock() {
  const shop = useShop();
  const lang = shop.settings.uiLang;
  const rows = shop.items
    .map((i) => ({ i, s: stockOf(i, shop.entries) }))
    .sort((a, b) => a.s / Math.max(1, a.i.reorderLevel) - b.s / Math.max(1, b.i.reorderLevel));
  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-4 p-4">
      <h1 className="text-3xl font-extrabold">{t("stock", lang)}</h1>
      <ul className="flex flex-col gap-3" data-testid="stock-list">
        {rows.map(({ i, s }) => {
          const low = s <= i.reorderLevel;
          return (
            <li key={i.id} className={`rounded-2xl border-2 bg-white p-3 ${low ? "border-red-500" : "border-gray-200"}`}>
              <div className="flex items-center gap-3">
                <div className="min-w-0 flex-1">
                  <div className="text-2xl font-bold">
                    {i.labels[lang]} {lang !== "en" && <span className="text-lg font-normal text-gray-600">({i.labels.en})</span>}
                  </div>
                  <div className="text-base text-gray-700">
                    ₹{formatINR(i.price)}/{i.unit} · HSN {i.hsn} · GST {i.gstRate}%
                  </div>
                </div>
                <div className="text-right">
                  <div className={`text-3xl font-extrabold ${low ? "text-red-700" : "text-gray-900"}`} data-testid={`stock-${i.name}`}>
                    {s} <span className="text-xl">{i.unit}</span>
                  </div>
                  <span className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-base font-bold ${low ? "bg-red-600 text-white" : "bg-green-100 text-green-900"}`}>
                    {low ? <AlertIcon size={16} /> : <CheckIcon size={16} />} {low ? t("low", lang) : t("ok", lang)}
                  </span>
                </div>
              </div>
              <label className="mt-2 flex items-center gap-2 text-lg">
                {t("reorderLevel", lang)}:
                <input
                  type="number"
                  inputMode="decimal"
                  min={0}
                  defaultValue={i.reorderLevel}
                  onBlur={(e) => {
                    const v = Number(e.target.value);
                    if (!Number.isNaN(v) && v !== i.reorderLevel) void upsertItem({ ...i, reorderLevel: v });
                  }}
                  className="w-24 rounded-lg border-2 border-gray-300 px-2 py-1 text-lg"
                />
                {i.unit}
              </label>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
