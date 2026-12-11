"use client";

import { useLayoutEffect, useRef, useState } from "react";

export function useFormDialog() {
  const trigger = useRef<HTMLButtonElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const [isOpen, setOpen] = useState(false);

  useLayoutEffect(() => {
    const element = dialog.current;
    if (!isOpen || !element) return;
    element.showModal();
    const firstField = element.querySelector("input");
    firstField?.focus();
    firstField?.select();
    return () => {
      element.close();
      // A cached route can hide this dialog while preserving its component state.
      setOpen(false);
    };
  }, [isOpen]);

  return {
    trigger,
    dialog,
    isOpen,
    open: () => setOpen(true),
    close: () => {
      const wasOpen = dialog.current?.open;
      dialog.current?.close();
      setOpen(false);
      if (wasOpen) trigger.current?.focus();
    },
  };
}
