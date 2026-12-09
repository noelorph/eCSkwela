"use client";

import { Link } from "@/src/components/ui/navigation-link";
import { usePathname, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useRef, useState } from "react";
import { PATHS } from "@/src/config/paths";
import { Icon } from "@/src/components/ui/icon";
import { currentSection } from "./current-section";
import { NAVIGATION, type AppRole } from "./navigation";
import styles from "./app-shell.module.css";

export function AppBrand({ role, onNavigate }: { role: AppRole; onNavigate?: () => void }) {
  const [truncated, setTruncated] = useState(false);
  const [labelDismissed, setLabelDismissed] = useState(false);
  const text = useRef<HTMLSpanElement>(null);
  const roleLabel = NAVIGATION[role].label;

  useEffect(() => {
    const lines = Array.from(text.current?.children ?? []);
    const observer = new ResizeObserver(() => {
      setTruncated(lines.some((line) => line.clientWidth > 1 && line.scrollWidth > line.clientWidth));
    });
    for (const line of lines) observer.observe(line);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!truncated) return;

    function dismissLabel(event: KeyboardEvent) {
      if (event.key === "Escape") setLabelDismissed(true);
    }
    window.addEventListener("keydown", dismissLabel);
    return () => window.removeEventListener("keydown", dismissLabel);
  }, [truncated]);

  return (
    <Link href={NAVIGATION[role].home} className={styles.brand} onClick={onNavigate}
      data-truncated={truncated && !labelDismissed ? "" : undefined}
      onFocus={() => setLabelDismissed(false)} onPointerEnter={() => setLabelDismissed(false)}>
      <span className={styles.brandMark} aria-hidden="true">&lt;/&gt;</span>
      <span ref={text} className={styles.brandText}>
        <span>eCSkwela</span>
        <span className={styles.brandRole}>{roleLabel}</span>
      </span>
      <span className={styles.brandLabel} aria-hidden="true">eCSkwela {roleLabel}</span>
    </Link>
  );
}

function LinkList({ role, current, onNavigate }: {
  role: AppRole;
  current: string | null;
  onNavigate?: () => void;
}) {
  return (
    <ul className={styles.navList}>
      {NAVIGATION[role].links.map((link) => {
        const isCatalogueLink = role === "student" && (link.section === "courses" || link.section === "saved");
        return (
          <li key={link.section}>
            <Link href={link.href} className={styles.navLink} onClick={onNavigate}
              onNavigate={isCatalogueLink ? (event) => {
                const { pathname, search } = window.location;
                if (pathname !== PATHS.STUDENT.COURSES) return;
                event.preventDefault();
                if (link.href !== pathname + search) window.history.pushState(null, "", link.href);
              } : undefined}
              aria-current={link.section === current ? "page" : undefined}>
              <Icon name={link.icon} />
              <span className={styles.navLinkLabel}>{link.label}</span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

function CurrentLinkList({ role, onNavigate }: { role: AppRole; onNavigate?: () => void }) {
  const pathname = usePathname() ?? "";
  const search = useSearchParams()?.toString() ?? "";
  return <LinkList role={role} current={currentSection(role, pathname, search)} onNavigate={onNavigate} />;
}

// The URL is only known at request time, so the current marker streams in after the static shell.
export function NavLinks({ role, onNavigate }: { role: AppRole; onNavigate?: () => void }) {
  return (
    <>
      <p className={styles.navLabel} aria-hidden="true">Navigate</p>
      <Suspense fallback={<LinkList role={role} current={null} />}>
        <CurrentLinkList role={role} onNavigate={onNavigate} />
      </Suspense>
    </>
  );
}
