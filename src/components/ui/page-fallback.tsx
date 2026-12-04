import type { ReactNode } from "react";
import { pageHeaderClass } from "./page-header";
import { Skeleton } from "./skeleton";
import panel from "./panel.module.css";

export function PageHeaderSkeleton({ actionWidth, description = true }: {
  actionWidth?: string;
  description?: boolean;
}) {
  return (
    <div className={pageHeaderClass} aria-hidden="true">
      <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-1">
        <Skeleton width="16rem" height="2.25rem" />
        {description && <Skeleton width="24rem" height="1.5rem" />}
      </div>
      {actionWidth && <Skeleton width={actionWidth} height="var(--target)" />}
    </div>
  );
}

/** Suspense fallback for a content page with a heading and panel. */
export function PageFallback({ status, children, navigationLinks, actionWidth, description }: {
  status: string;
  children?: ReactNode;
  navigationLinks?: 1 | 2;
  actionWidth?: string;
  description?: boolean;
}) {
  return (
    <>
      <p className="sr-only" role="status">{status}</p>
      {navigationLinks && (
        <div className="flex items-center gap-3" aria-hidden="true">
          <Skeleton width="7rem" height={navigationLinks === 1 ? "1.25rem" : "var(--target)"} />
          {navigationLinks === 2 && <Skeleton width="7rem" height="var(--target)" />}
        </div>
      )}
      <PageHeaderSkeleton actionWidth={actionWidth} description={description} />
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
