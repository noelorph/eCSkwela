"use client";

import { LEARNING_WORKSPACE_ERROR_TITLE, LearningWorkspaceErrorBody } from "@/src/features/learning/components/learning-workspace-error";
import { EmptyState } from "@/src/components/ui/empty-state";
import panel from "@/src/components/ui/panel.module.css";
import { PageHeader } from "@/src/components/ui/page-header";

// Renders inside the (redesigned) layout, so the sidebar stays available.
export default function StudentError({ retry }: { retry: () => void }) {
  return (
    <>
      <PageHeader title={LEARNING_WORKSPACE_ERROR_TITLE} />
      <section aria-label="Error details" className={panel.panel}>
        <div className={panel.panelBody}>
          <EmptyState icon="info" tone="danger">
            <LearningWorkspaceErrorBody retry={retry} />
          </EmptyState>
        </div>
      </section>
    </>
  );
}
