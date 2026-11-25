import type { CSSProperties, ReactNode } from "react";
import { StudentShell } from "@/src/components/student/student-shell";
import ui from "@/src/components/student/student-ui.module.css";
import styles from "./student-home.module.css";

function Block({ width, height, style }: { width: string; height: string; style?: CSSProperties }) {
  return <div className={ui.skeleton} style={{ inlineSize: width, blockSize: height, maxInlineSize: "100%", ...style }} />;
}

function PanelSkeleton({ children }: { children: ReactNode }) {
  return (
    <div className={ui.panel}>
      <div className={ui.panelHeader}><Block width="9rem" height="1.25rem" /><Block width="4rem" height="0.75rem" /></div>
      <div className={ui.panelBody}>{children}</div>
    </div>
  );
}

function StepSkeleton({ children }: { children: ReactNode }) {
  return (
    <div style={{ display: "grid", gridTemplateColumns: "2rem minmax(0, 1fr)", gap: "1rem" }}>
      <Block width="2rem" height="2rem" style={{ borderRadius: "999px" }} />
      <div style={{ display: "grid", gap: "0.75rem" }}>{children}</div>
    </div>
  );
}

// Same shapes as the loaded page so content does not jump when it arrives.
export function StudentHomeSkeleton() {
  return (
    <StudentShell account="loading" current="home">
      <h1 className="sr-only">Student home</h1>
      <p className="sr-only" role="status">Loading student home…</p>
      <div className={styles.pageHeader} aria-hidden="true">
        <div style={{ display: "grid", gap: "0.5rem" }}>
          <Block width="14rem" height="2rem" />
          <Block width="22rem" height="1rem" />
        </div>
        <Block width="10rem" height="2.75rem" />
      </div>
      <div className={styles.metrics} aria-hidden="true">
        {["in-progress", "completed", "badges", "diagnostic"].map((key) => (
          <div key={key} className={styles.metric}>
            <Block width="5rem" height="0.75rem" />
            <Block width="3rem" height="2rem" />
            <Block width="6rem" height="0.875rem" />
          </div>
        ))}
      </div>
      <div className={styles.panels} aria-hidden="true">
        <PanelSkeleton>
          <Block width="60%" height="1.5rem" />
          <Block width="100%" height="3.5rem" />
          <Block width="100%" height="0.375rem" />
          <div className={ui.actions}><Block width="11rem" height="2.75rem" /><Block width="9rem" height="2.75rem" /></div>
          <Block width="100%" height="2.5rem" />
          <Block width="100%" height="2.5rem" />
        </PanelSkeleton>
        <PanelSkeleton>
          <StepSkeleton><Block width="40%" height="1.25rem" /><Block width="90%" height="1rem" /><Block width="100%" height="7rem" /></StepSkeleton>
          <StepSkeleton><Block width="70%" height="1rem" /></StepSkeleton>
          <StepSkeleton><Block width="70%" height="1rem" /></StepSkeleton>
        </PanelSkeleton>
      </div>
      <div aria-hidden="true">
        <PanelSkeleton>
          <div className={styles.badges}><Block width="100%" height="4rem" /><Block width="100%" height="4rem" /></div>
        </PanelSkeleton>
      </div>
    </StudentShell>
  );
}
