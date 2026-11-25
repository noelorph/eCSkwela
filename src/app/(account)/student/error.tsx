"use client";

import { useTransition } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Icon } from "@/src/components/ui/icon";
import { AppShell } from "@/src/components/app-shell/app-shell";
import panel from "@/src/components/ui/panel.module.css";
import { PageTitle } from "@/src/components/ui/page-title";
import styles from "./student-home.module.css";

export default function StudentError({ retry }: { retry: () => void }) {
  const [pending, startTransition] = useTransition();
  // Student home uses the redesigned frame; other student routes keep the existing workspace.
  const isHome = usePathname() === "/student";

  const message = <p role="alert">Your learning records could not be loaded. Try again in a moment.</p>;
  const status = pending && <p role="status">Loading your learning records…</p>;
  const actions = (
    <div className="flex flex-wrap gap-2">
      <button type="button" disabled={pending} onClick={() => startTransition(retry)}
        data-phase-one-action="primary">Try again</button>
      <Link href="/student" data-phase-one-action="secondary">Back to dashboard</Link>
    </div>
  );

  if (isHome) {
    return (
      <AppShell role="student" account={null} current="home">
        <div className={styles.pageHeader}><PageTitle>Learning workspace unavailable</PageTitle></div>
        <section aria-label="Error details" className={panel.panel}>
          <div className={panel.panelBody}>
            <div className={styles.empty}>
              <span className={`${styles.emptyIcon} ${styles.errorIcon}`}><Icon name="info" /></span>
              {message}
              {status}
              {actions}
            </div>
          </div>
        </section>
      </AppShell>
    );
  }

  return (
    <>
      <PageTitle>Learning workspace unavailable</PageTitle>
      <div className="grid max-w-[45rem] gap-4 rounded-2xl border border-slate-300 bg-white p-5 sm:p-8">
        {message}
        {status}
        {actions}
      </div>
    </>
  );
}
