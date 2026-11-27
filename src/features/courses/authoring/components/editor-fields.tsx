import type { ReactNode } from "react";
import { formClasses } from "@/src/components/ui/field";

export function EditorSelect({ id, label, value, options, onChange, hint }: {
  id: string;
  label: string;
  value: string;
  options: Readonly<Record<string, string>>;
  onChange: (value: string) => void;
  hint?: string;
}) {
  return (
    <div className={formClasses.field}>
      <label htmlFor={id}>{label}</label>
      <select id={id} value={value} onChange={(event) => onChange(event.target.value)}
        aria-describedby={hint ? `${id}-hint` : undefined}
        className="min-h-11 w-full min-w-0 rounded-lg border border-input bg-card px-3 py-2 text-foreground">
        <option value="">Select…</option>
        {Object.entries(options).map(([option, text]) => <option key={option} value={option}>{text}</option>)}
      </select>
      {hint && <p id={`${id}-hint`}>{hint}</p>}
    </div>
  );
}

export function EditorChoices({ label, choices, selected, onChange, empty }: {
  label: string;
  choices: ReadonlyArray<{ id: string; name: string }>;
  selected: readonly string[];
  onChange: (selected: string[]) => void;
  empty: ReactNode;
}) {
  return (
    <fieldset className="min-w-0">
      <legend className="font-semibold">{label}</legend>
      {choices.length === 0 ? <p className="mt-2 text-sm text-muted-foreground">{empty}</p> : (
        <div className="grid gap-x-4 sm:grid-cols-2">
          {choices.map(({ id, name }) => (
            <label key={id} className="flex min-h-11 min-w-0 items-center gap-2 text-sm [overflow-wrap:anywhere]">
              <input type="checkbox" className="size-4 shrink-0 accent-primary" checked={selected.includes(id)}
                onChange={(event) => onChange(event.target.checked ? [...selected, id] : selected.filter((value) => value !== id))} />
              {name}
            </label>
          ))}
        </div>
      )}
    </fieldset>
  );
}

export function moveItem<T>(items: readonly T[], index: number, offset: -1 | 1): T[] {
  const ordered = [...items];
  [ordered[index], ordered[index + offset]] = [ordered[index + offset], ordered[index]];
  return ordered;
}
