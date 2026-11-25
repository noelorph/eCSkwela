"use client";

import { useLayoutEffect, useRef } from "react";
import { Icon } from "@/src/components/ui/icon";
import { AppBrand, NavLinks } from "./nav-links";
import { NAVIGATION, type AppRole } from "./navigation";
import styles from "./app-shell.module.css";

export function NavDrawer({ role, current }: { role: AppRole; current: string }) {
  const dialog = useRef<HTMLDialogElement>(null);

  // Next keeps inactive routes mounted but hidden; close the modal so it cannot leave the page inert.
  useLayoutEffect(() => {
    const node = dialog.current;
    return () => node?.close();
  }, []);

  const close = () => dialog.current?.close();

  return (
    <>
      <button type="button" className={styles.menuButton} aria-label="Open navigation" aria-haspopup="dialog"
        onClick={() => dialog.current?.showModal()}>
        <Icon name="menu" />
      </button>
      <dialog ref={dialog} className={styles.drawer} aria-label={`${NAVIGATION[role].label} navigation`}
        onClick={(event) => { if (event.target === event.currentTarget) close(); }}>
        <AppBrand role={role} />
        <nav aria-label={NAVIGATION[role].label}>
          <NavLinks role={role} current={current} onNavigate={close} />
        </nav>
        <button type="button" className={styles.drawerClose} aria-label="Close navigation" autoFocus onClick={close}>
          <Icon name="close" />
        </button>
      </dialog>
    </>
  );
}
