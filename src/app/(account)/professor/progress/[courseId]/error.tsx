"use client";

import Link from "next/link";
import { useTransition } from "react";
import { PageTitle } from "@/src/components/ui/page-title";

export default function CourseProgressError({ retry }: { retry: () => void }) {
  const [pending, startTransition] = useTransition();

  return (
    <>
      <PageTitle>Course progress unavailable</PageTitle>
      <div className="grid max-w-[45rem] gap-4 rounded-2xl border border-slate-300 bg-white p-5">
        <p role="alert">Course progress could not be loaded. Try again in a moment.</p>
        {pending && <p role="status">Loading course progress…</p>}
        <div className="flex flex-wrap gap-2">
          <button type="button" disabled={pending} onClick={() => startTransition(retry)}
            data-phase-one-action="primary">Try again</button>
          <Link href="/professor" data-phase-one-action="secondary">Your courses</Link>
        </div>
      </div>
    </>
  );
}
