"use client";

import { useEffect, useRef } from "react";

export function LessonHeading({ title }: { title: string | null }) {
  const heading = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    if (!window.location.hash.startsWith("#assessment-")) heading.current?.focus();
  }, []);

  return <h2 id="lesson-heading" ref={heading} tabIndex={-1} className="text-xl font-semibold">{title}</h2>;
}
