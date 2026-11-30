import { engine } from "../lib/engine";
import { useShop } from "../hooks";
import { t } from "../i18n";
import type { Lang } from "../lib/types";

const OPTIONS: { v: Lang; label: string }[] = [
  { v: "te", label: "తెలుగు" },
  { v: "hi", label: "हिंदी" },
  { v: "en", label: "English" },
];

/**
 * The browser recogniser hears one language at a time. Telugu spoken while it
 * listens in English comes back as just the name ("Lakshmi"), so the choice is
 * kept visible right under the mic.
 */
export function LangChips({ highlight = false }: { highlight?: boolean }) {
  const { settings } = useShop();
  const current = settings.voiceLang === "auto" ? settings.uiLang : settings.voiceLang;
  return (
    <div className={`flex flex-wrap items-center justify-center gap-2 ${highlight ? "rounded-2xl bg-yellow-100 p-2" : ""}`} role="group" aria-label={t("listeningIn", settings.uiLang)}>
      <span className="text-lg font-semibold text-gray-700">🎤 {t("listeningIn", settings.uiLang)}:</span>
      {OPTIONS.map((o) => (
        <button
          key={o.v}
          onClick={() => void engine.setListeningLang(o.v)}
          aria-pressed={current === o.v}
          data-testid={`listen-${o.v}`}
          className={`rounded-full border-2 px-4 py-2 text-lg font-bold ${current === o.v ? "border-green-700 bg-green-700 text-white" : "border-gray-400 bg-white text-gray-900"}`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}
