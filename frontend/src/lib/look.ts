import { useSyncExternalStore } from "react";

/** Escolha temporária entre as versões A e B; some quando uma delas for aprovada. */
export type Look = "a" | "b";

const listeners = new Set<() => void>();

const read = (): Look => (document.documentElement.dataset.look === "b" ? "b" : "a");

export function setLook(look: Look) {
  document.documentElement.dataset.look = look;
  try {
    localStorage.setItem("look", look);
  } catch {
    // armazenamento bloqueado: vale só até recarregar
  }
  listeners.forEach((notify) => notify());
}

export function initLook() {
  let saved: string | null = new URLSearchParams(window.location.search).get("v");
  try {
    saved ??= localStorage.getItem("look");
  } catch {
    // sem armazenamento, fica a versão A
  }
  setLook(saved === "b" ? "b" : "a");
}

export const useLook = () =>
  useSyncExternalStore((notify) => {
    listeners.add(notify);
    return () => listeners.delete(notify);
  }, read);
