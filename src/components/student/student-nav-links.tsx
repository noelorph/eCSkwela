import Link from "next/link";
import { StudentIcon, type StudentIconName } from "./student-icons";
import styles from "./student-shell.module.css";

export type StudentSection = "home" | "courses" | "diagnostic" | "saved";

const links: ReadonlyArray<{ section: StudentSection; href: string; label: string; icon: StudentIconName }> = [
  { section: "home", href: "/student", label: "Home", icon: "home" },
  { section: "courses", href: "/student/courses", label: "Courses", icon: "courses" },
  { section: "diagnostic", href: "/student/diagnostic", label: "Diagnostic", icon: "diagnostic" },
  { section: "saved", href: "/student/courses?view=saved", label: "Saved", icon: "saved" },
];

export function StudentBrand() {
  return (
    <Link href="/student" className={styles.brand}>
      <span className={styles.brandMark} aria-hidden="true">&lt;/&gt;</span>
      <span className={styles.brandText}>eCSkwela</span>
      <span className={styles.brandRole}>student</span>
    </Link>
  );
}

export function StudentNavLinks({ current, onNavigate }: { current: StudentSection; onNavigate?: () => void }) {
  return (
    <>
      <p className={styles.navLabel} aria-hidden="true">Navigate</p>
      <ul className={styles.navList}>
        {links.map((link) => (
          <li key={link.section}>
            <Link href={link.href} className={styles.navLink} onClick={onNavigate}
              aria-current={link.section === current ? "page" : undefined}>
              <StudentIcon name={link.icon} />{link.label}
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}
