"use client";

import { useEffect, useRef, useSyncExternalStore } from "react";
import { publicFrameClasses as frame } from "@/src/components/app-shell/public-frame";
import { Notice } from "@/src/components/ui/notice";
import { UNSAVED_PROFILE_NAME } from "@/src/lib/accounts/profile-draft";

const browserReady = () => true;
const serverReady = () => false;
const subscribe = () => () => {};

export function SignInTitle({ description, sessionMessage, passwordChanged }: {
  description: string;
  sessionMessage?: string;
  passwordChanged: boolean;
}) {
  const title = useRef<HTMLHeadingElement>(null);

  const hydrated = useSyncExternalStore(subscribe, browserReady, serverReady);
  useEffect(() => {
    title.current?.focus();
  }, [sessionMessage]);

  useEffect(() => {
    if (!passwordChanged) return;
    const url = new URL(window.location.href);
    url.searchParams.delete("password");
    window.history.replaceState(null, "", url);
  }, [passwordChanged]);

  return (
    <>
      <div className={frame.heading}>
        <h1 ref={title} tabIndex={-1}>Sign in</h1>
        <p>{description}</p>
      </div>
      {sessionMessage && <Notice tone="warning" role="status">{sessionMessage}{hydrated && window.sessionStorage.getItem(UNSAVED_PROFILE_NAME) === "true"
        ? " Unsaved name changes were discarded." : ""}</Notice>}
      {passwordChanged && <Notice tone="success" role="status">Password updated. Sign in with your new password.</Notice>}
    </>
  );
}
