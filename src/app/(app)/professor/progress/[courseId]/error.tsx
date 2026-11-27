"use client";

import { useTransition } from "react";
import { PATHS } from "@/src/config/paths";
import { Button, ButtonLink } from "@/src/components/ui/button";
import { EmptyState } from "@/src/components/ui/empty-state";
import { PageHeader } from "@/src/components/ui/page-header";
import actions from "@/src/components/ui/actions.module.css";
import panel from "@/src/components/ui/panel.module.css";

export default function CourseProgressError({ retry }: { retry: () => void }) {
  const [pending, startTransition] = useTransition();

  return (
    <>
      <PageHeader title="Course progress unavailable" />
      <section aria-label="Error details" className={panel.panel}>
        <div className={panel.panelBody}>
          <EmptyState icon="info" tone="danger">
            <p role="alert">Course progress could not be loaded. Try again in a moment.</p>
            {pending && <p role="status">Loading course progress…</p>}
            <div className={actions.actions}>
              <Button variant="primary" pending={pending} onClick={() => startTransition(retry)}>Try again</Button>
              <ButtonLink href={PATHS.PROFESSOR.HOME}>Your courses</ButtonLink>
            </div>
          </EmptyState>
        </div>
      </section>
    </>
  );
}
