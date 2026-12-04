import { Link } from "@/src/components/ui/navigation-link";
import styles from "./tabs.module.css";

export function Tabs({ label, tabs }: {
  label: string;
  tabs: ReadonlyArray<{ href: string; label: string; current: boolean }>;
}) {
  return (
    <nav aria-label={label} className={styles.tabs}>
      {tabs.map((tab) => (
        <Link key={tab.href} href={tab.href} className={styles.tab} aria-current={tab.current ? "page" : undefined}>
          {tab.label}
        </Link>
      ))}
    </nav>
  );
}
