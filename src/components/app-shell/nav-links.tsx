import Link from "next/link";
import { Icon } from "@/src/components/ui/icon";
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

export function NavLinks({ role, current, onNavigate }: { role: AppRole; current: string; onNavigate?: () => void }) {
  return (
    <>
      <p className={styles.navLabel} aria-hidden="true">Navigate</p>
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
    </>
  );
}
