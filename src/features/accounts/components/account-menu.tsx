"use client";

import { ThemeToggle } from "@/src/components/ui/theme-toggle";
import { Link } from "@/src/components/ui/navigation-link";
import { useId, useRef, useState, type ReactNode } from "react";
import { PATHS } from "@/src/config/paths";
import { SignOutForm } from "../authentication/sessions/components/sign-out-form";

export function AccountMenu({ triggerContent, profileHref = PATHS.SETTINGS.PROFILE, closeOnBlur = false }: {
  triggerContent?: ReactNode;
  profileHref?: string;
  closeOnBlur?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const actionsId = useId();

  // Keep focus in the menu when sign-out disables its submit button.
  return (
    <div className="account-menu"
      onSubmitCapture={closeOnBlur ? () => trigger.current?.focus() : undefined}
      onBlur={closeOnBlur ? (event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false);
      } : undefined}
      onKeyDown={(event) => {
        if (event.key === "Escape" && open) {
          event.stopPropagation();
          setOpen(false);
          trigger.current?.focus();
        }
      }}>
      <button ref={trigger} type="button" aria-expanded={open} aria-controls={actionsId}
        className="account-menu-trigger"
        onClick={() => setOpen(!open)}>
        {triggerContent}
        <span className={triggerContent ? "sr-only" : undefined}>Account menu</span>
      </button>
      <div id={actionsId} className="account-menu-panel" inert={!open}>
        <div className="account-menu-actions">
          <Link href={profileHref} className="account-menu-link"
            onClick={() => setOpen(false)}>Profile settings</Link>
          <ThemeToggle />
          <SignOutForm />
        </div>
      </div>
    </div>
  );
}
