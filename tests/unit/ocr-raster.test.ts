import { expect, test } from "vitest";
import { isBoundedOcrRaster } from "../../worker/ocr-raster";

function pngHeader(width: number, height: number): Buffer {
  const bytes = Buffer.alloc(33);
  Buffer.from("89504e470d0a1a0a", "hex").copy(bytes);
  bytes.writeUInt32BE(13, 8);
  bytes.write("IHDR", 12);
  bytes.writeUInt32BE(width, 16);
  bytes.writeUInt32BE(height, 20);
  bytes[24] = 8;
  return bytes;
}

function jpegFrame(width: number, height: number, marker = 0xc0): Buffer {
  const bytes = Buffer.from([0xff, 0xd8, 0xff, marker, 0, 11, 8, 0, 0, 0, 0, 1, 1, 0x11, 0]);
  bytes.writeUInt16BE(height, 7);
  bytes.writeUInt16BE(width, 9);
  return bytes;
}

test.each([pngHeader, jpegFrame])("FR-COURSE-04 checks raster dimensions without decoding pixel data", (header) => {
  expect(isBoundedOcrRaster(header(2550, 4200))).toBe(true);
  expect(isBoundedOcrRaster(header(3000, 4000))).toBe(true);
  expect(isBoundedOcrRaster(header(3000, 4001))).toBe(false);
  expect(isBoundedOcrRaster(header(8193, 1))).toBe(false);
  expect(isBoundedOcrRaster(header(0, 4000))).toBe(false);
  expect(isBoundedOcrRaster(header(3000, 4000).subarray(0, -1))).toBe(false);
});

test("FR-COURSE-04 skips formats outside the bounded PNG and JPEG paths", () => {
  expect(isBoundedOcrRaster(jpegFrame(640, 480, 0xc2))).toBe(true);
  for (const magic of ["424d", "4d42", "49492a00", "4d4d002a", "474946383961", "52494646"]) {
    expect(isBoundedOcrRaster(Buffer.from(magic, "hex"))).toBe(false);
  }
  expect(isBoundedOcrRaster(jpegFrame(640, 480, 0xc3))).toBe(false);
});
