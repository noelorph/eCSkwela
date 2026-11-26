import type { ReactNode } from "react";
import { pageHeaderClass } from "./page-header";
import { Skeleton } from "./skeleton";
import panel from "./panel.module.css";

/** Suspense fallback for a content page: one status line and skeletons in the header and panel shapes. */
export function PageFallback({ status, children }: { status: string; children?: ReactNode }) {
  return (
    <>
      <p className="sr-only" role="status">{status}</p>
      <div className={pageHeaderClass} aria-hidden="true">
        <div style={{ display: "grid", gap: "0.5rem", gridTemplateColumns: "minmax(0, 1fr)", minInlineSize: 0 }}>
          <Skeleton width="16rem" height="2rem" />
          <Skeleton width="24rem" height="1rem" />
        </div>
      </div>
      <div className={panel.panel} aria-hidden="true">
        <div className={panel.panelBody}>
          {children ?? (
            <>
              <Skeleton width="40%" height="1.25rem" />
              <Skeleton width="100%" height="1rem" />
              <Skeleton width="85%" height="1rem" />
              <Skeleton width="10rem" height="2.75rem" />
            </>
          )}
        </div>
      </div>
    </>
  );
}
