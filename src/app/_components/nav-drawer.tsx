"use client";

import { useLayoutEffect, useRef } from "react";
import type { RefObject } from "react";
import { Icon } from "@/src/components/ui/icon";
import { ToastProvider } from "@/src/components/ui/toast";
import { AppBrand, NavLinks } from "./nav-links";
import { NAVIGATION, type AppRole } from "./navigation";
import { DESKTOP_SIDEBAR_QUERY } from "./sidebar-preference";
import styles from "./app-shell.module.css";

export function NavDrawer({ role, desktopToggle }: { role: AppRole; desktopToggle: RefObject<HTMLButtonElement | null> }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);

  // Next keeps inactive routes mounted but hidden; close the modal so it cannot leave the page inert.
  useLayoutEffect(() => {
    const node = dialog.current;
    const desktop = window.matchMedia(DESKTOP_SIDEBAR_QUERY);

    function closeOnDesktop(event: MediaQueryListEvent) {
      if (!event.matches || !node?.open) return;
      node.close();
      desktopToggle.current?.focus();
    }

    desktop.addEventListener("change", closeOnDesktop);
    return () => {
      desktop.removeEventListener("change", closeOnDesktop);
      node?.close();
    };
  }, [desktopToggle]);

  const close = () => dialog.current?.close();
  const closeAndRestoreFocus = () => {
    close();
    trigger.current?.focus();
  };

  return (
    <>
      <button ref={trigger} type="button" className={styles.menuButton} aria-label="Open navigation" aria-haspopup="dialog"
        onClick={() => {
          dialog.current?.showModal();
          closeButton.current?.focus();
        }}>
        <Icon name="menu" />
      </button>
      <dialog ref={dialog} className={styles.drawer} aria-label={`${NAVIGATION[role].label} navigation`}
        onCancel={(event) => {
          event.preventDefault();
          closeAndRestoreFocus();
        }}
        onClick={(event) => { if (event.target === event.currentTarget) closeAndRestoreFocus(); }}>
        <ToastProvider>
          <div className={styles.drawerHeading}>
            <AppBrand role={role} onNavigate={close} />
            <button ref={closeButton} type="button" className={styles.drawerClose} aria-label="Close navigation" onClick={closeAndRestoreFocus}>
              <Icon name="close" />
            </button>
          </div>
          <nav aria-label={NAVIGATION[role].label}>
            <NavLinks role={role} onNavigate={close} />
          </nav>
        </ToastProvider>
      </dialog>
    </>
  );
}
