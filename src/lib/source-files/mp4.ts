import { readAvcLengthSize } from "./avc-configuration";

type Box = { type: string; start: number; end: number };

function* readBoxes(bytes: Buffer, start: number, end: number): Generator<Box> {
  for (let offset = start; offset < end;) {
    if (end - offset < 8) throw new Error("Incomplete MP4 box");
    let size = bytes.readUInt32BE(offset);
    const type = bytes.toString("latin1", offset + 4, offset + 8);
    let header = 8;
    if (size === 1) {
      header = 16;
      if (end - offset < header) throw new Error("Incomplete MP4 extended box");
      size = Number(bytes.readBigUInt64BE(offset + 8));
    } else if (size === 0) {
      size = end - offset;
    }
    if (type === "uuid") header += 16;
    if (size < header || size > end - offset) throw new Error("Invalid MP4 box size");
    yield { type, start: offset + header, end: offset + size };
    offset += size;
  }
}

function child(bytes: Buffer, parent: Box, type: string): Box | undefined {
  let result: Box | undefined;
  for (const box of readBoxes(bytes, parent.start, parent.end)) {
    if (box.type !== type) continue;
    if (result) throw new Error("Duplicate MP4 box.");
    result = box;
  }
  return result;
}

function countRows(bytes: Buffer, box: Box, width: number): number {
  if (box.end - box.start < 8 || bytes.readUInt32BE(box.start) !== 0) return 0;
  const count = bytes.readUInt32BE(box.start + 4);
  return 8 + count * width === box.end - box.start ? count : 0;
}

function avcSample(bytes: Buffer, start: number, size: number, lengthSize: number): "invalid" | "video" | "keyframe" {
  const end = start + size;
  let sample: "invalid" | "video" | "keyframe" = "invalid";
  for (let offset = start; offset < end;) {
    if (end - offset < lengthSize) return "invalid";
    const length = bytes.readUIntBE(offset, lengthSize);
    offset += lengthSize;
    if (length < 2 || length > end - offset || (bytes[offset] & 0x80)) return "invalid";
    const kind = bytes[offset] & 31;
    if (kind === 5) sample = "keyframe";
    if (kind >= 1 && kind <= 4 && sample === "invalid") sample = "video";
    offset += length;
  }
  return sample;
}

function isVideoTrack(bytes: Buffer, media: Box): boolean {
  const handler = child(bytes, media, "hdlr");
  return !!handler && handler.end - handler.start >= 24 &&
    bytes.toString("latin1", handler.start + 8, handler.start + 12) === "vide";
}

function readVideoTrack(bytes: Buffer, media: Box): boolean {
  const header = child(bytes, media, "mdhd");
  const info = child(bytes, media, "minf");
  if (!header || !info) return false;
  const version = bytes[header.start];
  const timescale = header.start + (version === 0 ? 12 : 20);
  if (version > 1 || header.end - timescale < (version === 0 ? 12 : 16) || !bytes.readUInt32BE(timescale)) return false;

  const table = child(bytes, info, "stbl");
  if (!table) return false;
  const description = child(bytes, table, "stsd");
  const timing = child(bytes, table, "stts");
  const sync = child(bytes, table, "stss");
  const mapping = child(bytes, table, "stsc");
  const sizes = child(bytes, table, "stsz");
  const offsets32 = child(bytes, table, "stco");
  const offsets64 = child(bytes, table, "co64");
  const offsets = offsets32 ?? offsets64;
  if (!description || !timing || !mapping || !sizes || !offsets || (offsets32 && offsets64)) return false;

  if (description.end - description.start < 8 || bytes.readUInt32BE(description.start) !== 0 ||
    bytes.readUInt32BE(description.start + 4) !== 1) return false;
  const entries = readBoxes(bytes, description.start + 8, description.end);
  const entry = entries.next().value;
  if (!entry || !entries.next().done || entry.type !== "avc1" || entry.end - entry.start < 78 ||
    !bytes.readUInt16BE(entry.start + 24) || !bytes.readUInt16BE(entry.start + 26)) return false;
  const config = child(bytes, { ...entry, start: entry.start + 78 }, "avcC");
  if (!config) return false;
  const lengthSize = readAvcLengthSize(bytes.subarray(config.start, config.end));

  if (sizes.end - sizes.start < 12 || bytes.readUInt32BE(sizes.start) !== 0) return false;
  const fixedSize = bytes.readUInt32BE(sizes.start + 4);
  const samples = bytes.readUInt32BE(sizes.start + 8);
  if (!samples || samples > bytes.length / (lengthSize + 2) ||
    sizes.end - sizes.start !== 12 + (fixedSize ? 0 : samples * 4)) return false;

  const timingRows = countRows(bytes, timing, 8);
  let timedSamples = 0;
  for (let index = 0; index < timingRows; index++) {
    const row = timing.start + 8 + index * 8;
    const count = bytes.readUInt32BE(row);
    if (count === 0 || bytes.readUInt32BE(row + 4) === 0) return false;
    timedSamples += count;
    if (timedSamples > samples) return false;
  }
  if (timedSamples !== samples) return false;

  const offsetWidth = offsets32 ? 4 : 8;
  const chunks = countRows(bytes, offsets, offsetWidth);
  const runs = countRows(bytes, mapping, 12);
  if (!chunks || chunks > samples || !runs || runs > chunks) return false;
  const syncCount = sync ? countRows(bytes, sync, 4) : 0;
  if (sync && (!syncCount || syncCount > samples)) return false;
  let syncIndex = 0;

  const mdats = readBoxes(bytes, 0, bytes.length).filter(({ type }) => type === "mdat");
  let data = mdats.next().value;
  let sampleIndex = 0;
  let previousEnd = 0;
  let firstChunk = 1;
  let foundKeyframe = false;
  for (let run = 0; run < runs; run++) {
    const row = mapping.start + 8 + run * 12;
    const endChunk = run + 1 < runs ? bytes.readUInt32BE(row + 12) : chunks + 1;
    const samplesPerChunk = bytes.readUInt32BE(row + 4);
    if (bytes.readUInt32BE(row) !== firstChunk || endChunk <= firstChunk || endChunk > chunks + 1 ||
      !samplesPerChunk || bytes.readUInt32BE(row + 8) !== 1 ||
      samplesPerChunk * (endChunk - firstChunk) > samples - sampleIndex) return false;

    for (let chunk = firstChunk; chunk < endChunk; chunk++) {
      const pointer = offsets.start + 8 + (chunk - 1) * offsetWidth;
      let start = offsets32 ? bytes.readUInt32BE(pointer) : Number(bytes.readBigUInt64BE(pointer));
      if (start < previousEnd || start >= bytes.length) return false;
      while (data && start >= data.end) data = mdats.next().value;
      if (!data || start < data.start) return false;

      for (let count = 0; count < samplesPerChunk; count++, sampleIndex++) {
        const size = fixedSize || bytes.readUInt32BE(sizes.start + 12 + sampleIndex * 4);
        if (size === 0 || size > data.end - start) return false;
        const sample = avcSample(bytes, start, size, lengthSize);
        if (sample === "invalid") return false;
        if (sync && syncIndex < syncCount) {
          const nextSync = bytes.readUInt32BE(sync.start + 8 + syncIndex * 4);
          if (nextSync <= sampleIndex) return false;
          if (nextSync === sampleIndex + 1) {
            if (sample !== "keyframe") return false;
            syncIndex++;
          }
        } else if (!sync && sample !== "keyframe") {
          return false;
        }
        if (sample === "keyframe") foundKeyframe = true;
        start += size;
      }
      previousEnd = start;
    }
    firstChunk = endChunk;
  }
  return sampleIndex === samples && foundKeyframe && syncIndex === syncCount;
}

export function isMp4(bytes: Buffer): boolean {
  // shortcut: support one non-fragmented H.264 (avc1) video track with sample tables, expand alongside reference-player evidence.
  try {
    const boxes = readBoxes(bytes, 0, bytes.length);
    const fileType = boxes.next().value;
    if (!fileType || fileType.type !== "ftyp" || fileType.end - fileType.start < 8 ||
      (fileType.end - fileType.start) % 4 !== 0) return false;
    let supportedBrand = false;
    for (let index = fileType.start; index < fileType.end; index += 4) {
      if (index === fileType.start + 4) continue;
      if (/^(?:isom|iso[2-9]|mp4[12]|avc1|M4V )$/.test(bytes.toString("latin1", index, index + 4))) {
        supportedBrand = true;
        break;
      }
    }
    if (!supportedBrand) return false;

    let movie: Box | undefined;
    for (const box of boxes) {
      if (box.type === "ftyp" || box.type === "moof") return false;
      if (box.type === "moov") {
        if (movie) return false;
        movie = box;
      }
    }
    if (!movie) return false;

    let video: Box | undefined;
    for (const track of readBoxes(bytes, movie.start, movie.end)) {
      if (track.type !== "trak") continue;
      const media = child(bytes, track, "mdia");
      if (media && isVideoTrack(bytes, media)) {
        if (video) return false;
        video = media;
      }
    }
    return video !== undefined && readVideoTrack(bytes, video);
  } catch {
    return false;
  }
}
