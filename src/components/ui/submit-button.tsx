"use client";

import type { ComponentProps } from "react";
import { useFormStatus } from "react-dom";
import { Button } from "./button";

/** Use the submitted name and value to identify the active control in a multi-action form. */
export function SubmitButton({ name, value, ...props }: Omit<ComponentProps<typeof Button>, "pending" | "type">) {
  const { pending, data } = useFormStatus();
  return <Button {...props} type="submit" name={name} value={value}
    pending={pending && (!name || data?.get(name) === String(value ?? ""))} />;
}
