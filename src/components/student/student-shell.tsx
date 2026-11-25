import type { ReactNode } from "react";
import { AccountMenu } from "@/src/components/account/account-menu";
import { StudentIcon } from "./student-icons";
import { StudentNavDrawer } from "./student-nav-drawer";
import { StudentBrand, StudentNavLinks, type StudentSection } from "./student-nav-links";
import styles from "./student-shell.module.css";

export type StudentAccount = { fullName: string | null; initials: string | null; email: string | null };

function AccountIdentity({ account }: { account: StudentAccount | "loading" | null }) {
  if (account === "loading") {
    return (
      <div className={styles.identity} aria-hidden="true">
        <span className={styles.avatar} />
        <span className={styles.identityText} style={{ gap: "0.375rem", inlineSize: "8rem" }}>
          <span className={styles.skeletonLine} />
          <span className={styles.skeletonLine} style={{ inlineSize: "70%" }} />
        </span>
      </div>
    );
  }
  if (!account || (!account.fullName && !account.email)) return null;
  const { fullName, initials, email } = account;
  return (
    <div className={styles.identity}>
      <span className={styles.avatar} aria-hidden="true">
        {initials ?? <StudentIcon name="user" size={16} />}
      </span>
      <span className={styles.identityText}>
        {fullName && <span className={styles.name} title={fullName}>{fullName}</span>}
        {email && <span className={styles.email} title={email}>{email}</span>}
      </span>
    </div>
  );
}

// Presentation only: callers pass data they have already read through the existing access checks.
export function StudentShell({ account, current, children }: {
  account: StudentAccount | "loading" | null;
  current: StudentSection;
  children: ReactNode;
}) {
  return (
    <div className={`student-frame student-theme ${styles.shell}`}>
      <header className={styles.sidebar}>
        <StudentBrand />
        <nav aria-label="Student">
          <StudentNavLinks current={current} />
        </nav>
        <div className={styles.account}>
          <AccountIdentity account={account} />
          <AccountMenu />
        </div>
        <StudentNavDrawer current={current} />
      </header>
      {/* The route layout already provides <main>; this frame sits inside it until every page migrates. */}
      <div className={styles.content}>
        <div className={styles.contentInner}>{children}</div>
      </div>
    </div>
  );
}
