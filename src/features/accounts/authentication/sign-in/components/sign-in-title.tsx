"use client";

import { useEffect, useRef, useSyncExternalStore } from "react";
import { useActionToast } from "@/src/components/ui/toast";
import { UNSAVED_PROFILE_NAME } from "@/src/features/accounts/profile/components/profile-draft";
import frame from "../../components/public-frame.module.css";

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
  }, []);

  const sessionNotice = hydrated && sessionMessage
    ? sessionMessage + (window.sessionStorage.getItem(UNSAVED_PROFILE_NAME) === "true" ? " Unsaved name changes were discarded." : "")
    : undefined;
  useActionToast(sessionMessage, sessionNotice, "warning");
  useActionToast(passwordChanged, passwordChanged ? "Password updated. Sign in with your new password." : undefined, "success");

  useEffect(() => {
    if (!passwordChanged) return;
    const url = new URL(window.location.href);
    url.searchParams.delete("password");
    window.history.replaceState(null, "", url);
  }, [passwordChanged]);

  return (
    <div className={frame.heading}>
      <h1 ref={title} tabIndex={-1}>Sign in</h1>
      <p>{description}</p>
    </div>
  );
}
