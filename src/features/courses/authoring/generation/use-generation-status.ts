"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { readDraftGenerationStatus } from "./actions";
import type { GenerationStatus } from "./contract";

const POLL_MS = 2_000;

export function useGenerationStatus(
  draftId: string, initial: GenerationStatus | null | undefined, enabled: boolean, hasContent: boolean,
) {
  const router = useRouter();
  const [job, updateJob] = useState(initial);
  const submission = useRef(0);
  const [statusUnavailable, setStatusUnavailable] = useState(enabled && initial === undefined);
  const setJob = useCallback((accepted: GenerationStatus) => {
    submission.current += 1;
    setStatusUnavailable(false);
    updateJob(accepted);
  }, []);
  const refreshed = useRef(hasContent && initial?.state === "succeeded" ? initial.id : undefined);
  const inFlight = useRef(false);
  const retryStatus = useCallback(async () => {
    if (inFlight.current) return;
    inFlight.current = true;
    const latestSubmission = submission.current;
    try {
      const result = await readDraftGenerationStatus(draftId);
      if (latestSubmission !== submission.current) return;
      setStatusUnavailable(result.status === "error");
      if (result.status === "success") updateJob((current) => (
        current && result.job && current.id === result.job.id && current.state === result.job.state &&
        current.failure_code === result.job.failure_code ? current : result.job
      ));
    } catch {
      if (latestSubmission === submission.current) setStatusUnavailable(true);
    } finally {
      inFlight.current = false;
    }
  }, [draftId]);

  useEffect(() => {
    if (!enabled || !job) return;
    if (job.state === "succeeded" && refreshed.current !== job.id) {
      refreshed.current = job.id;
      // A router refresh merges server data while preserving the working copy and its base revision.
      router.refresh();
    }
    if (job.state !== "queued" && job.state !== "running") return;
    function poll() {
      if (!document.hidden) void retryStatus();
    }
    const interval = window.setInterval(poll, POLL_MS);
    document.addEventListener("visibilitychange", poll);
    return () => {
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", poll);
    };
  }, [enabled, job, retryStatus, router]);

  return { job, setJob, statusUnavailable, retryStatus };
}
