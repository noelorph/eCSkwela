import { z } from "zod";
import { isMp4 } from "./mp4";

export const MEDIA_MAX_BYTES = 26_214_400;
const MP4 = { kind: "video", media_type: "video/mp4", extension: ".mp4" } as const;
const VTT = { kind: "caption", media_type: "text/vtt", extension: ".vtt" } as const;
type MediaFormat = typeof MP4 | typeof VTT;

export const lessonMedia = z.intersection(z.object({
  id: z.uuid(),
  byte_size: z.number().int().positive().max(MEDIA_MAX_BYTES),
}), z.discriminatedUnion("kind", [
  z.object({ kind: z.literal(MP4.kind), media_type: z.literal(MP4.media_type) }),
  z.object({ kind: z.literal(VTT.kind), media_type: z.literal(VTT.media_type) }),
]));

export function readMediaUpload(headers: Headers): { format: MediaFormat; filename: string } | null {
  const type = headers.get("content-type")?.trim().toLowerCase();
  const format = type === MP4.media_type ? MP4 : type === VTT.media_type ? VTT : null;
  if (!format) return null;
  try {
    const filename = decodeURIComponent(headers.get("x-file-name") ?? "").trim();
    if (filename.length <= format.extension.length || filename.length > 255 ||
      !filename.toLowerCase().endsWith(format.extension) || /[/\\\p{Cc}\p{Cf}\p{Cs}]/u.test(filename)) return null;
    return { format, filename };
  } catch {
    return null;
  }
}

const TIMESTAMP = /^(?:(\d{2,}):)?([0-5]\d):([0-5]\d)\.(\d{3})$/;
function timestamp(value: string): number {
  const match = TIMESTAMP.exec(value);
  if (!match) return NaN;
  const milliseconds = ((Number(match[1] ?? "0") * 60 + Number(match[2])) * 60 + Number(match[3])) * 1000 +
    Number(match[4]);
  return Number.isSafeInteger(milliseconds) ? milliseconds : NaN;
}

const percentage = /^(?:\d+(?:\.\d+)?)%$/;
function isPercentage(value: string): boolean {
  return percentage.test(value) && Number(value.slice(0, -1)) <= 100;
}

function validCueSettings(settings: Iterable<RegExpMatchArray>): boolean {
  const seen = new Set<string>();
  for (const [setting] of settings) {
    const [key, value, extra] = setting.split(":");
    if (!key || !value || extra !== undefined || seen.has(key)) return false;
    seen.add(key);
    const [amount, align, rest] = value.split(",");
    if (rest !== undefined) return false;
    switch (key) {
      case "vertical": if (!/^(rl|lr)$/.test(value)) return false; break;
      case "line":
        if ((!/^-?\d+$/.test(amount) && !isPercentage(amount)) ||
          (align !== undefined && !/^(start|center|end)$/.test(align))) return false;
        break;
      case "position":
        if (!isPercentage(amount) || (align !== undefined && !/^(line-left|center|line-right)$/.test(align))) return false;
        break;
      case "size": if (!isPercentage(value)) return false; break;
      case "align": if (!/^(start|center|end|left|right)$/.test(value)) return false; break;
      case "region": break;
      default: return false;
    }
  }
  return true;
}

const cueStartTag = /^(c|i|b|u|ruby|rt|v|lang)(?:\.[^\s.<>]+)*([ \t]+[^<>]+)?$/;
const cueEndTag = /^\/(c|i|b|u|ruby|rt|v|lang)$/;

function visibleCueText(text: string): boolean {
  const decoded = text.replace(/&(?:#(\d{1,7})|#x([\da-f]{1,6})|(nbsp|ensp|emsp|thinsp|hairsp|numsp|puncsp|Tab|NewLine|lrm|rlm|zwnj|zwj|ZeroWidthSpace));/gi,
    (entity, decimal, hex) => {
      if (!decimal && !hex) return "";
      const point = decimal ? Number(decimal) : Number.parseInt(hex, 16);
      return point <= 0x10ffff ? String.fromCodePoint(point) : entity;
    });
  return /[^\p{White_Space}\p{Cf}\p{Cc}]/u.test(decoded);
}

function readCueText(next: () => string | undefined, start: number, stop: number): boolean {
  const tags: string[] = [];
  let hasText = false;
  let previousTimestamp = start;
  for (let line = next(); line !== undefined && line !== ""; line = next()) {
    if (line.includes("-->")) return false;
    let offset = 0;
    for (const token of line.matchAll(/<([^<>]+)>|[^<]+/g)) {
      if (token.index !== offset) return false;
      offset += token[0].length;
      if (!token[1]) {
        if (visibleCueText(token[0])) hasText = true;
        continue;
      }
      const tag = cueStartTag.exec(token[1]);
      if (tag) {
        if ((tag[1] === "v" || tag[1] === "lang") !== Boolean(tag[2]?.trim())) return false;
        if (tag[1] === "rt" && tags.at(-1) !== "ruby") return false;
        tags.push(tag[1]);
        continue;
      }
      const closing = cueEndTag.exec(token[1]);
      if (closing) {
        if (closing[1] === "ruby" && tags.at(-1) === "rt") tags.pop();
        if (tags.pop() !== closing[1]) return false;
        continue;
      }
      const time = timestamp(token[1]);
      if (!(time > previousTimestamp && time < stop)) return false;
      previousTimestamp = time;
    }
    if (offset !== line.length) return false;
  }
  return hasText && (tags.length === 0 || (tags.length === 1 && tags[0] === "v"));
}

function isWebVtt(bytes: Buffer): boolean {
  let content: string;
  try {
    content = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    return false;
  }
  if (content.includes("\0")) return false;

  const lines = content.matchAll(/[^\r\n]*(?:\r\n|[\r\n]|$)/g);
  const next = () => lines.next().value?.[0].replace(/(?:\r\n|[\r\n])$/, "");
  const signature = next();
  const blank = (line: string | undefined) => line === undefined || line === "";
  if (!signature || !/^WEBVTT(?:[ \t].*)?$/.test(signature) ||
    signature.includes("-->") || next() !== "") return false;

  let lastStart = -1;
  for (let line = next(); line !== undefined; line = next()) {
    if (blank(line)) continue;
    const header = line.trimEnd();
    if (/^NOTE(?:[ \t]|$)/.test(header) && !header.includes("-->")) {
      for (line = next(); !blank(line); line = next()) if (line?.includes("-->")) return false;
      continue;
    }
    const timing = header.includes("-->") ? line : next();
    if ((header === "STYLE" || header === "REGION") && !timing?.includes("-->")) {
      if (lastStart >= 0 || blank(timing)) return false;
      for (line = next(); !blank(line); line = next()) if (line?.includes("-->")) return false;
      continue;
    }
    if (!timing || blank(timing)) return false;

    const tokens = timing.matchAll(/[^ \t]+/g);
    const start = timestamp(tokens.next().value?.[0] ?? "");
    const arrow = tokens.next().value?.[0];
    const stop = timestamp(tokens.next().value?.[0] ?? "");
    if (arrow !== "-->" || !(start >= lastStart && stop > start) ||
      !validCueSettings(tokens)) return false;
    if (!readCueText(next, start, stop)) return false;
    lastStart = start;
  }
  return lastStart >= 0;
}

export function isLessonMedia(format: MediaFormat, bytes: Buffer): boolean {
  return format.kind === "video" ? isMp4(bytes) : isWebVtt(bytes);
}
