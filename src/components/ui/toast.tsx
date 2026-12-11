"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { Icon, type IconName } from "./icon";
import styles from "./toast.module.css";

type ToastTone = "success" | "neutral" | "warning" | "error";
type ShowToast = (message: string, tone?: ToastTone) => void;
type Toast = { message: string; tone: ToastTone; key: number };
const modalToastEvent = "ecskwela:modal-toast";

const ToastContext = createContext<ShowToast>(() => {});
const icons = { success: "check", neutral: "info", warning: "warning", error: "error" } satisfies Record<ToastTone, IconName>;

export function useToast(): ShowToast {
  return useContext(ToastContext);
}

/** A new action result can announce the same message again. */
export function useActionToast(result: unknown, message: string | undefined, tone: ToastTone): void {
  const show = useToast();
  const announced = useRef<unknown>(undefined);

  useEffect(() => {
    if (!message || Object.is(announced.current, result)) return;
    announced.current = result;
    show(message, tone);
  }, [result, message, tone, show]);
}

export function ActionToast({ result, message, tone = "neutral" }: {
  result: unknown;
  message: string;
  tone?: ToastTone;
}) {
  useActionToast(result, message, tone);
  return null;
}

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toast, setToast] = useState<Toast | null>(null);
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const area = useRef<HTMLDivElement>(null);
  const previousFocus = useRef<HTMLElement | null>(null);
  const remainder = useRef<{ toast: Toast; milliseconds: number } | null>(null);
  const paused = hovered || focused;

  const show = useCallback<ShowToast>((message, tone = "neutral") => {
    const modal = document.activeElement?.closest("dialog:modal") ?? document.querySelector("dialog:modal");
    if (modal && area.current?.closest("dialog") !== modal && !modal.dispatchEvent(
      new CustomEvent(modalToastEvent, { cancelable: true, detail: { message, tone } }),
    )) return;
    setToast((current) => ({ message, tone, key: (current?.key ?? 0) + 1 }));
  }, []);

  const dismiss = useCallback(() => {
    setToast(null);
    setHovered(false);
    setFocused(false);
  }, []);

  useEffect(() => {
    // The native top layer makes the page's live regions and controls inert.
    const dialog = area.current?.closest("dialog");
    if (!dialog) return;
    function receive(event: Event) {
      const { detail } = event as CustomEvent<{ message: string; tone: ToastTone }>;
      event.preventDefault();
      show(detail.message, detail.tone);
    }
    dialog.addEventListener("close", dismiss);
    dialog.addEventListener(modalToastEvent, receive);
    return () => {
      dialog.removeEventListener("close", dismiss);
      dialog.removeEventListener(modalToastEvent, receive);
    };
  }, [dismiss, show]);

  useEffect(() => {
    if (!toast || paused) return;
    const milliseconds = remainder.current?.toast === toast
      ? remainder.current.milliseconds
      : toast.tone === "error" || toast.tone === "warning" ? 8_000 : 5_000;
    const started = performance.now();
    const timeout = window.setTimeout(dismiss, milliseconds);
    return () => {
      window.clearTimeout(timeout);
      remainder.current = { toast, milliseconds: Math.max(0, milliseconds - (performance.now() - started)) };
    };
  }, [toast, paused, dismiss]);

  const message = toast && <span key={toast.key}>{toast.message}</span>;
  return (
    <ToastContext.Provider value={show}>
      {children}
      <div ref={area} className={toast ? `app-theme ${styles.toast}` : styles.toast} data-tone={toast?.tone}
        onPointerEnter={() => { if (toast) setHovered(true); }}
        onPointerLeave={() => setHovered(false)}
        onFocus={(event) => {
          previousFocus.current = event.relatedTarget instanceof HTMLElement ? event.relatedTarget : null;
          setFocused(true);
        }}
        onBlur={(event) => { if (!event.currentTarget.contains(event.relatedTarget)) setFocused(false); }}>
        {toast && <Icon name={icons[toast.tone]} className={styles.icon} />}
        <span role="alert" aria-atomic="true">{toast?.tone === "error" && message}</span>
        <span role="status" aria-atomic="true">{toast?.tone !== "error" && message}</span>
        {toast && <button type="button" aria-label="Dismiss notification" className={styles.dismiss} onClick={(event) => {
          if (document.activeElement === event.currentTarget) previousFocus.current?.focus();
          dismiss();
        }}><Icon name="close" size={16} /></button>}
      </div>
    </ToastContext.Provider>
  );
}
