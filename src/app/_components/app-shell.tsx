import type { ReactNode } from "react";
import { AccountMenu } from "@/src/features/accounts/components/account-menu";
import { Icon } from "@/src/components/ui/icon";
import { NavDrawer } from "./nav-drawer";
import { AppBrand, NavLinks } from "./nav-links";
import { NAVIGATION, type AppRole } from "./navigation";
import styles from "./app-shell.module.css";

export type ShellAccount = { fullName: string | null; initials: string | null; email: string | null };

/** Profile tag and account actions for the signed-in shell. */
export function AccountIdentity({ account }: { account: ShellAccount | "loading" | null }) {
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
  if (!account || (!account.fullName && !account.email)) return <AccountMenu />;
  const { fullName, initials, email } = account;
  return (
    <AccountMenu triggerContent={
      <span className={styles.identity}>
        <span className={styles.avatar} aria-hidden="true">
          {initials ?? <Icon name="user" size={16} />}
        </span>
        <span className={styles.identityText}>
          {fullName && <span className={styles.name} title={fullName}>{fullName}</span>}
          {email && <span className={styles.email} title={email}>{email}</span>}
        </span>
      </span>
    } />
  );
}

// Presentation only: data reads stay in the route layout that renders this frame.
export function AppShell({ role, identity, children }: { role: AppRole; identity: ReactNode; children: ReactNode }) {
  return (
    <div className={`app-frame app-theme ${styles.shell}`}>
      <header className={styles.sidebar}>
        <AppBrand role={role} />
        <nav aria-label={NAVIGATION[role].label}>
          <NavLinks role={role} />
        </nav>
        <div className={styles.account}>
          {identity}
        </div>
        <NavDrawer role={role} />
      </header>
      <main className={styles.content}>
        <div className={styles.contentInner}>{children}</div>
      </main>
    </div>
  );
}
