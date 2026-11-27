import type { ReactNode } from "react";
import { metricStripClasses as metrics } from "@/src/components/ui/metric-strip";
import { pageHeaderClass } from "@/src/components/ui/page-header";
import { Skeleton } from "@/src/components/ui/skeleton";
import panel from "@/src/components/ui/panel.module.css";
import actions from "@/src/components/ui/actions.module.css";
import { CourseBadgeGrid } from "@/src/features/learning/progress/components/course-badge";
import styles from "./student-home.module.css";

function PanelSkeleton({ children }: { children: ReactNode }) {
  return (
    <div className={panel.panel}>
      <div className={panel.panelHeader}><Skeleton width="9rem" height="1.25rem" /><Skeleton width="4rem" height="0.75rem" /></div>
      <div className={panel.panelBody}>{children}</div>
    </div>
  );
}

function StepSkeleton({ children }: { children: ReactNode }) {
  return (
    <div style={{ display: "grid", gridTemplateColumns: "2rem minmax(0, 1fr)", gap: "1rem" }}>
      <Skeleton width="2rem" height="2rem" style={{ borderRadius: "999px" }} />
      <div style={{ display: "grid", gap: "0.75rem" }}>{children}</div>
    </div>
  );
}

// Same shapes as the loaded page so content does not jump when it arrives.
export function StudentHomeSkeleton() {
  return (
    <>
      <p className="sr-only" role="status">Checking account access…</p>
      <div className={pageHeaderClass} aria-hidden="true">
        <div style={{ display: "grid", gap: "0.5rem", gridTemplateColumns: "minmax(0, 1fr)", minInlineSize: 0 }}>
          <Skeleton width="14rem" height="2rem" />
          <Skeleton width="22rem" height="1rem" />
        </div>
        <Skeleton width="10rem" height="2.75rem" />
      </div>
      <div className={metrics.metrics} aria-hidden="true">
        {["in-progress", "completed", "badges", "diagnostic"].map((key) => (
          <div key={key} className={metrics.metric}>
            <Skeleton width="5rem" height="0.75rem" />
            <Skeleton width="3rem" height="2rem" />
            <Skeleton width="6rem" height="0.875rem" />
          </div>
        ))}
      </div>
      <div className={styles.panels} aria-hidden="true">
        <PanelSkeleton>
          <Skeleton width="60%" height="1.5rem" />
          <Skeleton width="100%" height="3.5rem" />
          <Skeleton width="100%" height="0.375rem" />
          <div className={actions.actions}><Skeleton width="11rem" height="2.75rem" /><Skeleton width="9rem" height="2.75rem" /></div>
          <Skeleton width="100%" height="2.5rem" />
          <Skeleton width="100%" height="2.5rem" />
        </PanelSkeleton>
        <PanelSkeleton>
          <StepSkeleton><Skeleton width="40%" height="1.25rem" /><Skeleton width="90%" height="1rem" /><Skeleton width="100%" height="7rem" /></StepSkeleton>
          <StepSkeleton><Skeleton width="70%" height="1rem" /></StepSkeleton>
          <StepSkeleton><Skeleton width="70%" height="1rem" /></StepSkeleton>
        </PanelSkeleton>
      </div>
      <div aria-hidden="true">
        <PanelSkeleton>
          <CourseBadgeGrid><Skeleton width="100%" height="4rem" /><Skeleton width="100%" height="4rem" /></CourseBadgeGrid>
        </PanelSkeleton>
      </div>
    </>
  );
}
