import type { ReactNode } from "react";
import { Skeleton } from "@/src/components/ui/skeleton";
import styles from "./profile.module.css";

function Facts({ values }: { values: readonly ReactNode[] }) {
  const labels = ["Email address", "Role", "Approval status", "Account status"];
  return (
    <dl>
      {labels.map((label, index) => (
        <div key={label}>
          <dt>{label}</dt>
          <dd className={index === 0 ? styles.emailValue : undefined}>{values[index]}</dd>
        </div>
      ))}
    </dl>
  );
}

export function AccountFacts({ email, role }: { email: string; role: string }) {
  return (
    <section aria-label="Account details">
      <Facts values={[email, role, "Approved", "Active"]} />
    </section>
  );
}

export function AccountFactsSkeleton() {
  return <Facts values={["11rem", "5rem", "6rem", "4rem"].map((width) => (
    <Skeleton key={width} width={width} height="1.25rem" />
  ))} />;
}
