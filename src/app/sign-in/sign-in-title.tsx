"use client";

import { useEffect, useRef, useSyncExternalStore } from "react";
import { UNSAVED_PROFILE_NAME } from "@/src/lib/accounts/profile-draft";

const browserReady = () => true;
const serverReady = () => false;
const subscribe = () => () => {};

export function SignInTitle({ sessionMessage, passwordChanged }: { sessionMessage?: string; passwordChanged: boolean }) {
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
      <h1 ref={title} tabIndex={-1}>Sign in</h1>
      {sessionMessage && <p role="status">{sessionMessage}{hydrated && window.sessionStorage.getItem(UNSAVED_PROFILE_NAME) === "true"
        ? " Unsaved name changes were discarded." : ""}</p>}
      {passwordChanged && <p role="status">Password updated. Sign in with your new password.</p>}
    </>
  );
}
