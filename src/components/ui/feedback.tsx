"use client";

import { useEffect, useRef, type ReactNode } from "react";

export function Feedback({ id, children, kind, focus = false, fields }: {
  id?: string;
  children: ReactNode;
  kind: "error" | "status";
  focus?: boolean;
  fields?: ReadonlyArray<{ id: string; label: string }>;
}) {
  const element = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    if (focus && children) element.current?.focus();
  }, [children, focus]);

  if (!children) return null;
  return <>
    <p id={id} ref={element} role={kind === "error" ? "alert" : "status"}
      tabIndex={focus ? -1 : undefined}>{children}</p>
    {fields && fields.length > 0 && <ul aria-label="Fields to review">
      {fields.map(({ id: fieldId, label }) => <li key={fieldId}><a href={`#${fieldId}`}>{label}</a></li>)}
    </ul>}
  </>;
}
