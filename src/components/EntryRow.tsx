import { useShop } from "../hooks";
import { t, type StrKey } from "../i18n";
import { formatINR } from "../lib/text";
import type { Entry } from "../lib/types";
import { BagIcon, BookIcon, BoxIcon, RupeeIcon, TruckIcon } from "./Icons";

const META: Record<Entry["type"], { key: StrKey; cls: string; Icon: typeof BookIcon }> = {
  add_credit: { key: "credit", cls: "text-orange-700", Icon: BookIcon },
  record_payment: { key: "payment", cls: "text-green-700", Icon: RupeeIcon },
  cash_sale: { key: "sale", cls: "text-blue-700", Icon: BagIcon },
  restock: { key: "restock", cls: "text-purple-700", Icon: TruckIcon },
  stock_adjust: { key: "stock", cls: "text-gray-700", Icon: BoxIcon },
};

export function EntryRow({ e }: { e: Entry }) {
  const { customers, items, settings } = useShop();
  const lang = settings.uiLang;
  const m = META[e.type];
  const c = e.customerId ? customers.find((x) => x.id === e.customerId) : null;
  const lines = (e.items ?? []).map((li) => {
    const it = items.find((i) => i.id === li.itemId);
    return `${li.qty} ${li.unit} ${it ? it.labels[lang] : ""}`;
  });
  const d = new Date(e.ts);
  const today = d.toDateString() === new Date().toDateString();
  const time = today ? d.toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" }) : d.toLocaleDateString("en-IN", { day: "numeric", month: "short" });
  return (
    <li className={`flex items-center gap-3 p-3 ${e.deleted ? "opacity-40 line-through" : ""}`}>
      <m.Icon className={m.cls} size={28} />
      <div className="min-w-0 flex-1">
        <div className="truncate text-xl font-bold text-gray-900">
          {c?.name ?? lines.join(", ") ?? ""} {c && lines.length > 0 && <span className="font-normal text-gray-700">· {lines.join(", ")}</span>}
        </div>
        <div className={`text-base font-semibold ${m.cls}`}>
          {t(m.key, lang)} · {time} {e.invoiceNo && <span className="text-gray-500">· {e.invoiceNo}</span>}
        </div>
      </div>
      {e.amount > 0 && <div className={`text-2xl font-extrabold ${m.cls}`}>₹{formatINR(e.amount)}</div>}
    </li>
  );
}
