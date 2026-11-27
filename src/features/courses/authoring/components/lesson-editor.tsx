"use client";

import { useRef, useState } from "react";
import { LessonMarkdown } from "@/src/features/courses/shared/components/lesson-markdown";
import { Field } from "@/src/components/ui/field";
import type { DraftLessonInput } from "../schemas/course-draft.schema";
import { buttonClass } from "@/src/components/ui/button";
import text from "@/src/components/ui/text.module.css";
import { formClasses } from "@/src/components/ui/field";

const tabs = ["Write", "Preview"] as const;
type Tab = typeof tabs[number];

export function LessonEditor({ title, source, onTitleChange, onSourceChange }: {
  title: string;
  source: string;
  onTitleChange: (value: string) => void;
  onSourceChange: (value: string) => void;
}) {
  const [selected, setSelected] = useState<Tab>("Write");
  const buttons = useRef<Partial<Record<Tab, HTMLButtonElement>>>({});

  return (
    <>
      <h2 className="text-xl font-semibold">Lesson editor</h2>
      <Field id="lesson-title" label="Lesson title" value={title} onChange={(event) => onTitleChange(event.target.value)} />
      <div role="tablist" aria-label="Lesson Markdown editor" className="flex border-b border-border-strong lg:hidden">
        {tabs.map((tab) => (
          <button key={tab} type="button" role="tab" id={`markdown-tab-${tab}`} aria-controls={`markdown-panel-${tab}`}
            ref={(button) => { if (button) buttons.current[tab] = button; }}
            aria-selected={tab === selected} tabIndex={tab === selected ? 0 : -1}
            className="min-h-11 border-b-2 border-transparent px-3 text-sm font-semibold aria-selected:border-primary aria-selected:text-primary"
            onClick={() => setSelected(tab)}
            onKeyDown={(event) => {
              const destinations: Partial<Record<string, Tab>> = {
                Home: "Write",
                End: "Preview",
                ArrowLeft: tab === "Write" ? "Preview" : "Write",
                ArrowRight: tab === "Write" ? "Preview" : "Write",
              };
              const target = destinations[event.key];
              if (!target) return;
              event.preventDefault();
              setSelected(target);
              buttons.current[target]?.focus();
            }}
          >{tab}</button>
        ))}
      </div>
      <div className="grid min-w-0 gap-4 lg:grid-cols-2">
        <div role="tabpanel" id="markdown-panel-Write" aria-labelledby="markdown-tab-Write"
          className={selected === "Write" ? "min-w-0" : "hidden min-w-0 lg:block"}>
          <div className={formClasses.field}>
            <label htmlFor="lesson-markdown">Lesson Markdown</label>
            <textarea id="lesson-markdown" rows={10} value={source} onChange={(event) => onSourceChange(event.target.value)} />
          </div>
        </div>
        <div role="tabpanel" id="markdown-panel-Preview" aria-labelledby="markdown-tab-Preview" tabIndex={0}
          className={selected === "Preview" ? "min-w-0" : "hidden min-w-0 lg:block"}>
          <p className="mb-2 text-sm font-semibold">Lesson preview</p>
          <div className="min-w-0 overflow-hidden rounded-xl border border-border-strong bg-background p-4">
            {source ? <LessonMarkdown source={source} /> : <p className="text-muted-foreground">Enter Markdown to preview the lesson.</p>}
          </div>
        </div>
      </div>
    </>
  );
}

export function LessonOutline({ lessons, selectedId, onSelect, onAdd, onMove, onRemove, blockers, onOpenQuestion }: {
  lessons: readonly DraftLessonInput[];
  selectedId: string | undefined;
  onSelect: (id: string) => void;
  onAdd: () => void;
  onMove: (index: number, offset: -1 | 1) => void;
  onRemove: (index: number) => void;
  blockers: ReadonlyArray<{ lessonId: string; assessmentId: string; questionId: string; label: string }>;
  onOpenQuestion: (assessmentId: string, questionId: string) => void;
}) {
  return (
    <section aria-labelledby="lesson-outline-heading" className="grid min-w-0 gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="lesson-outline-heading" className="text-xl font-semibold">Lesson outline</h2>
        <button type="button" className={buttonClass} data-variant="secondary" onClick={onAdd}>Add lesson</button>
      </div>
      {lessons.length > 0 && (
        <ol className="divide-y divide-border rounded-xl border border-border-strong">
          {lessons.map(({ id, title }, index) => {
            const label = title?.trim() || `Untitled lesson ${index + 1}`;
            const references = blockers.filter((reference) => reference.lessonId === id);
            return (
              <li key={id} className="grid min-w-0 gap-2 p-3 sm:grid-cols-[minmax(0,1fr)_auto]">
                <button id={`lesson-outline-${id}`} type="button" aria-current={id === selectedId ? "true" : undefined}
                  className={`${text.textLink} justify-self-start text-start [overflow-wrap:anywhere]`}
                  onClick={() => onSelect(id)}>{index + 1}. {label}</button>
                <div className="flex flex-wrap items-center gap-2">
                  <button type="button" className={buttonClass} data-variant="secondary" aria-label={`Move up: ${label}`}
                    disabled={index === 0} onClick={() => onMove(index, -1)}>Move up</button>
                  <button type="button" className={buttonClass} data-variant="secondary" aria-label={`Move down: ${label}`}
                    disabled={index === lessons.length - 1} onClick={() => onMove(index, 1)}>Move down</button>
                  <button type="button" className={buttonClass} data-variant="secondary" aria-label={`Remove lesson: ${label}`}
                    disabled={references.length > 0} onClick={() => onRemove(index)}>Remove</button>
                </div>
                {references.length > 0 && (
                  <div className="grid gap-1 rounded-lg bg-warning/10 px-3 py-2 text-sm text-warning sm:col-span-2">
                    <p>Update these questions before removing this lesson.</p>
                    <ul>
                      {references.map(({ assessmentId, questionId, label }) => (
                        <li key={questionId}><button type="button" className={`${text.textLink} text-start [overflow-wrap:anywhere]`}
                          onClick={() => onOpenQuestion(assessmentId, questionId)}>{label}</button></li>
                      ))}
                    </ul>
                  </div>
                )}
              </li>
            );
          })}
        </ol>
      )}
    </section>
  );
}
