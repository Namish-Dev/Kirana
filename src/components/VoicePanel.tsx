import { useEffect, useRef } from "react";
import { engine } from "../lib/engine";
import { useEngine, useShop } from "../hooks";
import { t, type StrKey } from "../i18n";
import { formatINR } from "../lib/text";
import { billPaid, itemsText, type Draft } from "../lib/actions";
import type { Intent, Lang } from "../lib/types";
import { Waveform } from "./Waveform";
import { LangChips } from "./LangChips";
import {
  AlertIcon, BagIcon, BookIcon, BoxIcon, ChartIcon, CheckIcon, RupeeIcon, SearchIcon, TruckIcon, UndoIcon, WhatsAppIcon, XIcon,
} from "./Icons";

const INTENT_META: Record<Intent, { key: StrKey; cls: string; Icon: typeof BookIcon }> = {
  add_credit: { key: "credit", cls: "bg-orange-100 text-orange-900 border-orange-400", Icon: BookIcon },
  record_payment: { key: "payment", cls: "bg-green-100 text-green-900 border-green-500", Icon: RupeeIcon },
  cash_sale: { key: "sale", cls: "bg-blue-100 text-blue-900 border-blue-400", Icon: BagIcon },
  restock: { key: "restock", cls: "bg-purple-100 text-purple-900 border-purple-400", Icon: TruckIcon },
  check_balance: { key: "balanceQ", cls: "bg-gray-100 text-gray-900 border-gray-400", Icon: SearchIcon },
  check_stock: { key: "stockQ", cls: "bg-gray-100 text-gray-900 border-gray-400", Icon: BoxIcon },
  send_reminder: { key: "reminder", cls: "bg-emerald-100 text-emerald-900 border-emerald-500", Icon: WhatsAppIcon },
  daily_summary: { key: "summaryQ", cls: "bg-gray-100 text-gray-900 border-gray-400", Icon: ChartIcon },
  list_dues: { key: "balanceQ", cls: "bg-gray-100 text-gray-900 border-gray-400", Icon: SearchIcon },
  undo: { key: "undo", cls: "bg-red-100 text-red-900 border-red-400", Icon: UndoIcon },
  unknown: { key: "needMore", cls: "bg-gray-100 text-gray-900 border-gray-400", Icon: AlertIcon },
};

export function ConfirmCard({ d, lang }: { d: Draft; lang: Lang }) {
  const meta = INTENT_META[d.intent];
  const items = !d.items.length ? null : d.intent === "check_stock" ? d.items.map((i) => i.name).join(", ") : itemsText(d.items, lang).show;
  return (
    <div className={`rounded-2xl border-4 p-4 ${meta.cls}`} data-testid="confirm-card">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2 text-3xl leading-tight font-extrabold sm:text-4xl">
        {d.customerName && (
          <>
            <span>{d.customerName}</span>
            <span className="opacity-40">|</span>
          </>
        )}
        <span className="inline-flex items-center gap-2">
          <meta.Icon size={32} /> {t(meta.key, lang)}
        </span>
        {d.amount != null && d.amount > 0 && d.intent !== "restock" && (
          <>
            <span className="opacity-40">|</span>
            <span>₹{formatINR(d.amount)}</span>
          </>
        )}
      </div>
      {items && <div className="mt-2 text-2xl font-bold">{items}</div>}
      {billPaid(d) > 0 && (
        <div className="mt-2 text-2xl font-bold">
          {t("bill", lang)} ₹{formatINR(d.billTotal!)} · {t("paidNow", lang)} ₹{formatINR(billPaid(d))}
        </div>
      )}
      {d.isNewCustomer && d.customerName && (
        <div className="mt-2 inline-block rounded-full bg-yellow-300 px-3 py-1 text-lg font-bold text-yellow-950">★ {t("newCustomer", lang)}</div>
      )}
    </div>
  );
}

export function VoicePanel({ compact = false }: { compact?: boolean }) {
  const s = useEngine();
  const { settings } = useShop();
  const lang = settings.uiLang;
  const d = s.draft;
  const asking = s.phase === "confirm" || s.phase === "risky";
  const ref = useRef<HTMLDivElement>(null);
  // Bring the confirmation card into view when a question is asked.
  useEffect(() => {
    if (["confirm", "risky", "pick", "ask"].includes(s.phase)) ref.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }, [s.phase, s.draft]);
  const showCard = d && d.intent !== "unknown" && ["confirm", "risky", "ask", "pick", "done"].includes(s.phase) && !["daily_summary", "list_dues"].includes(d.intent);

  return (
    <div ref={ref} className={`flex scroll-mb-28 flex-col gap-3 ${compact ? "" : "w-full"}`} aria-live="polite">
      {!s.listening && s.transcript && s.phase !== "idle" && (
        <div className="text-lg text-gray-700">
          {t("heard", lang)}: <span className="font-semibold text-gray-900">“{s.transcript}”</span>
          {s.lastSource === "llm" && <span className="ml-2 rounded bg-indigo-100 px-2 text-sm text-indigo-800">AI</span>}
        </div>
      )}

      {s.phase === "thinking" && <div className="text-2xl font-bold text-amber-700">{t("thinking", lang)}</div>}

      {showCard && d && <ConfirmCard d={d} lang={lang} />}

      {s.phase === "risky" && (
        <div className="flex items-center gap-2 rounded-xl bg-red-600 p-3 text-xl font-bold text-white">
          <AlertIcon /> {t("riskyWarning", lang)}
        </div>
      )}

      {s.message && s.phase !== "idle" && (
        <div
          className={`rounded-2xl p-4 text-2xl font-bold ${
            s.tone === "success" ? "bg-green-700 text-white" : s.tone === "error" ? "bg-red-100 text-red-900" : s.tone === "question" ? "bg-yellow-100 text-yellow-950" : "bg-gray-100 text-gray-900"
          }`}
        >
          {s.message.show}
        </div>
      )}
      {s.langHint && s.transcript && (
        <div className="flex flex-col gap-2 rounded-2xl border-2 border-yellow-500 bg-yellow-50 p-3">
          <div className="text-lg text-gray-800">
            {t("heard", lang)}: <span className="font-bold">“{s.transcript}”</span>
          </div>
          <div className="text-lg font-semibold text-yellow-950">{t("langHint", lang)}</div>
          <LangChips highlight />
        </div>
      )}
      {s.message && s.phase === "idle" && s.tone === "error" && <div className="rounded-2xl bg-red-100 p-4 text-xl font-bold text-red-900">{s.message.show}</div>}

      {s.reminder && (
        <div className="rounded-2xl border-2 border-emerald-500 bg-[#e7ffdb] p-3">
          <div className="mb-1 flex items-center gap-2 text-lg font-bold text-emerald-900">
            <WhatsAppIcon /> {t("whatsappPreview", lang)} → {s.reminder.name}
          </div>
          <pre className="font-sans text-lg whitespace-pre-wrap text-gray-900 break-words">{s.reminder.text}</pre>
          {!s.reminder.phone && <div className="mt-1 text-base text-gray-700">{t("noPhone", lang)}</div>}
          {s.phase === "done" && (
            <a href={s.reminder.url} target="_blank" rel="noreferrer" className="mt-3 inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-5 py-3 text-xl font-bold text-white">
              <WhatsAppIcon /> {t("openWhatsapp", lang)}
            </a>
          )}
        </div>
      )}

      {s.phase === "pick" && d && (
        <div className="grid gap-3">
          <div className="text-xl font-bold">{t("whichOne", lang)}</div>
          {d.candidates.map((c) => (
            <button key={c} onClick={() => void engine.choose(c)} className="rounded-2xl border-4 border-gray-900 bg-white px-4 py-4 text-left text-2xl font-bold active:bg-gray-100">
              {c}
            </button>
          ))}
        </div>
      )}

      {s.listening && (
        <div className="rounded-2xl bg-white p-3 shadow ring-2 ring-red-500">
          <div className="flex items-center gap-2 text-xl font-bold text-red-700">
            <span className="h-3 w-3 animate-pulse rounded-full bg-red-600" /> {t("listening", lang)}
          </div>
          <Waveform analyser={s.analyser} active={s.listening} className="mt-2 h-14 w-full" />
          <div className="mt-2 min-h-8 text-2xl font-semibold text-gray-900">{s.interim || "…"}</div>
        </div>
      )}

      {asking && (
        <div className="grid grid-cols-2 gap-3">
          <button onClick={() => void engine.confirmYes()} className="flex items-center justify-center gap-2 rounded-2xl bg-green-700 py-5 text-3xl font-extrabold text-white active:bg-green-800" data-testid="yes">
            <CheckIcon size={36} /> {s.phase === "risky" ? t("yesSure", lang) : t("yes", lang)}
          </button>
          <button onClick={() => void engine.confirmNo()} className="flex items-center justify-center gap-2 rounded-2xl bg-red-600 py-5 text-3xl font-extrabold text-white active:bg-red-700" data-testid="no">
            <XIcon size={36} /> {t("no", lang)}
          </button>
        </div>
      )}
      {(s.phase === "pick" || s.phase === "ask") && (
        <button onClick={() => engine.cancel()} className="rounded-xl border-2 border-gray-400 py-3 text-xl font-bold text-gray-800">
          {t("cancel", lang)}
        </button>
      )}
    </div>
  );
}
