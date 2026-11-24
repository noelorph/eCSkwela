const MAX_RASTER_EDGE = 8192;
// Allow a 300 dpi US legal scan. At eight decoded bytes per pixel this leaves
// over half of the worker's 256 MiB allowance for parsing and OCR working memory.
export const MAX_OCR_RASTER_PIXELS = 12_000_000;
const PNG_SIGNATURE = Buffer.from("89504e470d0a1a0a", "hex");

function fitsRasterBudget(width: number, height: number): boolean {
  return width > 0 && width <= MAX_RASTER_EDGE && height > 0 && height <= MAX_RASTER_EDGE &&
    width * height <= MAX_OCR_RASTER_PIXELS;
}

function isBoundedJpeg(bytes: Buffer): boolean {
  // Inspect only marker segments before the first Start of Frame. Compressed
  // image data and metadata that happens to contain marker bytes are skipped.
  let offset = 2;
  while (offset < bytes.length) {
    if (bytes[offset++] !== 0xff) return false;
    while (bytes[offset] === 0xff) offset++;
    const marker = bytes[offset++];
    if (marker === undefined || marker === 0 || marker === 0xda || marker === 0xd9 ||
        offset + 2 > bytes.length) return false;
    const length = bytes.readUInt16BE(offset);
    if (length < 2 || offset + length > bytes.length) return false;
    if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) {
      // Limit input to ordinary 8-bit baseline and progressive JPEG frames.
      if ((marker !== 0xc0 && marker !== 0xc2) || length < 11 || bytes[offset + 2] !== 8) return false;
      const components = bytes[offset + 7];
      return [1, 3].includes(components) && length === 8 + 3 * components &&
        fitsRasterBudget(bytes.readUInt16BE(offset + 5), bytes.readUInt16BE(offset + 3));
    }
    offset += length;
  }
  return false;
}

export function isBoundedOcrRaster(bytes: Buffer): boolean {
  if (bytes.subarray(0, PNG_SIGNATURE.length).equals(PNG_SIGNATURE)) {
    return bytes.length >= 33 && bytes.readUInt32BE(8) === 13 && bytes.toString("ascii", 12, 16) === "IHDR" &&
      fitsRasterBudget(bytes.readUInt32BE(16), bytes.readUInt32BE(20));
  }
  // Dispatch by the same leading bytes the decoder sees. BMP, TIFF and other
  // formats are skipped because their decode bounds are not verified here.
  return bytes[0] === 0xff && bytes[1] === 0xd8 && isBoundedJpeg(bytes);
}
