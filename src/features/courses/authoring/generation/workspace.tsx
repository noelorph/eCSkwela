import type { ReactNode } from "react";
import { Button } from "@/src/components/ui/button";
import styles from "./workspace.module.css";

type Pane = "chat" | "editor";

export function GenerationWorkspace({ enabled, hidden, pane, onPaneChange, chat, children }: {
  enabled: boolean;
  hidden: boolean;
  pane: Pane;
  onPaneChange: (pane: Pane) => void;
  chat: ReactNode;
  children: ReactNode;
}) {
  if (!enabled) return <div hidden={hidden}>{children}</div>;
  return (
    <div className={styles.generationContainer} data-generation-enabled="true" hidden={hidden}>
      <div className={styles.generationSwitch} role="group" aria-label="Workspace view">
        <Button type="button" variant="secondary" aria-pressed={pane === "chat"} aria-controls="course-generation-chat"
          onClick={() => onPaneChange("chat")}>Draft chat</Button>
        <Button type="button" variant="secondary" aria-pressed={pane === "editor"} aria-controls="course-draft-editor"
          onClick={() => onPaneChange("editor")}>Course draft</Button>
      </div>
      <div className={styles.generationWorkspace} data-pane={pane}>
        {chat}
        <div id="course-draft-editor" className="min-w-0">{children}</div>
      </div>
    </div>
  );
}
