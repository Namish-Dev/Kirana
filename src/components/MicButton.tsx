import { engine } from "../lib/engine";
import { useEngine, useShop } from "../hooks";
import { t } from "../i18n";
import { MicIcon } from "./Icons";

/** The big mic. Tap mode toggles; push-to-talk mode listens only while held. */
export function MicButton({ variant = "hero" }: { variant?: "hero" | "fab" }) {
  const s = useEngine();
  const { settings } = useShop();
  const lang = settings.uiLang;
  const ptt = settings.pushToTalk;
  const listening = s.listening;
  const busy = s.phase === "thinking";

  const handlers = ptt
    ? {
        onPointerDown: (e: React.PointerEvent) => {
          (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
          void engine.startListening(undefined, true);
        },
        onPointerUp: () => engine.stopListening(),
        onPointerCancel: () => engine.stopListening(),
        onContextMenu: (e: React.MouseEvent) => e.preventDefault(),
      }
    : { onClick: () => engine.toggleMic() };

  const label = listening ? (ptt ? t("listening", lang) : t("tapToStop", lang)) : busy ? t("thinking", lang) : ptt ? t("holdToTalk", lang) : t("tapToTalk", lang);

  if (variant === "fab") {
    return (
      <button
        {...handlers}
        aria-label={label}
        className={`fixed right-4 bottom-24 z-30 flex h-20 w-20 items-center justify-center rounded-full text-white shadow-xl select-none touch-none ${listening ? "bg-red-600 mic-pulse" : "bg-green-700 active:bg-green-800"}`}
      >
        <MicIcon size={40} />
      </button>
    );
  }
  return (
    <div className="flex flex-col items-center gap-3">
      <button
        {...handlers}
        aria-label={label}
        className={`relative flex h-48 w-48 items-center justify-center rounded-full text-white shadow-2xl select-none touch-none transition-transform active:scale-95 sm:h-56 sm:w-56 ${listening ? "bg-red-600 mic-pulse" : busy ? "bg-amber-600" : "bg-green-700 hover:bg-green-800"}`}
      >
        <MicIcon size={96} strokeWidth={1.8} />
      </button>
      <div className="text-2xl font-bold text-gray-900">{label}</div>
    </div>
  );
}
