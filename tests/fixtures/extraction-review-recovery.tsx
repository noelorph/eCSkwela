import { createContext, startTransition, useContext, useState, type ComponentProps } from "react";
import { createRoot } from "react-dom/client";
import { CourseEditor } from "@/src/features/courses/authoring/components/course-editor";
import type { CourseImport } from "@/src/infrastructure/processing/import-contract";

type EditorProps = ComponentProps<typeof CourseEditor>;
type Draft = EditorProps["draft"];
const root = document.getElementById("root");

const RefreshDraft = createContext(() => {});

export function useRouter() {
  return { refresh: useContext(RefreshDraft) };
}

export default function Link(props: ComponentProps<"a">) {
  return <a {...props} />;
}

export function useLinkStatus() {
  return { pending: false };
}

const confirmForGeneration: EditorProps["confirmForGeneration"] = async (input) => {
  const response = await fetch("/fixture/confirm", { method: "POST", body: JSON.stringify(input) });
  return response.json();
};

function EditorFixture({ initialDraft, extraction }: { initialDraft: Draft; extraction: CourseImport }) {
  const [draft, setDraft] = useState(initialDraft);
  function refresh() {
    startTransition(async () => {
      const response = await fetch("/fixture/draft");
      if (response.ok) setDraft(await response.json());
    });
  }
  return <RefreshDraft.Provider value={refresh}>
    <CourseEditor draft={draft} initialImport={extraction} confirmForGeneration={confirmForGeneration} />
  </RefreshDraft.Provider>;
}

if (root) {
  const { draft, extraction } = JSON.parse(root.dataset.fixture ?? "");
  createRoot(root).render(<EditorFixture initialDraft={draft} extraction={extraction} />);
}
