import {
  defaultValueCtx, Editor, editorViewCtx, editorViewOptionsCtx, rootCtx, serializerCtx,
} from "@milkdown/kit/core";
import { history } from "@milkdown/kit/plugin/history";
import {
  commonmark, headingSchema, htmlSchema, imageSchema, linkSchema, syncHeadingIdPlugin,
} from "@milkdown/kit/preset/commonmark";
import { gfm } from "@milkdown/kit/preset/gfm";
import type { Node as ProseNode } from "@milkdown/kit/prose/model";
import type { EditorState } from "@milkdown/kit/prose/state";
import type { EditorView } from "@milkdown/kit/prose/view";

// Keep legacy Markdown data while matching the lesson reader's URL and image policy.
export function lessonLinkUrl(value: string): string | undefined {
  if (!/^https?:\/\//i.test(value)) return;
  try {
    if (new URL(value).hostname) return value;
  } catch {
    return;
  }
}

function restoreWordLists(content: DocumentFragment) {
  const lists: { level: number; tag: "ol" | "ul"; element: HTMLElement }[] = [];
  let nextItem: Element | null = null;
  let previousList: string | undefined;
  for (const paragraph of content.querySelectorAll("p[style*='mso-list' i]")) {
    const list = paragraph.getAttribute("style")?.match(/mso-list:\s*(\w+)\s+level(\d+)\s+(\w+)/i);
    const marker = paragraph.querySelector("[style*='mso-list:Ignore' i]");
    if (!list || !marker) continue;

    const group = `${list[1]}/${list[3]}`;
    const level = Number(list[2]);
    if (paragraph !== nextItem || group !== previousList) lists.length = 0;
    nextItem = paragraph.nextElementSibling;
    previousList = group;

    const markerText = marker.textContent.trim();
    const tag = /^(?:\d+|[a-z]+)[.)]$/i.test(markerText) ? "ol" : "ul";
    while (lists.length > 0) {
      const current = lists.at(-1);
      if (current && (current.level < level || (current.level === level && current.tag === tag))) break;
      lists.pop();
    }
    let listElement = lists.at(-1)?.element;
    if (lists.at(-1)?.level !== level) {
      const parentItem = listElement?.lastElementChild;
      listElement = document.createElement(tag);
      const order = markerText.match(/^(\d+)[.)]$/)?.[1];
      if (order && Number(order) > 1) listElement.setAttribute("start", order);
      if (parentItem) parentItem.append(listElement);
      else paragraph.before(listElement);
      lists.push({ level, tag, element: listElement });
    }
    marker.remove();
    const item = document.createElement("li");
    item.append(paragraph);
    listElement?.append(item);
  }
}

function lessonClipboardHtml(html: string) {
  // Parse in an inert template before ProseMirror reads the supported formatting.
  const template = document.createElement("template");
  template.innerHTML = html;
  template.content.querySelectorAll("img").forEach((image) => {
    image.replaceWith(image.getAttribute("alt") ?? "");
  });
  template.content.querySelectorAll("a[href]").forEach((link) => {
    if (!lessonLinkUrl(link.getAttribute("href") ?? "")) link.removeAttribute("href");
  });
  template.content.querySelectorAll("script, style, iframe, object, embed, svg, math, audio, video, link").forEach((element) => {
    element.remove();
  });
  restoreWordLists(template.content);
  return template.innerHTML;
}

export async function createLessonContentEditor(
  root: HTMLElement,
  source: string,
  isDisabled: () => boolean,
  onStateChange: (state: EditorState) => void,
  onSourceChange: (source: string) => void,
): Promise<{ editor: Editor; view: EditorView }> {
  let initialDoc: ProseNode | null = null;
  let currentSource = source;
  const editor = await Editor.make()
    .config((ctx) => {
      ctx.set(rootCtx, root);
      ctx.set(defaultValueCtx, source);
      // Lesson text must not claim IDs used by workspace controls and focus targets.
      ctx.update(headingSchema.ctx.key, (original) => (ctx) => ({
        ...original(ctx),
        toDOM: (node) => [`h${node.attrs.level}`, 0],
      }));
      ctx.update(linkSchema.ctx.key, (original) => (ctx) => ({
        ...original(ctx),
        toDOM: (mark) => {
          const href = lessonLinkUrl(mark.attrs.href);
          return href ? ["a", { href, rel: "noreferrer", title: mark.attrs.title }, 0] : ["span", 0];
        },
      }));
      ctx.update(imageSchema.ctx.key, (original) => (ctx) => ({
        ...original(ctx),
        toDOM: (node) => ["span", node.attrs.alt],
      }));
      ctx.update(htmlSchema.ctx.key, (original) => (ctx) => ({
        ...original(ctx),
        parseDOM: [],
        toDOM: () => ["span", { hidden: "" }],
      }));
      ctx.set(editorViewOptionsCtx, {
        attributes: {
          id: "lesson-body",
          "aria-label": "Lesson content",
          "aria-multiline": "true",
        },
        editable: () => Boolean(initialDoc) && !isDisabled(),
        handleDOMEvents: {
          click: (_view, event) => {
            if (!(event.target instanceof Element) || !event.target.closest("a")) return false;
            event.preventDefault();
            return true;
          },
        },
        transformPastedHTML: lessonClipboardHtml,
        dispatchTransaction(this: EditorView, transaction) {
          const previous = this.state;
          this.updateState(previous.apply(transaction));
          if (!initialDoc) return;
          const next = this.state;
          if (!next.doc.eq(previous.doc)) {
            const empty = next.doc.childCount === 1 && next.doc.firstChild?.type.name === "paragraph"
              && next.doc.firstChild.content.size === 0;
            const markdown = next.doc.eq(initialDoc) ? source : empty ? "" : ctx.get(serializerCtx)(next.doc);
            if (markdown !== currentSource) {
              currentSource = markdown;
              onSourceChange(markdown);
            }
          }
          onStateChange(next);
        },
      });
    })
    .use(commonmark.filter((plugin) => plugin !== syncHeadingIdPlugin))
    .use(gfm)
    .use(history)
    .create();

  const view = editor.action((ctx) => ctx.get(editorViewCtx));
  initialDoc = view.state.doc;
  view.setProps({});
  return { editor, view };
}
