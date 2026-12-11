"use client";

import { useEffect } from "react";
import { useLinkStatus } from "next/link";
import { PENDING_DELAY_MS } from "./pending-delay";

function animateFavicon(): (() => void) | undefined {
  const icon = document.querySelector<HTMLLinkElement>('link[rel="icon"]');
  const original = icon?.getAttribute("href");
  const canvas = document.createElement("canvas");
  const context = canvas.getContext("2d");
  if (!icon || !original || !context) return;

  canvas.width = canvas.height = 32;
  context.strokeStyle = "#8b5cf6";
  context.lineWidth = 4;
  context.lineCap = "round";
  let step = 0;
  let frame = "";
  const draw = () => {
    const angle = step * Math.PI / 4;
    context.clearRect(0, 0, 32, 32);
    context.beginPath();
    context.arc(16, 16, 11, angle, angle + Math.PI * 1.5);
    context.stroke();
    step = (step + 1) % 8;
    frame = canvas.toDataURL();
    icon.href = frame;
  };

  draw();
  const timer = window.matchMedia("(prefers-reduced-motion: reduce)").matches
    ? undefined : window.setInterval(draw, 90);
  return () => {
    window.clearInterval(timer);
    if (icon.getAttribute("href") === frame) icon.setAttribute("href", original);
  };
}

export function NavigationFeedback() {
  const { pending } = useLinkStatus();
  useEffect(() => {
    if (!pending) return;
    let restore: (() => void) | undefined;
    const timer = window.setTimeout(() => { restore = animateFavicon(); }, PENDING_DELAY_MS);
    return () => {
      window.clearTimeout(timer);
      restore?.();
    };
  }, [pending]);
  return null;
}
