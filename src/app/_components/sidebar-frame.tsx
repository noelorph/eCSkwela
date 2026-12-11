"use client";

import { useEffect, useId, useRef, useState, useSyncExternalStore } from "react";
import type { FocusEvent, PointerEvent, ReactNode } from "react";
import { Icon } from "@/src/components/ui/icon";
import { NavDrawer } from "./nav-drawer";
import { AppBrand, NavLinks } from "./nav-links";
import { NAVIGATION, type AppRole } from "./navigation";
import {
  defaultSidebarCollapsed,
  DESKTOP_SIDEBAR_QUERY,
  readSidebarCollapsed,
  saveSidebarCollapsed,
  subscribeSidebarPreference,
} from "./sidebar-preference";
import styles from "./app-shell.module.css";

const PEEK_DELAY_MS = 300;

export function SidebarFrame({ role, identity, children }: { role: AppRole; identity: ReactNode; children: ReactNode }) {
  const collapsed = useSyncExternalStore(subscribeSidebarPreference, readSidebarCollapsed, defaultSidebarCollapsed);
  const [peeking, setPeeking] = useState(false);
  const desktopToggle = useRef<HTMLButtonElement>(null);
  const navigationId = useId();
  const timer = useRef<number | undefined>(undefined);
  const pointerInside = useRef(false);
  const focusKeepsPeek = useRef(false);
  const ignoreFocus = useRef(false);

  function cancelDwell() {
    window.clearTimeout(timer.current);
    timer.current = undefined;
  }

  function handlePointerEnter(event: PointerEvent<HTMLElement>) {
    if (event.pointerType !== "mouse" && event.pointerType !== "pen") return;
    pointerInside.current = true;
    if (!collapsed || !window.matchMedia(DESKTOP_SIDEBAR_QUERY).matches) return;

    cancelDwell();
    timer.current = window.setTimeout(() => {
      timer.current = undefined;
      setPeeking(true);
    }, PEEK_DELAY_MS);
  }

  function handlePointerLeave(event: PointerEvent<HTMLElement>) {
    if (event.pointerType !== "mouse" && event.pointerType !== "pen") return;
    pointerInside.current = false;
    cancelDwell();
    if (!focusKeepsPeek.current) setPeeking(false);
  }

  function handleFocus(event: FocusEvent<HTMLElement>) {
    const isKeyboardFocus = event.target.matches(":focus-visible");
    focusKeepsPeek.current = isKeyboardFocus || Boolean(event.target.closest("[data-sidebar-account]"));
    if (ignoreFocus.current || !isKeyboardFocus) return;
    if (!collapsed || !window.matchMedia(DESKTOP_SIDEBAR_QUERY).matches) return;

    cancelDwell();
    setPeeking(true);
  }

  function handleBlur(event: FocusEvent<HTMLElement>) {
    if (event.currentTarget.contains(event.relatedTarget)) return;
    focusKeepsPeek.current = false;
    if (!pointerInside.current) setPeeking(false);
  }

  function toggleSidebar() {
    cancelDwell();
    setPeeking(false);
    saveSidebarCollapsed(!collapsed);
  }

  useEffect(() => {
    const desktop = window.matchMedia(DESKTOP_SIDEBAR_QUERY);
    let focusReset: number | undefined;

    function resetPeek() {
      cancelDwell();
      pointerInside.current = false;
      focusKeepsPeek.current = false;
      setPeeking(false);
    }

    function dismissPeek(event: KeyboardEvent) {
      if (event.key !== "Escape" || !desktop.matches || !readSidebarCollapsed()) return;

      cancelDwell();
      setPeeking(false);
      // The account disclosure can restore its trigger during the same Escape event.
      ignoreFocus.current = true;
      window.clearTimeout(focusReset);
      focusReset = window.setTimeout(() => { ignoreFocus.current = false; }, 0);
    }

    desktop.addEventListener("change", resetPeek);
    document.addEventListener("keydown", dismissPeek, true);
    return () => {
      cancelDwell();
      window.clearTimeout(focusReset);
      desktop.removeEventListener("change", resetPeek);
      document.removeEventListener("keydown", dismissPeek, true);
    };
  }, []);

  return (
    <div className={`app-frame app-theme ${styles.shell}`} data-sidebar-peek={peeking ? "" : undefined}>
      <div className={styles.sidebarColumn}>
        <header className={styles.sidebar} onPointerEnter={handlePointerEnter}
          onPointerLeave={handlePointerLeave} onFocus={handleFocus} onBlur={handleBlur}>
          <div className={styles.sidebarNavigation}>
            <div className={styles.sidebarHeading}>
              <AppBrand role={role} />
              <button ref={desktopToggle} type="button" className={styles.sidebarToggle}
                aria-label="Pin sidebar open" aria-pressed={!collapsed} aria-controls={navigationId}
                title={collapsed ? "Pin sidebar open" : "Collapse sidebar"} onClick={toggleSidebar}>
                <Icon name="chevron" />
              </button>
            </div>
            <nav id={navigationId} aria-label={NAVIGATION[role].label}>
              <NavLinks role={role} />
            </nav>
          </div>
          <div className={styles.account} data-sidebar-account="" onClick={() => {
            if (!collapsed || !window.matchMedia(DESKTOP_SIDEBAR_QUERY).matches) return;
            cancelDwell();
            setPeeking(true);
          }}>
            {identity}
          </div>
          <NavDrawer role={role} desktopToggle={desktopToggle} />
        </header>
      </div>
      {children}
    </div>
  );
}
