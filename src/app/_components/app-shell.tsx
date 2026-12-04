import type { ReactNode } from "react";
import { AccountMenu } from "@/src/features/accounts/components/account-menu";
import { Icon } from "@/src/components/ui/icon";
import { Skeleton } from "@/src/components/ui/skeleton";
import { ROLE_PROFILE } from "@/src/config/paths";
import { NavDrawer } from "./nav-drawer";
import { AppBrand, NavLinks } from "./nav-links";
import { NAVIGATION, type AppRole } from "./navigation";
import styles from "./app-shell.module.css";

export type ShellAccount = { fullName: string | null; initials: string | null; email: string | null };

/** Profile tag and account actions for the signed-in shell. */
export function AccountIdentity({ account, role }: { account: ShellAccount | "loading" | null; role?: AppRole }) {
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
  const profileHref = role ? ROLE_PROFILE[role] : undefined;
  if (!account || (!account.fullName && !account.email)) return <AccountMenu profileHref={profileHref} />;
  const { fullName, initials, email } = account;
  return (
    <AccountMenu profileHref={profileHref} triggerContent={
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
export function AppShell({ role, identity, children }: { role?: AppRole; identity?: ReactNode; children: ReactNode }) {
  return (
    <div className={`app-frame app-theme ${styles.shell}`}>
      <header className={styles.sidebar}>
        {role ? (
          <>
            <AppBrand role={role} />
            <nav aria-label={NAVIGATION[role].label}>
              <NavLinks role={role} />
            </nav>
            <div className={styles.account}>{identity}</div>
            <NavDrawer role={role} />
          </>
        ) : (
          <div className={styles.sidebarPlaceholder} aria-hidden="true">
            <Skeleton width="8rem" height="1.25rem" />
            <Skeleton width="7rem" height="1.25rem" />
            <Skeleton width="6rem" height="1.25rem" />
          </div>
        )}
      </header>
      <main className={styles.content}>
        <div className={styles.contentInner}>{children}</div>
      </main>
    </div>
  );
}
