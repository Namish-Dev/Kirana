import { useEffect, useState } from "react";
import { engine } from "./lib/engine";
import { loadAll, saveSettings } from "./lib/db";
import { useEngine, useShop } from "./hooks";
import { t, type StrKey } from "./i18n";
import type { Lang } from "./lib/types";
import { Home } from "./screens/Home";
import { Customers } from "./screens/Customers";
import { Stock } from "./screens/Stock";
import { Reports } from "./screens/Reports";
import { Settings } from "./screens/Settings";
import { MicButton } from "./components/MicButton";
import { VoicePanel } from "./components/VoicePanel";
import { BoxIcon, ChartIcon, GearIcon, HomeIcon, UsersIcon, XIcon } from "./components/Icons";

type Tab = "home" | "customers" | "stock" | "reports" | "settings";
const TABS: { id: Tab; key: StrKey; Icon: typeof HomeIcon }[] = [
  { id: "home", key: "home", Icon: HomeIcon },
  { id: "customers", key: "customers", Icon: UsersIcon },
  { id: "stock", key: "stock", Icon: BoxIcon },
  { id: "reports", key: "reports", Icon: ChartIcon },
  { id: "settings", key: "settings", Icon: GearIcon },
];

const isTyping = (el: EventTarget | null) => {
  const n = el as HTMLElement | null;
  return !!n && (n.tagName === "INPUT" || n.tagName === "TEXTAREA" || n.tagName === "SELECT" || n.isContentEditable);
};

/** Hold Space (or Ctrl+M) anywhere to talk; release to finish. */
function useHoldToTalk() {
  useEffect(() => {
    let held: "space" | "ctrlm" | null = null;
    const down = (e: KeyboardEvent) => {
      const space = e.code === "Space" && !e.ctrlKey && !e.altKey && !e.metaKey;
      const ctrlM = e.ctrlKey && (e.key === "m" || e.key === "M");
      if (!space && !ctrlM) return;
      if (space && isTyping(e.target)) return;
      e.preventDefault();
      if (e.repeat || held) return;
      held = space ? "space" : "ctrlm";
      void engine.startListening(undefined, true);
    };
    const up = (e: KeyboardEvent) => {
      if (!held) return;
      const release = (held === "space" && e.code === "Space") || (held === "ctrlm" && (e.key === "m" || e.key === "M" || e.key === "Control"));
      if (!release) return;
      e.preventDefault();
      held = null;
      engine.stopListening();
    };
    const blur = () => {
      if (held) {
        held = null;
        engine.stopListening();
      }
    };
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    window.addEventListener("blur", blur);
    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
      window.removeEventListener("blur", blur);
    };
  }, []);
}

function useOnline() {
  const [online, setOnline] = useState(typeof navigator === "undefined" ? true : navigator.onLine);
  useEffect(() => {
    const on = () => setOnline(true);
    const off = () => setOnline(false);
    window.addEventListener("online", on);
    window.addEventListener("offline", off);
    return () => {
      window.removeEventListener("online", on);
      window.removeEventListener("offline", off);
    };
  }, []);
  return online;
}

const LANG_BTNS: { v: Lang; label: string }[] = [
  { v: "te", label: "తెలుగు" },
  { v: "hi", label: "हिंदी" },
  { v: "en", label: "EN" },
];

export default function App() {
  const [ready, setReady] = useState(false);
  const [tab, setTab] = useState<Tab>(() => (location.hash.slice(1) as Tab) || "home");
  const shop = useShop();
  const s = useEngine();
  const online = useOnline();
  const lang = shop.settings.uiLang;
  useHoldToTalk();

  useEffect(() => {
    void loadAll().then(() => setReady(true));
  }, []);
  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);
  const go = (id: Tab) => {
    setTab(id);
    history.replaceState(null, "", `#${id}`);
    window.scrollTo(0, 0);
  };

  // Result sheet on non-home screens closes itself a few seconds after "done".
  const [doneHidden, setDoneHidden] = useState(false);
  useEffect(() => {
    setDoneHidden(false);
    if (s.phase !== "done") return;
    const timer = setTimeout(() => setDoneHidden(true), s.reminder ? 15000 : 5000);
    return () => clearTimeout(timer);
  }, [s.phase, s.message, s.reminder]);
  const active = s.listening || ["thinking", "confirm", "risky", "pick", "ask"].includes(s.phase) || (s.phase === "done" && !!s.message && !doneHidden);

  if (!ready) return <div className="flex h-screen items-center justify-center text-2xl font-bold">Kirana Voice Khata…</div>;

  return (
    <div className="min-h-screen bg-gray-50 pb-28 text-gray-900">
      <header className="sticky top-0 z-20 bg-green-900 text-white shadow">
        <div className="mx-auto flex max-w-3xl items-center gap-2 px-4 py-2">
          <div className="min-w-0 flex-1">
            <div className="text-lg leading-tight font-extrabold break-words sm:text-xl">{shop.settings.shopName}</div>
            <div className="kbd-hint text-sm font-semibold text-green-100" data-testid="hold-space">
              ⌨ Hold Space to talk <span className="opacity-80">· {t("holdHint", lang)}</span>
            </div>
          </div>
          <div className="flex gap-1" role="group" aria-label="language">
            {LANG_BTNS.map((b) => (
              <button
                key={b.v}
                onClick={() => void saveSettings({ ...shop.settings, uiLang: b.v })}
                aria-pressed={lang === b.v}
                className={`rounded-lg px-2 py-1 text-base font-bold ${lang === b.v ? "bg-white text-green-900" : "bg-green-800 text-white"}`}
              >
                {b.label}
              </button>
            ))}
          </div>
        </div>
        {!online && <div className="bg-yellow-300 px-4 py-1 text-center text-base font-bold text-yellow-950">{t("offline", lang)}</div>}
      </header>

      <main>
        {tab === "home" && <Home />}
        {tab === "customers" && <Customers />}
        {tab === "stock" && <Stock />}
        {tab === "reports" && <Reports />}
        {tab === "settings" && <Settings />}
      </main>

      {tab !== "home" && (
        <>
          <MicButton variant="fab" />
          {active && (
            <div className="fixed inset-x-0 bottom-20 z-40 mx-auto max-h-[70vh] max-w-3xl overflow-y-auto rounded-t-3xl border-t-4 border-green-700 bg-white p-4 pr-4 shadow-2xl">
              <button onClick={() => engine.cancel()} className="absolute top-2 right-2 rounded-full bg-gray-200 p-2" aria-label={t("cancel", lang)}>
                <XIcon />
              </button>
              <VoicePanel compact />
            </div>
          )}
        </>
      )}

      <nav className="fixed inset-x-0 bottom-0 z-50 border-t-2 border-gray-200 bg-white pb-[env(safe-area-inset-bottom)]">
        <div className="mx-auto grid max-w-3xl grid-cols-5">
          {TABS.map(({ id, key, Icon }) => (
            <button key={id} onClick={() => go(id)} className={`flex flex-col items-center gap-0.5 py-2 text-sm font-bold sm:text-base ${tab === id ? "text-green-800" : "text-gray-600"}`} aria-current={tab === id ? "page" : undefined}>
              <Icon size={28} strokeWidth={tab === id ? 2.6 : 2} />
              {t(key, lang)}
            </button>
          ))}
        </div>
      </nav>
    </div>
  );
}
