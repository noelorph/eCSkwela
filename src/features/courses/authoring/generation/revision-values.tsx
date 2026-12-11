import styles from "./workspace.module.css";

export type DisplayValue = string | readonly string[] | null;
export type DisplayField = { label: string; value: DisplayValue };

export function RevisionValue({ value }: { value: DisplayValue }) {
  if (!value || value.length === 0) return <span className="text-muted-foreground">Empty</span>;
  return typeof value === "string" ? <span className={styles.revisionText}>{value}</span> : (
    <ol className="list-decimal pl-5">
      {value.map((text, index) => <li className={styles.revisionText} key={index}>{text || "Empty"}</li>)}
    </ol>
  );
}

export function RevisionValues({ fields }: { fields: readonly DisplayField[] }) {
  return (
    <dl className="grid gap-2">
      {fields.map(({ label, value }) => (
        <div key={label}>
          <dt className="font-semibold">{label}</dt>
          <dd><RevisionValue value={value} /></dd>
        </div>
      ))}
    </dl>
  );
}
