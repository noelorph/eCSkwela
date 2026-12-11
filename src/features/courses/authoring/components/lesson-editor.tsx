"use client";

import { useEffect, useEffectEvent, useRef, useState } from "react";
import type { EditorState } from "@milkdown/kit/prose/state";
import type { EditorView } from "@milkdown/kit/prose/view";
import { setBlockType, toggleMark } from "@milkdown/kit/prose/commands";
import { liftListItem, wrapInList } from "@milkdown/kit/prose/schema-list";
import { LessonMarkdown } from "@/src/features/courses/shared/components/lesson-markdown";
import { Field } from "@/src/components/ui/field";
import { Button } from "@/src/components/ui/button";
import { createLessonContentEditor, lessonLinkUrl } from "./lesson-content-editor";
import styles from "./lesson-editor.module.css";
import "@milkdown/kit/prose/view/style/prosemirror.css";

type ListType = "bullet_list" | "ordered_list";
type FormatMark = "strong" | "emphasis" | "inlineCode";

const marks = {
  strong: { label: "Bold", text: "B", className: "font-bold" },
  emphasis: { label: "Italic", text: "I", className: "italic" },
  inlineCode: { label: "Inline code", text: "Inline code", className: "font-mono" },
};

function currentList(state: EditorState) {
  const { $from } = state.selection;
  for (let depth = $from.depth; depth > 0; depth -= 1) {
    const type = $from.node(depth).type.name;
    if (type === "bullet_list" || type === "ordered_list") {
      return { type, position: $from.before(depth) };
    }
  }
}

function hasMark(state: EditorState, type: FormatMark) {
  const mark = state.schema.marks[type];
  const { $from, from, to, empty } = state.selection;
  return empty ? Boolean(mark.isInSet(state.storedMarks ?? $from.marks()))
    : state.doc.rangeHasMark(from, to, mark);
}

export function LessonEditor({ title, source, onTitleChange, onSourceChange, onBodyReady, disabled = false }: {
  title: string;
  source: string;
  onTitleChange: (value: string) => void;
  onSourceChange: (value: string) => void;
  onBodyReady?: (body: HTMLElement) => void;
  disabled?: boolean;
}) {
  const root = useRef<HTMLDivElement>(null);
  const initialSource = useRef(source);
  const [view, setView] = useState<EditorView | null>(null);
  const [editorState, setEditorState] = useState<EditorState | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [linkUrl, setLinkUrl] = useState<string | null>(null);
  const [linkError, setLinkError] = useState(false);
  const isDisabled = useEffectEvent(() => disabled);
  const changeSource = useEffectEvent(onSourceChange);
  const bodyReady = useEffectEvent((body: HTMLElement) => onBodyReady?.(body));

  useEffect(() => {
    if (!root.current) return;
    const mount = document.createElement("div");
    root.current.appendChild(mount);
    let cancelled = false;
    const creation = createLessonContentEditor(
      mount,
      initialSource.current,
      () => cancelled || isDisabled(),
      (state) => { if (!cancelled) setEditorState(state); },
      (markdown) => { if (!cancelled) changeSource(markdown); },
    );
    void creation.then(({ view }) => {
      if (cancelled) return;
      setView(view);
      setEditorState(view.state);
      bodyReady(view.dom);
    }, () => {
      mount.remove();
      if (!cancelled) setLoadError(true);
    });
    return () => {
      cancelled = true;
      mount.remove();
      void creation.then(({ editor }) => editor.destroy(), () => {});
    };
  }, []);

  useEffect(() => {
    view?.setProps({ attributes: {
      ...view.props.attributes,
      "aria-disabled": String(disabled),
    } });
  }, [disabled, view]);

  const controlsDisabled = disabled || !view;
  const block = editorState?.selection.$from.parent;
  const list = editorState && currentList(editorState);

  function changeBlock(type: "paragraph" | "heading" | "code_block", level?: number) {
    if (!view || disabled) return;
    const { state, dispatch } = view;
    setBlockType(state.schema.nodes[type], level ? { level } : undefined)(state, dispatch);
    view.focus();
  }

  function toggleFormat(type: FormatMark) {
    if (!view || disabled) return;
    const { state, dispatch } = view;
    toggleMark(state.schema.marks[type])(state, dispatch);
    view.focus();
  }

  function toggleList(type: ListType) {
    if (!view || disabled) return;
    const { state, dispatch } = view;
    const existing = currentList(state);
    if (existing?.type === type) {
      liftListItem(state.schema.nodes.list_item)(state, dispatch);
    } else if (existing) {
      dispatch(state.tr.setNodeMarkup(existing.position, state.schema.nodes[type]));
    } else {
      wrapInList(state.schema.nodes[type])(state, dispatch);
    }
    view.focus();
  }

  function closeLink() {
    setLinkUrl(null);
    setLinkError(false);
    view?.focus();
  }

  function applyLink() {
    if (!view || disabled || linkUrl === null) return;
    const href = lessonLinkUrl(linkUrl.trim());
    if (!href) {
      setLinkError(true);
      return;
    }
    const { state } = view;
    const { empty, from, to } = state.selection;
    const link = state.schema.marks.link.create({ href });
    const transaction = state.tr;
    if (empty) {
      transaction.replaceSelectionWith(state.schema.text(href, [link]), false);
    } else {
      transaction.addMark(from, to, link);
    }
    view.dispatch(transaction);
    closeLink();
  }

  function markButton(type: FormatMark) {
    const mark = marks[type];
    return (
      <button type="button" aria-label={mark.label} aria-pressed={Boolean(editorState && hasMark(editorState, type))}
        className={mark.className} disabled={controlsDisabled} onMouseDown={(event) => event.preventDefault()}
        onClick={() => toggleFormat(type)}>{mark.text}</button>
    );
  }

  return (
    <>
      <Field id="lesson-title" label="Lesson title" value={title} disabled={disabled}
        onChange={(event) => onTitleChange(event.target.value)} />
      <p className="text-sm font-semibold">Lesson content</p>
      <div className={styles.editor}>
        <div role="toolbar" aria-label="Lesson formatting" aria-controls={view ? "lesson-body" : undefined} className={styles.toolbar}>
          <select aria-label="Heading" disabled={controlsDisabled}
            value={block?.type.name === "heading" ? String(block.attrs.level) : "0"}
            onChange={(event) => {
              const level = Number(event.target.value);
              changeBlock(level ? "heading" : "paragraph", level);
            }}>
            <option value="0">Paragraph</option>
            {[1, 2, 3, 4, 5, 6].map((level) => <option key={level} value={level}>Heading {level}</option>)}
          </select>
          {markButton("strong")}
          {markButton("emphasis")}
          <button type="button" aria-label="Bulleted list" aria-pressed={list?.type === "bullet_list"}
            disabled={controlsDisabled} onMouseDown={(event) => event.preventDefault()}
            onClick={() => toggleList("bullet_list")}>Bulleted list</button>
          <button type="button" aria-label="Numbered list" aria-pressed={list?.type === "ordered_list"}
            disabled={controlsDisabled} onMouseDown={(event) => event.preventDefault()}
            onClick={() => toggleList("ordered_list")}>Numbered list</button>
          <button type="button" aria-label="Link" aria-expanded={linkUrl !== null}
            disabled={controlsDisabled} onMouseDown={(event) => event.preventDefault()}
            onClick={() => setLinkUrl("")}>Link</button>
          {markButton("inlineCode")}
          <button type="button" aria-label="Code block" aria-pressed={block?.type.name === "code_block"}
            disabled={controlsDisabled} onMouseDown={(event) => event.preventDefault()}
            onClick={() => changeBlock(block?.type.name === "code_block" ? "paragraph" : "code_block")}>Code block</button>
        </div>
        {linkUrl !== null && (
          <div className={styles.linkEditor}>
            <Field id="lesson-link-url" label="Link URL" type="url" autoFocus value={linkUrl}
              disabled={disabled} error={linkError ? "Enter a URL that starts with https:// or http://." : undefined}
              onChange={(event) => {
                setLinkUrl(event.target.value);
                setLinkError(false);
              }}
              onKeyDown={(event) => {
                if (event.key === "Enter") {
                  event.preventDefault();
                  applyLink();
                } else if (event.key === "Escape") {
                  event.preventDefault();
                  closeLink();
                }
              }} />
            <Button disabled={disabled} onClick={applyLink}>Apply link</Button>
            <Button onClick={closeLink}>Cancel</Button>
          </div>
        )}
        {!view && (
          <div role="textbox" aria-label="Lesson content" aria-multiline="true"
            aria-readonly="true" aria-busy={!loadError} className={styles.initial}>
            {source && <LessonMarkdown source={source} />}
          </div>
        )}
        <div ref={root} className={styles.surface} />
        {loadError && <p role="alert" className={styles.loadError}>The lesson editor could not load. Reload the page to edit the content.</p>}
      </div>
    </>
  );
}
