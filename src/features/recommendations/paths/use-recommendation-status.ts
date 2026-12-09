"use client";

import { useEffect, useEffectEvent } from "react";
import { usePathname } from "next/navigation";
import { z } from "zod";
import { API_PATHS } from "@/src/config/api-paths";
import { PATHS } from "@/src/config/paths";

const jobStatus = z.object({
  status: z.enum(["pending", "succeeded", "failed", "access_denied", "not_found", "unavailable"]),
  message: z.string().optional(),
  dispatchMode: z.enum(["live", "simulated"]).optional(),
});

type JobStatus = z.infer<typeof jobStatus>;
export type FinishedJob = JobStatus & { jobId: string };

export function useRecommendationStatus(
  pathId: string,
  jobId: string | null,
  onFinished: (job: FinishedJob) => void,
  onOutage: (failed: boolean) => void,
) {
  const pathname = usePathname();
  const finish = useEffectEvent(onFinished);
  const outage = useEffectEvent(onOutage);

  useEffect(() => {
    if (!jobId || pathname?.toLowerCase() !== PATHS.STUDENT.PATH(pathId)) return;

    const currentJobId = jobId;
    const url = API_PATHS.RECOMMENDATIONS.JOB(pathId, currentJobId);
    let stopped = false;
    let timer: number | undefined;
    let active: AbortController | undefined;

    function canPoll() {
      return !stopped && navigator.onLine && document.visibilityState === "visible";
    }

    async function poll() {
      if (active || !canPoll()) return;
      const request = new AbortController();
      active = request;
      try {
        const response = await fetch(url, {
          cache: "no-store",
          signal: AbortSignal.any([request.signal, AbortSignal.timeout(8_000)]),
        });
        const result = jobStatus.parse(await response.json());
        if (request.signal.aborted || !canPoll()) return;
        outage(result.status === "unavailable");
        if (result.status !== "pending" && result.status !== "unavailable") {
          stopped = true;
          finish({ ...result, jobId: currentJobId });
        }
      } catch {
        if (!request.signal.aborted && canPoll()) outage(true);
      } finally {
        if (active === request) {
          active = undefined;
          if (canPoll()) timer = window.setTimeout(poll, 2_000);
        }
      }
    }

    function resumeIfVisible() {
      window.clearTimeout(timer);
      if (canPoll()) void poll();
      else {
        active?.abort();
        active = undefined;
      }
    }

    resumeIfVisible();
    document.addEventListener("visibilitychange", resumeIfVisible);
    window.addEventListener("online", resumeIfVisible);
    window.addEventListener("offline", resumeIfVisible);
    return () => {
      stopped = true;
      resumeIfVisible();
      document.removeEventListener("visibilitychange", resumeIfVisible);
      window.removeEventListener("online", resumeIfVisible);
      window.removeEventListener("offline", resumeIfVisible);
    };
  }, [pathId, jobId, pathname]);
}
