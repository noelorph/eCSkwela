"use client";

import { useLayoutEffect, useRef } from "react";
import { StudentIcon } from "./student-icons";
import { StudentBrand, StudentNavLinks, type StudentSection } from "./student-nav-links";
import styles from "./student-shell.module.css";

export function StudentNavDrawer({ current }: { current: StudentSection }) {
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
        <StudentIcon name="menu" />
      </button>
      <dialog ref={dialog} className={styles.drawer} aria-label="Student navigation"
        onClick={(event) => { if (event.target === event.currentTarget) close(); }}>
        <StudentBrand />
        <nav aria-label="Student">
          <StudentNavLinks current={current} onNavigate={close} />
        </nav>
        <button type="button" className={styles.drawerClose} aria-label="Close navigation" autoFocus onClick={close}>
          <StudentIcon name="close" />
        </button>
      </dialog>
    </>
  );
}
