import type { ReactNode } from "react";
import { Skeleton } from "@/src/components/ui/skeleton";
import styles from "./profile.module.css";

function Facts({ name, nameAction, values }: { name: ReactNode; nameAction: ReactNode; values: readonly ReactNode[] }) {
  const labels = ["Email address", "Role", "Approval status", "Account status"];
  return (
    <dl className={styles.facts}>
      <div>
        <dt>Full name</dt>
        <dd className={styles.nameValue}><div>{name}</div>{nameAction}</dd>
      </div>
      {labels.map((label, index) => (
        <div key={label}>
          <dt>{label}</dt>
          <dd className={label === "Email address" ? styles.emailValue : undefined}>{values[index]}</dd>
        </div>
      ))}
    </dl>
  );
}

export function AccountFacts({ fullName, email, role, nameAction }: {
  fullName: string;
  email: string;
  role: string;
  nameAction: ReactNode;
}) {
  return (
    <section aria-label="Account details">
      <Facts name={fullName} nameAction={nameAction} values={[email, role, "Approved", "Active"]} />
    </section>
  );
}

export function AccountFactsSkeleton() {
  return (
    <Facts name={<Skeleton width="9rem" height="1lh" />}
      nameAction={<Skeleton width="var(--profile-action-width, 7rem)" height="var(--target)" />}
      values={["11rem", "5rem", "6rem", "4rem"].map((width) => (
        <Skeleton key={width} width={width} height="1lh" />
      ))} />
  );
}
