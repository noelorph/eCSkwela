"use client";

import { LEARNING_WORKSPACE_ERROR_TITLE, LearningWorkspaceErrorBody } from "@/src/components/learning/learning-workspace-error";
import { PageTitle } from "@/src/components/ui/page-title";

export default function StudentError({ retry }: { retry: () => void }) {
  return (
    <>
      <PageTitle>{LEARNING_WORKSPACE_ERROR_TITLE}</PageTitle>
      <div className="grid max-w-[45rem] gap-4 rounded-2xl border border-slate-300 bg-white p-5 sm:p-8">
        <LearningWorkspaceErrorBody retry={retry} />
      </div>
    </>
  );
}
