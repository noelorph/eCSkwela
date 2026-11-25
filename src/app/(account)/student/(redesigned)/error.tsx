"use client";

import { LEARNING_WORKSPACE_ERROR_TITLE, LearningWorkspaceErrorBody } from "@/src/components/learning/learning-workspace-error";
import { Icon } from "@/src/components/ui/icon";
import panel from "@/src/components/ui/panel.module.css";
import { PageTitle } from "@/src/components/ui/page-title";
import styles from "./student-home.module.css";

// Renders inside the (redesigned) layout, so the sidebar stays available.
export default function StudentError({ retry }: { retry: () => void }) {
  return (
    <>
      <div className={styles.pageHeader}><PageTitle>{LEARNING_WORKSPACE_ERROR_TITLE}</PageTitle></div>
      <section aria-label="Error details" className={panel.panel}>
        <div className={panel.panelBody}>
          <div className={styles.empty}>
            <span className={`${styles.emptyIcon} ${styles.errorIcon}`}><Icon name="info" /></span>
            <LearningWorkspaceErrorBody retry={retry} />
          </div>
        </div>
      </section>
    </>
  );
}
