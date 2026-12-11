import type { ReactNode } from "react";
import { formClasses } from "@/src/components/ui/field";
import layout from "./editor-layout.module.css";

export function EditorSelect({ id, label, value, options, onChange, hint, error }: {
  id: string;
  label: string;
  value: string;
  options: Readonly<Record<string, string>>;
  onChange: (value: string) => void;
  hint?: string;
  error?: string;
}) {
  return (
    <div className={formClasses.field}>
      <label htmlFor={id}>{label}</label>
      <select id={id} value={value} onChange={(event) => onChange(event.target.value)}
        aria-describedby={[hint && `${id}-hint`, error && `${id}-error`].filter(Boolean).join(" ") || undefined}
        aria-invalid={error ? true : undefined} className={formClasses.input}>
        <option value="">Select…</option>
        {Object.entries(options).map(([option, text]) => <option key={option} value={option}>{text}</option>)}
      </select>
      {hint && <p id={`${id}-hint`}>{hint}</p>}
      {error && <p id={`${id}-error`} className={formClasses.fieldError}>{error}</p>}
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
    <fieldset className={layout.choices}>
      <legend>{label}</legend>
      {choices.length === 0 ? <p className={layout.summary}>{empty}</p> : (
        <div className={layout.choiceGrid}>
          {choices.map(({ id, name }) => (
            <label key={id} className={layout.choice}>
              <input type="checkbox" checked={selected.includes(id)}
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
