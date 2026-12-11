"use client";

import { Fragment, useEffect, useRef, useState, type KeyboardEvent } from "react";
import { buttonClass } from "@/src/components/ui/button";
import text from "@/src/components/ui/text.module.css";
import type { DraftLessonInput } from "../schemas/course-draft.schema";
import { watchLessonDrag, type LessonDragPreview } from "./lesson-outline-drag";
import styles from "./lesson-outline.module.css";
import layout from "./editor-layout.module.css";

export function LessonOutline({ lessons, selectedId, onSelect, onReorder, onRemove, blockers, onOpenQuestion, disabled = false }: {
  lessons: readonly DraftLessonInput[];
  selectedId: string | undefined;
  onSelect: (id: string) => void;
  onReorder: (id: string, position: number) => void;
  onRemove: (index: number) => void;
  blockers: ReadonlyArray<{ lessonId: string; assessmentId: string; questionId: string; label: string }>;
  onOpenQuestion: (assessmentId: string, questionId: string, opener: HTMLElement) => void;
  disabled?: boolean;
}) {
  const cancelDrag = useRef<() => void>(undefined);
  const suppressClick = useRef(false);
  const [drag, setDrag] = useState<LessonDragPreview | null>(null);
  const [placement, setPlacement] = useState<{ id: string; position: number } | null>(null);
  const [announcement, setAnnouncement] = useState("");
  const placingIndex = placement ? lessons.findIndex(({ id }) => id === placement.id) : -1;
  const canReorder = !disabled && lessons.length > 1;

  useEffect(() => {
    return () => cancelDrag.current?.();
  }, []);

  useEffect(() => {
    if (disabled) cancelDrag.current?.();
  }, [disabled]);

  function labelFor(index: number) {
    return lessons[index].title?.trim() || `Untitled lesson ${index + 1}`;
  }

  function finish(index: number, position: number | null) {
    const { id } = lessons[index];
    setDrag(null);
    setPlacement(null);
    if (position === null || position === index) {
      setAnnouncement("Lesson order unchanged.");
    } else {
      onReorder(id, position);
      setAnnouncement(`${labelFor(index)} moved to position ${position + 1} of ${lessons.length}.`);
    }
    (document.getElementById(`lesson-reorder-${id}`) ?? document.getElementById(`lesson-outline-${id}`))?.focus();
  }

  function start(list: HTMLOListElement, target: EventTarget, press: Parameters<typeof watchLessonDrag>[2]) {
    if (!canReorder || placement || !(target instanceof Element)) return;
    if (target.closest("[data-lesson-action]")) return;
    const row = target.closest<HTMLElement>("[data-lesson-row]");
    if (!row || row.parentElement !== list) return;
    const index = lessons.findIndex(({ id }) => id === row.dataset.lessonRow);
    if (index < 0) return;

    cancelDrag.current?.();
    let pickedUp = false;
    cancelDrag.current = watchLessonDrag(list, row, press, {
      onPreview: (preview) => {
        if (!pickedUp) {
          pickedUp = true;
          suppressClick.current = true;
        }
        setDrag(preview);
      },
      onDrop: (position) => finish(index, position),
      onCancel: () => { if (pickedUp) finish(index, null); },
    });
  }

  function placeByKeyboard(event: KeyboardEvent<HTMLButtonElement>) {
    if (!placement || placingIndex < 0) return;
    if (event.key !== "ArrowUp" && event.key !== "ArrowDown") return;
    event.preventDefault();
    const next = Math.max(0, Math.min(lessons.length - 1, placement.position + (event.key === "ArrowUp" ? -1 : 1)));
    setPlacement({ ...placement, position: next });
    setAnnouncement(`Position ${next + 1} of ${lessons.length}. Press Space to place.`);
    document.getElementById(`lesson-drop-${next}`)?.scrollIntoView({ block: "nearest" });
  }

  function dropTarget(position: number) {
    if (!placement || placingIndex < 0) return null;
    return (
      <li role="presentation" className={styles.dropSlot}>
        <button type="button" id={`lesson-drop-${position}`} className={styles.dropTarget}
          aria-label={`Place ${labelFor(placingIndex)} at position ${position + 1}`}
          data-target={position === placement.position}
          onClick={() => finish(placingIndex, position)}>
          Place here
        </button>
      </li>
    );
  }

  return (
    <>
      {lessons.length > 1 && <span className="sr-only" id="lesson-reorder-instructions">
        Drag the card or select Reorder and choose a position. Use the arrow keys to move, Space to place, or Escape to cancel.
      </span>}
      <span className="sr-only" role="status">{announcement}</span>
      {lessons.length > 0 && (
        <ol className={`${styles.outline} ${layout.rows}`}
          onPointerDown={(event) => {
            if (!event.isPrimary || event.button !== 0 || event.pointerType === "touch") return;
            suppressClick.current = false;
            start(event.currentTarget, event.target, { pointerId: event.pointerId, x: event.clientX, y: event.clientY });
          }}
          onTouchStart={(event) => {
            if (event.touches.length !== 1) return;
            suppressClick.current = false;
            const touch = event.changedTouches[0];
            if (touch) start(event.currentTarget, event.target, { touchId: touch.identifier, x: touch.clientX, y: touch.clientY });
          }}
          onClickCapture={(event) => {
            if (suppressClick.current && event.detail !== 0) {
              event.preventDefault();
              event.stopPropagation();
              suppressClick.current = false;
            }
          }}
          onContextMenu={(event) => { if (drag) event.preventDefault(); }}
          onKeyDown={(event) => {
            if (event.key === "Escape" && placingIndex >= 0) {
              event.preventDefault();
              finish(placingIndex, null);
            }
          }}>
          {lessons.map(({ id }, index) => {
            const label = labelFor(index);
            const references = blockers.filter((reference) => reference.lessonId === id);
            const moving = drag?.from === index;
            let shift = 0;
            if (drag) {
              if (moving) shift = drag.distance;
              else if (drag.position !== null && index > drag.from && index <= drag.position) shift = -drag.height;
              else if (drag.position !== null && index < drag.from && index >= drag.position) shift = drag.height;
            }
            return (
              <Fragment key={id}>
                {index !== placingIndex && dropTarget(index - Number(placingIndex >= 0 && index > placingIndex))}
                <li data-lesson-row={id} className={styles.row}>
                  <div className={`${styles.card} ${id === selectedId ? layout.selected : ""}`} data-dragging={moving || undefined} data-reorderable={canReorder || undefined}
                    style={shift ? { transform: `translateY(${shift}px)` } : undefined}>
                    <button id={`lesson-outline-${id}`} type="button"
                      aria-current={id === selectedId ? "true" : undefined}
                      className={layout.rowControl}
                      onClick={() => { setPlacement(null); onSelect(id); }}>
                      <span className={layout.position}>{index + 1}.</span>{" "}<span>{label}</span>
                    </button>
                    {(id === selectedId || placement?.id === id) && <div className="flex flex-wrap gap-2">
                      {lessons.length > 1 && (
                        <button id={`lesson-reorder-${id}`} type="button" className={buttonClass}
                          data-variant="secondary" data-lesson-action
                          aria-label={`Reorder ${label}`} aria-describedby="lesson-reorder-instructions"
                          aria-pressed={placement?.id === id} disabled={!canReorder}
                          onKeyDown={(event) => { if (placement?.id === id) placeByKeyboard(event); }}
                          onClick={() => {
                            if (placement?.id === id) finish(index, placement.position);
                            else {
                              setPlacement({ id, position: index });
                              setAnnouncement(`Picked up ${label}, position ${index + 1} of ${lessons.length}.`);
                            }
                          }}>
                          Reorder
                        </button>
                      )}
                      <button type="button" className={buttonClass} data-variant="secondary" data-lesson-action aria-label={`Remove lesson: ${label}`}
                        disabled={references.length > 0} onClick={() => { setPlacement(null); onRemove(index); }}>Remove</button>
                    </div>}
                    {references.length > 0 && (
                      <div className="grid gap-1 rounded-lg bg-warning/10 px-3 py-2 text-sm text-warning">
                        <p>Update these questions before removing this lesson.</p>
                        <ul>
                          {references.map(({ assessmentId, questionId, label }) => (
                            <li key={questionId}><button type="button" data-lesson-action className={`${text.textLink} text-start [overflow-wrap:anywhere]`}
                              onClick={(event) => onOpenQuestion(assessmentId, questionId, event.currentTarget)}>{label}</button></li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </div>
                </li>
              </Fragment>
            );
          })}
          {dropTarget(lessons.length - 1)}
          {drag?.marker != null && <li role="presentation" aria-hidden="true" className={styles.marker}
            style={{ top: drag.marker }} />}
        </ol>
      )}
    </>
  );
}
