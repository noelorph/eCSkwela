import type { ReactNode } from "react";
import { AccountMenu } from "@/src/components/account/account-menu";
import { Icon } from "@/src/components/ui/icon";
import { NavDrawer } from "./nav-drawer";
import { AppBrand, NavLinks } from "./nav-links";
import { NAVIGATION, type AppRole } from "./navigation";
import styles from "./app-shell.module.css";

export type ShellAccount = { fullName: string | null; initials: string | null; email: string | null };

function AccountIdentity({ account }: { account: ShellAccount | "loading" | null }) {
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
        {initials ?? <Icon name="user" size={16} />}
      </span>
      <span className={styles.identityText}>
        {fullName && <span className={styles.name} title={fullName}>{fullName}</span>}
        {email && <span className={styles.email} title={email}>{email}</span>}
      </span>
    </div>
  );
}

// Presentation only: callers pass data they have already read through the existing access checks.
export function AppShell({ role, account, current, children }: {
  role: AppRole;
  account: ShellAccount | "loading" | null;
  current: string;
  children: ReactNode;
}) {
  return (
    <div className={`app-frame app-theme ${styles.shell}`}>
      <header className={styles.sidebar}>
        <AppBrand role={role} />
        <nav aria-label={NAVIGATION[role].label}>
          <NavLinks role={role} current={current} />
        </nav>
        <div className={styles.account}>
          <AccountIdentity account={account} />
          <AccountMenu />
        </div>
        <NavDrawer role={role} current={current} />
      </header>
      {/* The route layout already provides <main>; this frame sits inside it until every page migrates. */}
      <div className={styles.content}>
        <div className={styles.contentInner}>{children}</div>
      </div>
    </div>
  );
}
