import { useSyncExternalStore } from "react";
import { store } from "./lib/db";
import { engine } from "./lib/engine";

export const useShop = () => useSyncExternalStore(store.subscribe, store.get, store.get);
export const useEngine = () =>
  useSyncExternalStore(
    (cb) => engine.subscribe(cb),
    () => engine.state,
    () => engine.state,
  );
export const useLang = () => useShop().settings.uiLang;
