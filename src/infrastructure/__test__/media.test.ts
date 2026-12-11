import { readFile } from "node:fs/promises";
import { expect, test } from "vitest";
import { readAvcLengthSize } from "../files/avc-configuration";
import { readBoundedBody } from "../files/bounded-body";
import { isLessonMedia, MEDIA_MAX_BYTES, readMediaUpload } from "../files/media";
import { readByteRange } from "../files/media-range";

function uploadFormat(type: string, name: string) {
  const upload = readMediaUpload(new Headers({ "content-type": type, "x-file-name": name }));
  if (!upload) throw new Error("Expected a recognized upload format.");
  return upload.format;
}

test("FR-COURSE-02 verifies an entire caption file and rejects malformed cues", async () => {
  const format = uploadFormat("text/vtt", "caption.vtt");
  const bytes = await readFile(new URL("../../../tests/fixtures/phase-03/media/signal-1.vtt", import.meta.url));
  expect(isLessonMedia(format, bytes)).toBe(true);
  const revised = await readFile(new URL("../../../tests/fixtures/phase-03/media/signal-2.vtt", import.meta.url));
  expect(isLessonMedia(format, revised)).toBe(true);
  expect(isLessonMedia(format, Buffer.from(
    "\uFEFFWEBVTT\r\n\r\nNOTE labelled sample\r\n\r\nfirst\r\n00:01.000 --> 00:02.000 align:start\r\nTone\r\n",
  ))).toBe(true);
  for (const cue of [
    "00:02.000 --> 00:01.000\nReversed",
    "00:61.000 --> 00:02.000\nInvalid time",
    "00:01.000 -> 00:02.000\nMalformed arrow",
    "00:01.000 --> 00:02.000 line:900%\nInvalid setting",
    "00:01.000 --> 00:02.000\n",
    "00:01.000 --> 00:02.000\n<b></b>",
    "00:01.000 --> 00:02.000\n<v Narrator>&nbsp;&#8203;</v>",
    "00:01.000 --> 00:02.000\n<b>Wrong closing tag</i>",
    "00:01.000 --> 00:02.000\nOne\n \t\n00:02.000 --> 00:03.000\nTwo",
    "00:01.000 --> 00:02.000\nGood\n\nbroken second cue",
  ]) {
    expect(isLessonMedia(format, Buffer.from(`WEBVTT\n\n${cue}`)), cue).toBe(false);
  }
  expect(isLessonMedia(format, Buffer.concat([bytes, Buffer.of(0xff)]))).toBe(false);
  expect(isLessonMedia(format, Buffer.from("WEBVTT\n \n00:01.000 --> 00:02.000\nMissing blank line"))).toBe(false);
  expect(isLessonMedia(format, Buffer.from("WEBVTT\n\n00:01.000 --> 00:02.000\n<v Speaker><i>Tone</i></v>"))).toBe(true);
});

test("FR-COURSE-02 rejects falsely labeled media and a truncated MP4 box", () => {
  expect(readMediaUpload(new Headers({ "content-type": "video/mp4", "x-file-name": "caption.vtt" }))).toBeNull();
  expect(readMediaUpload(new Headers({ "content-type": "text/vtt", "x-file-name": "../caption.vtt" }))).toBeNull();
  const format = uploadFormat("video/mp4", "video.mp4");
  expect(isLessonMedia(format, Buffer.from("plain text"))).toBe(false);
  expect(isLessonMedia(format, Buffer.from([0, 0, 0, 24, 102, 116, 121, 112, 105, 115, 111, 109, 0, 0, 2, 0])))
    .toBe(false);
});

test("FR-COURSE-02 refuses declared video without usable MP4 samples", () => {
  function box(type: string, payload: Buffer) {
    const header = Buffer.alloc(8);
    header.writeUInt32BE(header.length + payload.length);
    header.write(type, 4);
    return Buffer.concat([header, payload]);
  }

  const ftyp = box("ftyp", Buffer.from("isom\x00\x00\x00\x00isom", "latin1"));
  const handler = Buffer.alloc(24);
  handler.write("vide", 8);
  const visualEntry = Buffer.alloc(78);
  visualEntry.writeUInt16BE(320, 24);
  visualEntry.writeUInt16BE(180, 26);
  const descriptions = Buffer.alloc(8);
  descriptions.writeUInt32BE(1, 4);
  const stsd = box("stsd", Buffer.concat([descriptions, box("avc1", visualEntry)]));
  const minf = box("minf", box("stbl", stsd));
  const track = box("trak", box("mdia", Buffer.concat([box("hdlr", handler), minf])));
  const moov = box("moov", track);
  const sample = Buffer.concat([ftyp, moov, box("mdat", Buffer.of(1))]);
  const format = uploadFormat("video/mp4", "lesson.mp4");

  expect(isLessonMedia(format, sample)).toBe(false);
  expect(isLessonMedia(format, sample.subarray(0, -1))).toBe(false);
  expect(isLessonMedia(format, Buffer.concat([sample, Buffer.of(0)]))).toBe(false);
  expect(isLessonMedia(format, Buffer.concat([ftyp, box("moov", Buffer.alloc(0)), box("mdat", Buffer.of(1))])))
    .toBe(false);
});

test.each(["signal-1.mp4", "signal-2.mp4"])(
  "FR-COURSE-02 validates timed AVC samples in playable %s", async (name) => {
    const realVideo = await readFile(new URL(`../../../tests/fixtures/phase-03/media/${name}`, import.meta.url));
    const format = uploadFormat("video/mp4", name);
    expect(isLessonMedia(format, realVideo)).toBe(true);

    function corrupt(marker: string, offset: number, value: number) {
      const bytes = Buffer.from(realVideo);
      const index = bytes.indexOf(marker);
      expect(index).toBeGreaterThan(0);
      bytes.writeUInt32BE(value, index + offset);
      expect(isLessonMedia(format, bytes)).toBe(false);
    }

    corrupt("avcC", 4, 0); // Missing AVC configuration.
    corrupt("stts", 12, 1); // Sample counts no longer match.
    corrupt("stss", 12, 2); // The declared seek point is not an IDR sample.
    corrupt("stsc", 16, 0); // Empty chunk mapping.
    corrupt("stco", 12, 8); // First chunk points into ftyp.
    corrupt("stsz", 16, realVideo.length); // First sample extends past mdat.
    const offset = realVideo.readUInt32BE(realVideo.indexOf("stco") + 12);
    const invalidNal = Buffer.from(realVideo);
    invalidNal.writeUInt32BE(realVideo.length, offset);
    expect(isLessonMedia(format, invalidNal)).toBe(false);
    expect(isLessonMedia(format, realVideo.subarray(0, -1))).toBe(false);
  },
);

test("FR-COURSE-02 refuses damaged AVC parameter sets with intact MP4 box and NAL lengths", async () => {
  const video = await readFile(new URL("../../../tests/fixtures/phase-03/media/signal-1.mp4", import.meta.url));
  const format = uploadFormat("video/mp4", "lesson.mp4");
  const configuration = video.indexOf("avcC");
  expect(configuration).toBeGreaterThan(0);
  const firstSpsLength = configuration + 10;
  const firstSps = firstSpsLength + 2;
  expect(video[firstSpsLength - 1] & 31).toBe(1);
  const firstPpsLength = firstSps + video.readUInt16BE(firstSpsLength) + 1;
  expect(video[firstPpsLength - 1]).toBe(1);

  expect(isLessonMedia(format, video)).toBe(true);
  for (const lengthOffset of [firstSpsLength, firstPpsLength]) {
    const bytes = Buffer.from(video);
    const nalStart = lengthOffset + 2;
    bytes.fill(0, nalStart + 1, nalStart + video.readUInt16BE(lengthOffset));
    expect(isLessonMedia(format, bytes)).toBe(false);
  }

  const missingSequence = Buffer.from(video);
  // PPS syntax from the fixture with seq_parameter_set_id changed from 0 to 1.
  expect(video.readUInt16BE(firstPpsLength)).toBe(5);
  missingSequence.set([0xa2, 0xe0, 0xf2, 0xc8], firstPpsLength + 3);
  expect(isLessonMedia(format, missingSequence)).toBe(false);
});

test("FR-COURSE-02 validates High-profile AVC configuration with or without its optional extension", () => {
  // The avcC payload of a 320x178 High-profile libx264 encode with 8-bit 4:2:0 chroma.
  const configuration = Buffer.from(
    "0164000cffe1001a6764000cacd941419f88c044000003000400000300783c50a65801000668ebe3cb22c0fdf8f800",
    "hex",
  );
  expect(readAvcLengthSize(configuration)).toBe(4);
  expect(readAvcLengthSize(configuration.subarray(0, -4))).toBe(4);
  expect(() => readAvcLengthSize(configuration.subarray(0, -1))).toThrow("Invalid AVC configuration");
  const inconsistentChroma = Buffer.from(configuration);
  inconsistentChroma[inconsistentChroma.length - 4] = 0xfe;
  expect(() => readAvcLengthSize(inconsistentChroma)).toThrow("Invalid AVC configuration");
});

test("FR-COURSE-02 counts actual stream bytes at the video cap", async () => {
  const chunk = new Uint8Array(64 * 1024);
  function upload(size: number) {
    const body = new ReadableStream({
      pull(controller) {
        if (size === 0) return controller.close();
        const next = Math.min(size, chunk.length);
        size -= next;
        controller.enqueue(chunk.subarray(0, next));
      },
    });
    const init = { method: "POST", body, duplex: "half" };
    return new Request("http://localhost", init);
  }
  const atLimit = await readBoundedBody(upload(MEDIA_MAX_BYTES), MEDIA_MAX_BYTES);
  expect(atLimit.status).toBe("valid");
  if (atLimit.status === "valid") expect(atLimit.bytes.byteLength).toBe(MEDIA_MAX_BYTES);
  await expect(readBoundedBody(upload(MEDIA_MAX_BYTES + 1), MEDIA_MAX_BYTES)).resolves.toEqual({ status: "too-large" });
});

test("FR-COURSE-02 normalizes only valid single byte ranges", () => {
  expect(readByteRange("bytes=8-10", 32)).toEqual({ start: 8, end: 10 });
  expect(readByteRange("bytes=8-", 32)).toEqual({ start: 8, end: 31 });
  expect(readByteRange("bytes=-3", 32)).toEqual({ start: 29, end: 31 });
  expect(readByteRange("bytes=0-99999", 32)).toEqual({ start: 0, end: 31 });
  expect(readByteRange("bytes=-99999", 32)).toEqual({ start: 0, end: 31 });
  for (const range of ["bytes=32-", "bytes=9-3", "bytes=-0", "bytes=0-1,3-5", "bytes=-", "items=0-5"]) {
    expect(readByteRange(range, 32)).toBeNull();
  }
});
