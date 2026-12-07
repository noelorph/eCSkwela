const TOUCH_HOLD_MS = 300;
const PRESS_TOLERANCE = 8;
const SCROLL_EDGE = 72;
const SCROLL_SPEED = 1_000;
const SCROLL_BOTTOM_MARGIN = 12;

type Press = { x: number; y: number } & ({ pointerId: number } | { touchId: number });

export type LessonDragPreview = {
  from: number;
  position: number | null;
  marker: number | null;
  distance: number;
  height: number;
};

export function watchLessonDrag(list: HTMLOListElement, row: HTMLElement, press: Press, {
  onPreview, onDrop, onCancel,
}: {
  onPreview: (preview: LessonDragPreview) => void;
  onDrop: (position: number | null) => void;
  onCancel: () => void;
}): () => void {
  const rows = Array.from(list.querySelectorAll<HTMLElement>(":scope > [data-lesson-row]"));
  const from = rows.indexOf(row);
  const pressOffset = press.y - row.getBoundingClientRect().top;
  const controller = new AbortController();
  const { signal } = controller;
  let last = { x: press.x, y: press.y };
  let active = false;
  let scrollFrame: number | undefined;
  let previousFrameTime = 0;

  function stop() {
    window.clearTimeout(holdTimer);
    if (scrollFrame !== undefined) window.cancelAnimationFrame(scrollFrame);
    controller.abort();
  }

  function scrollAtEdge(time: number) {
    scrollFrame = undefined;
    if (!active || signal.aborted || !list.contains(row)) return;
    const outline = list.getBoundingClientRect();
    if (last.x < outline.left || last.x > outline.right) return;

    const bottomEdge = window.innerHeight - SCROLL_EDGE;
    const goingDown = last.y > bottomEdge;
    const depth = goingDown ? last.y - bottomEdge : SCROLL_EDGE - last.y;
    const remaining = goingDown
      ? outline.bottom - window.innerHeight + SCROLL_BOTTOM_MARGIN
      : SCROLL_EDGE - outline.top;
    if (depth <= 0 || remaining <= 0) return;

    const elapsed = Math.min(time - previousFrameTime, 50);
    const speed = SCROLL_SPEED * Math.min(depth / SCROLL_EDGE, 1);
    const distance = Math.min(remaining, Math.max(1, speed * elapsed / 1_000));
    const previousY = window.scrollY;
    window.scrollBy({ top: goingDown ? distance : -distance, behavior: "instant" });
    if (window.scrollY === previousY) return;

    previousFrameTime = time;
    scrollFrame = window.requestAnimationFrame(scrollAtEdge);
  }

  function queueEdgeScroll() {
    if (!active || signal.aborted || scrollFrame !== undefined) return;
    previousFrameTime = performance.now();
    scrollFrame = window.requestAnimationFrame(scrollAtEdge);
  }

  function cancel() {
    if (signal.aborted) return;
    stop();
    onCancel();
  }

  function preview(): number | null {
    if (!active || signal.aborted) return null;
    if (!list.contains(row)) {
      cancel();
      return null;
    }

    const outline = list.getBoundingClientRect();
    const bounds = rows.map((item) => item.getBoundingClientRect());
    const origin = bounds[from];
    const inside = last.x >= outline.left && last.x <= outline.right &&
      last.y >= outline.top && last.y <= outline.bottom;
    // Read the stationary rows, so moving their cards cannot move the drop targets.
    const position = inside
      ? bounds.filter(({ top, height }, index) => index !== from && last.y >= top + height / 2).length
      : null;
    const landingTop = position === null ? null : position > from ? bounds[position].bottom - origin.height : bounds[position].top;
    onPreview({
      from, position,
      marker: landingTop === null ? null : landingTop - outline.top,
      distance: last.y - origin.top - pressOffset,
      height: origin.height,
    });
    return position;
  }

  function move(x: number, y: number) {
    last = { x, y };
    if (!active && Math.hypot(x - press.x, y - press.y) > PRESS_TOLERANCE) {
      if ("touchId" in press) return cancel();
      active = true;
    }
    preview();
    queueEdgeScroll();
  }

  function release(x: number, y: number) {
    if (!active) return cancel();
    last = { x, y };
    const position = preview();
    if (signal.aborted) return;
    stop();
    onDrop(position);
  }

  if ("pointerId" in press) {
    window.addEventListener("pointermove", (event) => {
      if (event.pointerId === press.pointerId) move(event.clientX, event.clientY);
    }, { signal });
    window.addEventListener("pointerup", (event) => {
      if (event.pointerId === press.pointerId) release(event.clientX, event.clientY);
    }, { signal });
    window.addEventListener("pointercancel", (event) => {
      if (event.pointerId === press.pointerId) cancel();
    }, { signal });
  } else {
    const findTouch = (event: TouchEvent) => Array.from(event.changedTouches).find(({ identifier }) => identifier === press.touchId);

    window.addEventListener("touchstart", (event) => {
      if (event.touches.length > 1) cancel();
    }, { signal });
    // Before pickup the browser retains its normal scrolling gesture.
    window.addEventListener("touchmove", (event) => {
      const touch = findTouch(event);
      if (!touch) return;
      if (active && event.cancelable) event.preventDefault();
      move(touch.clientX, touch.clientY);
    }, { signal, passive: false });
    window.addEventListener("touchend", (event) => {
      const touch = findTouch(event);
      if (!touch) return;
      if (active && event.cancelable) event.preventDefault();
      release(touch.clientX, touch.clientY);
    }, { signal, passive: false });
    window.addEventListener("touchcancel", cancel, { signal });
  }
  window.addEventListener("scroll", preview, { signal, capture: true });
  window.addEventListener("blur", cancel, { signal });
  window.addEventListener("keydown", (event) => {
    if (event.key === "Escape") {
      if (active) event.preventDefault();
      cancel();
    }
  }, { signal });
  const holdTimer = "touchId" in press ? window.setTimeout(() => {
    active = true;
    preview();
    queueEdgeScroll();
  }, TOUCH_HOLD_MS) : undefined;

  return cancel;
}
