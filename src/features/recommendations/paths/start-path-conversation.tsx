"use client";

import { useId, useRef, useState, useTransition } from "react";
import { Button } from "@/src/components/ui/button";
import { useToast } from "@/src/components/ui/toast";
import panel from "@/src/components/ui/panel.module.css";
import { PATHS } from "@/src/config/paths";
import { startPathConversation } from "./path-actions";
import styles from "./path-workspace.module.css";

export function StartPathConversation() {
  const toast = useToast();
  const id = useId();
  const createKey = useRef<string | null>(null);
  const request = useRef<{ text: string; key: string } | null>(null);
  const [message, setMessage] = useState("");
  const [pending, startTransition] = useTransition();

  function send() {
    const text = message.trim();
    if (!text || pending) return;
    const createRequestKey = createKey.current ??= crypto.randomUUID();
    if (request.current?.text !== text) request.current = { text, key: crypto.randomUUID() };
    const requestKey = request.current.key;
    startTransition(async () => {
      try {
        const result = await startPathConversation({ createRequestKey, requestKey, text });
        if (result.status === "started") {
          createKey.current = null;
          request.current = null;
          setMessage("");
          window.location.replace(PATHS.STUDENT.RECOMMENDATION(result.pathId));
          return;
        }
        toast(result.message ?? "Your message could not be confirmed. Try again.", "error");
      } catch {
        toast("Your message could not be confirmed. Try again.", "error");
      }
    });
  }

  return (
    <section className={panel.panel} aria-labelledby={`${id}-conversation`}>
      <div className={panel.panelHeader}><h2 id={`${id}-conversation`}>Conversation</h2></div>
      <div className={panel.panelBody}>
        <form className={styles.form} action={send}>
          <label htmlFor={`${id}-message`}>Message</label>
          <textarea id={`${id}-message`} rows={3} maxLength={2_000} value={message} onChange={(event) => setMessage(event.target.value)} required />
          <div><Button type="submit" variant="primary" pending={pending} pendingMessage="Sending message" disabled={pending || !message.trim()}>Send</Button></div>
        </form>
      </div>
    </section>
  );
}
