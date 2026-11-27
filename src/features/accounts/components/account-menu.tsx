"use client";

import Link from "next/link";
import { useId, useRef, useState } from "react";
import { PATHS } from "@/src/config/paths";
import { SignOutForm } from "../authentication/sessions/components/sign-out-form";

export function AccountMenu() {
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const actionsId = useId();

  return (
    <div className="account-menu" onKeyDown={(event) => {
      if (event.key === "Escape" && open) {
        event.stopPropagation();
        setOpen(false);
        trigger.current?.focus();
      }
    }}>
      <button ref={trigger} type="button" aria-expanded={open} aria-controls={actionsId}
        className="account-menu-trigger"
        onClick={() => setOpen(!open)}>
        Account menu
      </button>
      <div id={actionsId} hidden={!open}
        className="account-menu-actions">
        <Link href={PATHS.SETTINGS.PROFILE} className="account-menu-link"
          onClick={() => setOpen(false)}>Profile settings</Link>
        <SignOutForm />
      </div>
    </div>
  );
}
