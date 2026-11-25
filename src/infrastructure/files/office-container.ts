import { setImmediate } from "node:timers/promises";
import { crc32 } from "node:zlib";
import { posix } from "node:path";
import { DOMParser, XMLSerializer } from "@xmldom/xmldom";
import type { Element } from "@xmldom/xmldom";
import { deflateSync, inflateSync, Unzip, UnzipInflate, Zip } from "fflate";
import type { ZipInputFile } from "fflate";

export const OFFICE_MAX_EXPANDED_BYTES = 104_857_600;
export const IMPORT_MAX_SLIDES = 50;

type OfficeFormat = "docx" | "pptx";
type OfficeWarning = "invalid_office_document" | "protected_document" | "office_expansion_limit" | "pptx_slide_limit";

export class InvalidOfficeDocument extends Error {
  readonly warning: OfficeWarning;

  constructor(warning: OfficeWarning = "invalid_office_document") {
    super(warning);
    this.warning = warning;
  }
}

const CONTENT_TYPES = "[Content_Types].xml";
const PACKAGE_RELS = "_rels/.rels";
const PPTX_MAIN = "ppt/presentation.xml";
const PPTX_RELS = "ppt/_rels/presentation.xml.rels";
const DOCX_MAIN = "word/document.xml";
const OFFICE_NAMESPACES = {
  docx: "http://schemas.openxmlformats.org/wordprocessingml/2006/main",
  pptx: "http://schemas.openxmlformats.org/presentationml/2006/main",
};
const RELATIONSHIPS = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
const PACKAGE_RELATIONSHIPS = "http://schemas.openxmlformats.org/package/2006/relationships";
const PACKAGE_TYPES = "http://schemas.openxmlformats.org/package/2006/content-types";
const DRAWING_NS = "http://schemas.openxmlformats.org/drawingml/2006";
const CONTENT_PREFIXES = new Map([
  [OFFICE_NAMESPACES.docx, "w"],
  [OFFICE_NAMESPACES.pptx, "p"],
  [RELATIONSHIPS, "r"],
  [`${DRAWING_NS}/main`, "a"],
  [`${DRAWING_NS}/wordprocessingDrawing`, "wp"],
  [`${DRAWING_NS}/picture`, "pic"],
  ["http://schemas.openxmlformats.org/officeDocument/2006/math", "m"],
]);
const CONTENT_NAMESPACE_BY_PREFIX = new Map([...CONTENT_PREFIXES].map(([namespace, prefix]) => [prefix, namespace]));
// The parser uses unanchored path patterns. Drop its duplicate main-part candidates
// from the verified temporary package, while keeping the original archive untouched.
const PARSER_MAIN_PATTERN = {
  docx: /word\/document[\d+]?.xml/,
  pptx: /ppt\/(?:presentation\.xml|_rels\/presentation\.xml\.rels)/,
};

type ZipEntry = { size: number; crc: number; compression: number; compressed: Buffer<ArrayBuffer> };

function directory(bytes: Buffer<ArrayBuffer>): Map<string, ZipEntry> {
  if (bytes.subarray(0, 8).equals(Buffer.from("d0cf11e0a1b11ae1", "hex"))) {
    throw new InvalidOfficeDocument("protected_document");
  }
  if (bytes.length < 22 || bytes.readUInt32LE(0) !== 0x04034b50) throw new InvalidOfficeDocument();
  let end = bytes.length - 22;
  const last = Math.max(0, end - 65_535);
  while (end >= last && (bytes.readUInt32LE(end) !== 0x06054b50 ||
    end + 22 + bytes.readUInt16LE(end + 20) !== bytes.length)) end--;
  if (end < last || bytes.readUInt32LE(end + 4) !== 0) throw new InvalidOfficeDocument();

  const count = bytes.readUInt16LE(end + 10);
  const directoryStart = bytes.readUInt32LE(end + 16);
  let offset = directoryStart;
  if (count < 1 || count > 10_000 || count !== bytes.readUInt16LE(end + 8) ||
      offset + bytes.readUInt32LE(end + 12) !== end) throw new InvalidOfficeDocument();
  const entries = new Map<string, ZipEntry>();
  const localRecords: { start: number; end: number }[] = [];
  for (let index = 0; index < count; index++) {
    if (offset + 46 > end || bytes.readUInt32LE(offset) !== 0x02014b50) throw new InvalidOfficeDocument();
    const nameLength = bytes.readUInt16LE(offset + 28);
    const next = offset + 46 + nameLength + bytes.readUInt16LE(offset + 30) + bytes.readUInt16LE(offset + 32);
    if (next > end) throw new InvalidOfficeDocument();
    const name = bytes.toString("utf8", offset + 46, offset + 46 + nameLength);
    if (!name || entries.has(name)) throw new InvalidOfficeDocument();

    const local = bytes.readUInt32LE(offset + 42);
    if (local + 30 + nameLength > end || bytes.readUInt32LE(local) !== 0x04034b50 ||
        bytes.readUInt16LE(local + 26) !== nameLength ||
        !bytes.subarray(local + 30, local + 30 + nameLength).equals(bytes.subarray(offset + 46, offset + 46 + nameLength))) {
      throw new InvalidOfficeDocument();
    }
    const flags = bytes.readUInt16LE(local + 6);
    if ((bytes.readUInt16LE(offset + 8) | flags) & 1) {
      throw new InvalidOfficeDocument("protected_document");
    }
    const dataStart = local + 30 + nameLength + bytes.readUInt16LE(local + 28);
    const compressedSize = bytes.readUInt32LE(offset + 20);
    const dataEnd = dataStart + compressedSize;
    const size = bytes.readUInt32LE(offset + 24);
    const crc = bytes.readUInt32LE(offset + 16);
    const compression = bytes.readUInt16LE(offset + 10);
    if (dataEnd > directoryStart || bytes.readUInt16LE(local + 8) !== compression ||
        flags !== bytes.readUInt16LE(offset + 8)) throw new InvalidOfficeDocument();
    let localEnd = dataEnd;
    if (flags & 8) {
      const hasSignature = dataEnd + 4 <= directoryStart && bytes.readUInt32LE(dataEnd) === 0x08074b50;
      const descriptor = hasSignature ? dataEnd + 4 : dataEnd;
      localEnd = descriptor + 12;
      if (localEnd > directoryStart || bytes.readUInt32LE(descriptor) !== crc ||
          bytes.readUInt32LE(descriptor + 4) !== compressedSize || bytes.readUInt32LE(descriptor + 8) !== size) {
        throw new InvalidOfficeDocument();
      }
    } else if (bytes.readUInt32LE(local + 14) !== crc || bytes.readUInt32LE(local + 18) !== compressedSize ||
               bytes.readUInt32LE(local + 22) !== size) {
      throw new InvalidOfficeDocument();
    }
    localRecords.push({ start: local, end: localEnd });
    entries.set(name, { compressed: bytes.subarray(dataStart, dataEnd), size, crc, compression });
    offset = next;
  }
  if (offset !== end) throw new InvalidOfficeDocument();
  let nextLocal = 0;
  for (const local of localRecords.sort((a, b) => a.start - b.start)) {
    if (local.start !== nextLocal) throw new InvalidOfficeDocument();
    nextLocal = local.end;
  }
  if (nextLocal !== directoryStart) throw new InvalidOfficeDocument();
  return entries;
}

function xmlPart(bytes: Buffer | undefined, namespace: string, name: string) {
  if (!bytes) throw new InvalidOfficeDocument();
  const xml = new DOMParser({ onError: () => { throw new InvalidOfficeDocument(); } })
    .parseFromString(bytes.toString("utf8"), "application/xml");
  if (xml.doctype || xml.documentElement?.namespaceURI !== namespace || xml.documentElement.localName !== name) {
    throw new InvalidOfficeDocument();
  }
  return xml.documentElement;
}

function normalizeContentPrefixes(root: Element): Buffer<ArrayBuffer> | null {
  const document = root.ownerDocument;
  if (!document) throw new InvalidOfficeDocument();

  function nameFor(node: { namespaceURI: string | null; prefix: string | null; localName: string | null }, name: string) {
    const prefix = node.namespaceURI && CONTENT_PREFIXES.get(node.namespaceURI);
    // Avoid producing a lexical name the pinned parser would mistake for a supported namespace.
    if (node.prefix && CONTENT_NAMESPACE_BY_PREFIX.has(node.prefix) &&
        CONTENT_NAMESPACE_BY_PREFIX.get(node.prefix) !== node.namespaceURI) throw new InvalidOfficeDocument();
    return prefix ? `${prefix}:${node.localName}` : name;
  }

  let changed = false;
  for (const original of [root, ...Array.from(root.getElementsByTagName("*"))]) {
    const name = nameFor(original, original.tagName);
    const element = name === original.tagName ? original : document.createElementNS(original.namespaceURI, name);
    for (const attribute of Array.from(original.attributes)) {
      if (attribute.namespaceURI === "http://www.w3.org/2000/xmlns/" &&
          attribute.localName && CONTENT_NAMESPACE_BY_PREFIX.has(attribute.localName) &&
          CONTENT_NAMESPACE_BY_PREFIX.get(attribute.localName) !== attribute.value) throw new InvalidOfficeDocument();
      const newName = nameFor(attribute, attribute.name);
      if (element !== original) element.setAttributeNS(attribute.namespaceURI, newName, attribute.value);
      else if (newName !== attribute.name) {
        element.removeAttributeNode(attribute);
        element.setAttributeNS(attribute.namespaceURI, newName, attribute.value);
        changed = true;
      }
    }
    if (element !== original) {
      while (original.firstChild) element.appendChild(original.firstChild);
      original.parentNode?.replaceChild(element, original);
      changed = true;
    }
  }
  return changed ? Buffer.from(new XMLSerializer().serializeToString(document)) : null;
}

function replaceZipParts(
  entries: ReadonlyMap<string, ZipEntry>, replacements: ReadonlyMap<string, Buffer>, format: OfficeFormat,
): Buffer<ArrayBuffer> {
  const chunks: Buffer[] = [];
  const zip = new Zip((error, data) => {
    if (error) throw error;
    chunks.push(Buffer.from(data));
  });
  // Copy verified compressed entries directly. Recompress only the parts adapted for extraction.
  for (const [filename, entry] of entries) {
    const replacement = replacements.get(filename);
    if (!replacement && filename !== DOCX_MAIN && PARSER_MAIN_PATTERN[format].test(filename)) continue;
    const file: ZipInputFile = {
      filename, compression: replacement ? 8 : entry.compression,
      size: replacement?.length ?? entry.size, crc: replacement ? crc32(replacement) : entry.crc,
    };
    zip.add(file);
    if (!file.ondata) throw new InvalidOfficeDocument();
    file.ondata(null, replacement ? deflateSync(replacement) : entry.compressed, true);
  }
  zip.end();
  return Buffer.concat(chunks);
}

export async function inspectOfficeContainer(
  bytes: Buffer<ArrayBuffer>, format: OfficeFormat, prepareForParser = false,
): Promise<{ slides: number; parserBytes: Buffer<ArrayBuffer> }> {
  const entries = directory(bytes);
  const archive = prepareForParser ? new Map(entries) : null;
  const parts = new Map<string, Buffer>();
  let expanded = 0;
  let finished = 0;
  const mainPart = format === "pptx" ? PPTX_MAIN : DOCX_MAIN;
  const unzip = new Unzip((file) => {
    const entry = entries.get(file.name);
    if (!entry || file.compression !== entry.compression ||
        (file.size !== undefined && file.size !== entry.compressed.length)) throw new InvalidOfficeDocument();
    entries.delete(file.name);
    const retain = file.name === CONTENT_TYPES || file.name === PACKAGE_RELS ||
      file.name === mainPart || file.name === PPTX_RELS;
    const chunks: Buffer[] = [];
    let length = 0;
    let crc = 0;
    file.ondata = (error, chunk, final) => {
      if (error) throw error instanceof InvalidOfficeDocument ? error : new InvalidOfficeDocument();
      expanded += chunk.byteLength;
      if (expanded > OFFICE_MAX_EXPANDED_BYTES) throw new InvalidOfficeDocument("office_expansion_limit");
      length += chunk.byteLength;
      crc = crc32(chunk, crc);
      if (retain) chunks.push(Buffer.from(chunk));
      if (final) {
        if (entry.size !== length || entry.crc !== crc) throw new InvalidOfficeDocument();
        if (retain) parts.set(file.name, Buffer.concat(chunks));
        finished++;
      }
    };
    file.start();
  });
  unzip.register(UnzipInflate);

  const entryCount = entries.size;
  const slides = new Set([...entries.keys()].filter((name) => /^ppt\/slides\/slide\d+\.xml$/.test(name)));
  // Feed at most 8 KiB of compressed input at a time to bound the streaming decoder's overshoot.
  for (let offset = 0; offset < bytes.length; offset += 8192) {
    if (offset % 65_536 === 0) await setImmediate();
    const end = Math.min(offset + 8192, bytes.length);
    unzip.push(bytes.subarray(offset, end), end === bytes.length);
  }
  if (entries.size || finished !== entryCount) throw new InvalidOfficeDocument();

  const types = xmlPart(parts.get(CONTENT_TYPES), PACKAGE_TYPES, "Types");
  const mainType = format === "pptx" ? "presentationml.presentation" : "wordprocessingml.document";
  const expectedType = `application/vnd.openxmlformats-officedocument.${mainType}.main+xml`;
  const declarations = Array.from(types.getElementsByTagNameNS(PACKAGE_TYPES, "Override"))
    .filter((entry) => entry.getAttribute("PartName") === `/${mainPart}`);
  if (declarations.length !== 1 || declarations[0].getAttribute("ContentType") !== expectedType) {
    throw new InvalidOfficeDocument();
  }
  const packageRelations = xmlPart(parts.get(PACKAGE_RELS), PACKAGE_RELATIONSHIPS, "Relationships");
  const documentRelationships = Array.from(packageRelations.getElementsByTagNameNS(PACKAGE_RELATIONSHIPS, "Relationship"))
    .filter((entry) => entry.getAttribute("Type") === `${RELATIONSHIPS}/officeDocument`);
  if (documentRelationships.length !== 1 || documentRelationships[0].getAttribute("TargetMode") === "External" ||
      documentRelationships[0].getAttribute("Target")?.replace(/^\//, "") !== mainPart) {
    throw new InvalidOfficeDocument();
  }

  const main = xmlPart(parts.get(mainPart), OFFICE_NAMESPACES[format], format === "pptx" ? "presentation" : "document");
  if (format === "docx") {
    if (!archive) return { slides: 0, parserBytes: bytes };
    const replacement = normalizeContentPrefixes(main);
    const hasExtraMain = [...archive.keys()].some((path) => path !== DOCX_MAIN && PARSER_MAIN_PATTERN.docx.test(path));
    if (!replacement && !hasExtraMain) return { slides: 0, parserBytes: bytes };
    const replacements = replacement ? new Map([[DOCX_MAIN, replacement]]) : new Map<string, Buffer>();
    return { slides: 0, parserBytes: replaceZipParts(archive, replacements, format) };
  }

  const slideLists = Array.from(main.getElementsByTagNameNS(OFFICE_NAMESPACES.pptx, "sldIdLst"))
    .filter((node) => node.parentNode === main);
  if (slideLists.length !== 1) throw new InvalidOfficeDocument();
  const [slideList] = slideLists;
  const listedSlides = Array.from(slideList.getElementsByTagNameNS(OFFICE_NAMESPACES.pptx, "sldId"))
    .filter((node) => node.parentNode === slideList);
  if (listedSlides.length > IMPORT_MAX_SLIDES) throw new InvalidOfficeDocument("pptx_slide_limit");
  if (listedSlides.length < 1) throw new InvalidOfficeDocument();
  const relations = xmlPart(parts.get(PPTX_RELS), PACKAGE_RELATIONSHIPS, "Relationships");
  const targets = new Map<string, string>();
  const relationshipNodes = Array.from(relations.getElementsByTagNameNS(PACKAGE_RELATIONSHIPS, "Relationship"));
  const seenIds = new Set<string>();
  for (const node of relationshipNodes) {
    const id = node.getAttribute("Id");
    if (!id || seenIds.has(id)) throw new InvalidOfficeDocument();
    seenIds.add(id);
    if (node.getAttribute("Type") === `${RELATIONSHIPS}/slide` && node.getAttribute("TargetMode") !== "External") {
      targets.set(id, node.getAttribute("Target") ?? "");
    }
  }

  const orderedSlides = new Map<string, string>();
  for (const slide of listedSlides) {
    const id = slide.getAttributeNS(RELATIONSHIPS, "id");
    const target = id && targets.get(id);
    const path = target?.startsWith("/") ? target.slice(1) : posix.join("ppt", target ?? "");
    if (!id || !slides.delete(path)) throw new InvalidOfficeDocument();
    orderedSlides.set(id, path);
  }
  if (!archive) return { slides: orderedSlides.size, parserBytes: bytes };

  // The pinned parser looks for literal p:sldIdLst and r:id, then falls back to filename order.
  // Feed it the validated order under the expected prefixes and keep the stored original untouched.
  const presentation = main.ownerDocument;
  const relationshipDocument = relations.ownerDocument;
  if (!presentation || !relationshipDocument) throw new InvalidOfficeDocument();
  const canonicalList = presentation.createElementNS(OFFICE_NAMESPACES.pptx, "p:sldIdLst");
  for (const id of orderedSlides.keys()) {
    const slide = presentation.createElementNS(OFFICE_NAMESPACES.pptx, "p:sldId");
    slide.setAttributeNS(RELATIONSHIPS, "r:id", id);
    canonicalList.appendChild(slide);
  }
  main.removeChild(slideList);
  main.insertBefore(canonicalList, main.firstChild);
  while (relations.firstChild) relations.removeChild(relations.firstChild);
  for (const relation of relationshipNodes) {
    const canonical = relationshipDocument.createElementNS(PACKAGE_RELATIONSHIPS, "Relationship");
    for (const attribute of ["Id", "Type", "Target", "TargetMode"]) {
      const value = relation.getAttribute(attribute);
      if (value !== null) canonical.setAttribute(attribute, value);
    }
    const path = orderedSlides.get(canonical.getAttribute("Id") ?? "");
    if (path) canonical.setAttribute("Target", `/${path}`);
    relations.appendChild(canonical);
  }
  const serializer = new XMLSerializer();
  const replacements = new Map([
    [PPTX_MAIN, Buffer.from(serializer.serializeToString(presentation))],
    [PPTX_RELS, Buffer.from(serializer.serializeToString(relationshipDocument))],
  ]);
  for (const path of orderedSlides.values()) {
    const entry = archive.get(path);
    if (!entry) throw new InvalidOfficeDocument();
    const slideBytes = entry.compression === 0 ? entry.compressed :
      Buffer.from(inflateSync(entry.compressed, { out: new Uint8Array(entry.size) }));
    const replacement = normalizeContentPrefixes(xmlPart(slideBytes, OFFICE_NAMESPACES.pptx, "sld"));
    if (replacement) replacements.set(path, replacement);
  }
  return { slides: orderedSlides.size, parserBytes: replaceZipParts(archive, replacements, format) };
}
