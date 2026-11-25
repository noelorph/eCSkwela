import type { ComponentPropsWithoutRef } from "react";
import { Icon, type IconName } from "./icon";
import styles from "./notice.module.css";

const ICONS = { success: "check", warning: "info", danger: "info", neutral: "info" } satisfies Record<string, IconName>;

/** A `<p>` notice. Pass `role="status"` or `role="alert"` when the message is announced. */
export function Notice({ tone = "neutral", children, ...paragraph }: ComponentPropsWithoutRef<"p"> & {
  tone?: "success" | "warning" | "danger" | "neutral";
}) {
  return (
    <p {...paragraph} className={styles.notice} data-tone={tone}>
      <Icon name={ICONS[tone]} size={16} /><span>{children}</span>
    </p>
  );
}
