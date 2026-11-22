"use client";

import { useTransition } from "react";
import Link from "next/link";
import { PageTitle } from "@/src/components/ui/page-title";

export default function StudentError({ retry }: { retry: () => void }) {
  const [pending, startTransition] = useTransition();

  return (
    <>
      <PageTitle>Learning workspace unavailable</PageTitle>
      <div className="grid max-w-[45rem] gap-4 rounded-2xl border border-slate-300 bg-white p-5 sm:p-8">
        <p role="alert">Your learning records could not be loaded. Try again in a moment.</p>
        {pending && <p role="status">Loading your learning records…</p>}
        <div className="flex flex-wrap gap-2">
          <button type="button" disabled={pending} onClick={() => startTransition(retry)}
            data-phase-one-action="primary">Try again</button>
          <Link href="/student" data-phase-one-action="secondary">Back to dashboard</Link>
        </div>
      </div>
    </>
  );
}
