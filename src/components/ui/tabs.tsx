import { Link } from "@/src/components/ui/navigation-link";
import styles from "./tabs.module.css";

export function Tabs({ label, tabs, onSelect }: {
  label: string;
  tabs: ReadonlyArray<{ href: string; label: string; current: boolean }>;
  onSelect?: (href: string) => void;
}) {
  return (
    <nav aria-label={label} className={styles.tabs}>
      {tabs.map((tab) => (
        <Link key={tab.href} href={tab.href} className={styles.tab} aria-current={tab.current ? "page" : undefined}
          prefetch={onSelect ? false : undefined} onNavigate={onSelect ? (event) => {
            event.preventDefault();
            if (!tab.current) onSelect(tab.href);
          } : undefined}>
          {tab.label}
        </Link>
      ))}
    </nav>
  );
}
