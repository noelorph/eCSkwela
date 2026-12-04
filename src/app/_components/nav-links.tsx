"use client";

import { Link } from "@/src/components/ui/navigation-link";
import { usePathname, useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { Icon } from "@/src/components/ui/icon";
import { currentSection } from "./current-section";
import { NAVIGATION, type AppRole } from "./navigation";
import styles from "./app-shell.module.css";

export function AppBrand({ role }: { role: AppRole }) {
  return (
    <Link href={NAVIGATION[role].home} className={styles.brand}>
      <span className={styles.brandMark} aria-hidden="true">&lt;/&gt;</span>
      <span className={styles.brandText}>eCSkwela</span>
      <span className={styles.brandRole}>{role}</span>
    </Link>
  );
}

function LinkList({ role, current, onNavigate }: { role: AppRole; current: string | null; onNavigate?: () => void }) {
  return (
    <ul className={styles.navList}>
      {NAVIGATION[role].links.map((link) => (
        <li key={link.section}>
          <Link href={link.href} className={styles.navLink} onClick={onNavigate}
            aria-current={link.section === current ? "page" : undefined}>
            <Icon name={link.icon} />{link.label}
          </Link>
        </li>
      ))}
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
