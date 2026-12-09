import { crc32, deflateSync } from "node:zlib";
import { zipSync } from "fflate";

const glyphs: Record<string, string[]> = {
  F: ["11111", "10000", "10000", "11110", "10000", "10000", "10000"],
  I: ["11111", "00100", "00100", "00100", "00100", "00100", "11111"],
  O: ["01110", "10001", "10001", "10001", "10001", "10001", "01110"],
};

function raster() {
  const label = "FIFO";
  const scale = 8;
  const width = label.length * 6 * scale + 40;
  const height = 7 * scale + 40;
  const pixels = Buffer.alloc(width * height, 255);
  for (const [index, letter] of [...label].entries()) {
    glyphs[letter]?.forEach((row, y) => {
      for (const [x, bit] of [...row].entries()) {
        if (bit === "0") continue;
        for (let line = 0; line < scale; line++) {
          const start = (20 + y * scale + line) * width + 20 + (index * 6 + x) * scale;
          pixels.fill(0, start, start + scale);
        }
      }
    });
  }
  return { width, height, pixels };
}

function imagePng(): Buffer {
  const { width, height, pixels } = raster();
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header[8] = 8;
  function chunk(type: string, data: Buffer) {
    const output = Buffer.alloc(data.length + 12);
    output.writeUInt32BE(data.length);
    output.write(type, 4);
    data.copy(output, 8);
    output.writeUInt32BE(crc32(output.subarray(4, -4)), output.length - 4);
    return output;
  }
  const filtered = Buffer.alloc((width + 1) * height);
  for (let y = 0; y < height; y++) pixels.copy(filtered, y * (width + 1) + 1, y * width, (y + 1) * width);
  return Buffer.concat([
    Buffer.from("89504e470d0a1a0a", "hex"), chunk("IHDR", header),
    chunk("IDAT", deflateSync(filtered)), chunk("IEND", Buffer.alloc(0)),
  ]);
}

type PdfPage = "native" | "scan" | "mixed" | "empty" | "and-or";

export function pdfFixture(pages: PdfPage[], exactBytes?: number): Buffer {
  function stream(source: Buffer, prefix = "") {
    return Buffer.concat([Buffer.from(`<< ${prefix} /Length ${source.length} >>\nstream\n`), source, Buffer.from("\nendstream")]);
  }
  const { width, height, pixels } = raster();
  const objects = [
    Buffer.from("<< /Type /Catalog /Pages 2 0 R >>"),
    Buffer.from(`<< /Type /Pages /Count ${pages.length} /Kids [${pages.map((_, i) => `${5 + i * 2} 0 R`).join(" ")}] >>`),
    Buffer.from("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>"),
    stream(deflateSync(pixels), `/Type /XObject /Subtype /Image /Width ${width} /Height ${height} /BitsPerComponent 8 /ColorSpace /DeviceGray /Filter /FlateDecode`),
  ];
  for (const [index, kind] of pages.entries()) {
    objects.push(Buffer.from(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 600 400] /Contents ${6 + index * 2} 0 R /Resources << /Font << /F1 3 0 R >> /XObject << /Im1 4 0 R >> >> >>`));
    const text = kind === "native" || kind === "mixed" ? "BT /F1 24 Tf 50 300 Td (Native queue lesson) Tj ET\n" : "";
    const image = kind === "scan" || kind === "mixed" ? "q 520 0 0 96 40 100 cm /Im1 Do Q" : "";
    const figure = kind === "and-or" ? [
      "BT /F1 18 Tf 50 352 Td (Figure 3: Higher learning eligibility) Tj ET",
      "BT /F1 14 Tf 242 304 Td (AND) Tj ET",
      "242 300 m 100 258 l 242 300 m 250 258 l 274 300 m 455 258 l S",
      "BT /F1 12 Tf 50 240 Td (Make arrangements) Tj 187 0 Td (OR) Tj 145 0 Td (Meet other requirements) Tj ET",
      "240 230 m 172 190 l 250 230 m 310 190 l S",
      "BT /F1 12 Tf 112 170 Td (Partial scholarship) Tj 150 0 Td (Full scholarship) Tj ET",
    ].join("\n") : "";
    objects.push(stream(Buffer.from(text + image + figure)));
  }

  function encode(padding: number): Buffer {
    const parts = [Buffer.from("%PDF-1.4\n")];
    if (padding > 0) parts.push(Buffer.from("%" + " ".repeat(padding - 2) + "\n"));
    const entries = ["0000000000 65535 f \n"];
    let offset = parts.reduce((size, part) => size + part.length, 0);
    for (const [index, object] of objects.entries()) {
      entries.push(`${String(offset).padStart(10, "0")} 00000 n \n`);
      const part = Buffer.concat([Buffer.from(`${index + 1} 0 obj\n`), object, Buffer.from("\nendobj\n")]);
      parts.push(part);
      offset += part.length;
    }
    parts.push(Buffer.from(`xref\n0 ${entries.length}\n${entries.join("")}trailer\n<< /Root 1 0 R /Size ${entries.length} >>\nstartxref\n${offset}\n%%EOF\n`));
    return Buffer.concat(parts);
  }

  const ordinary = encode(0);
  if (exactBytes === undefined) return ordinary;
  const first = encode(exactBytes - ordinary.length);
  return encode(exactBytes - ordinary.length - (first.length - exactBytes));
}

const REL = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
const PKG = "http://schemas.openxmlformats.org/package/2006/relationships";
const W = "http://schemas.openxmlformats.org/wordprocessingml/2006/main";
const P = "http://schemas.openxmlformats.org/presentationml/2006/main";
const A = "http://schemas.openxmlformats.org/drawingml/2006/main";
const WP = "http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing";
const PIC = "http://schemas.openxmlformats.org/drawingml/2006/picture";

function relationship(id: string, type: string, target: string) {
  return `<Relationship Id="${id}" Type="${REL}/${type}" Target="${target}"/>`;
}

function relationships(entries: string[]) {
  return `<Relationships xmlns="${PKG}">${entries.join("")}</Relationships>`;
}

function officeFixture(format: "docx" | "pptx", input: Record<string, string | Buffer>, expandedBytes?: number) {
  const main = format === "docx" ? "word/document.xml" : "ppt/presentation.xml";
  const media = format === "docx" ? "wordprocessingml.document" : "presentationml.presentation";
  const entries = Object.fromEntries(Object.entries({
    "[Content_Types].xml": `<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="png" ContentType="image/png"/><Override PartName="/${main}" ContentType="application/vnd.openxmlformats-officedocument.${media}.main+xml"/></Types>`,
    "_rels/.rels": relationships([relationship("rId1", "officeDocument", main)]),
    ...input,
  }).map(([name, value]) => [name, Buffer.from(value)]));
  if (expandedBytes !== undefined) {
    const size = Object.values(entries).reduce((total, value) => total + value.length, 0);
    entries["unrelated/fixture-padding.dat"] = Buffer.alloc(expandedBytes - size);
  }
  return Buffer.from(zipSync(entries, { mtime: new Date(2000, 0, 1), level: 1 }));
}

export function docxFixture(paragraphs: string[], image = false, expandedBytes?: number, alias = false): Buffer {
  const drawing = '<w:p><w:r><w:drawing><wp:inline><wp:extent cx="5200000" cy="960000"/><wp:docPr id="1" name="Fixture chart"/><a:graphic><a:graphicData><pic:pic><pic:blipFill><a:blip r:embed="rImg"/></pic:blipFill></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r></w:p>';
  const document = `<w:document xmlns:w="${W}" xmlns:r="${REL}" xmlns:a="${A}" xmlns:wp="${WP}" xmlns:pic="${PIC}"><w:body>${paragraphs.map((text) => `<w:p><w:r><w:t>${text}</w:t></w:r></w:p>`).join("")}${image ? drawing : ""}</w:body></w:document>`;
  return officeFixture("docx", {
    "word/document.xml": alias ? document.replaceAll("w:", "text:").replace("xmlns:w=", "xmlns:text=") : document,
    ...(alias ? {
      "archive/word/document.xml.backup": `<w:document xmlns:w="${W}"><w:body><w:p><w:r><w:t>Unrelated archived text</w:t></w:r></w:p></w:body></w:document>`,
    } : {}),
    ...(image ? {
      "word/_rels/document.xml.rels": relationships([relationship("rImg", "image", "media/fixture.png")]),
      "word/media/fixture.png": imagePng(),
      // This recognizable PNG header has no image data and no document reference.
      "word/media/unreferenced.png": Buffer.from("89504e470d0a1a0a", "hex"),
    } : {}),
  }, expandedBytes);
}

export function pptxFixture(order: number[], imageOn?: number, alias = false, slideAlias = false): Buffer {
  const presentationPrefix = alias ? "slides" : "p";
  const relationPrefix = alias ? "link" : "r";
  const parts: Record<string, string | Buffer> = {
    ...(alias ? { "archive/ppt/presentation.xml.backup": `<p:presentation xmlns:p="${P}"/>` } : {}),
    "ppt/presentation.xml": `<${presentationPrefix}:presentation xmlns:${presentationPrefix}="${P}" xmlns:${relationPrefix}="${REL}"><${presentationPrefix}:sldIdLst>${order.map((number) => `<${presentationPrefix}:sldId id="${255 + number}" ${relationPrefix}:id="r${number}"/>`).join("")}</${presentationPrefix}:sldIdLst></${presentationPrefix}:presentation>`,
    "ppt/_rels/presentation.xml.rels": relationships(order.map((number) => relationship(`r${number}`, "slide", `slides/slide${number}.xml`))),
  };
  if (alias) {
    const path = "ppt/_rels/presentation.xml.rels";
    parts[path] = parts[path].toString().replace("<Relationships ", `<Relationships xmlns:package="${PKG}" `)
      .replaceAll("<Relationship ", "<package:Relationship ");
  }
  for (const number of order) {
    const text = number <= 2 ? `<p:sp><p:txBody><a:p><a:r><a:t>Native slide part ${number}</a:t></a:r></a:p></p:txBody></p:sp>` : "";
    const drawing = number === imageOn ? '<p:pic><p:nvPicPr><p:cNvPr id="1" name="Fixture chart"/></p:nvPicPr><p:blipFill><a:blip r:embed="rImg"/></p:blipFill></p:pic>' : "";
    const slide = `<p:sld xmlns:p="${P}" xmlns:a="${A}" xmlns:r="${REL}"><p:cSld><p:spTree>${text}${drawing}</p:spTree></p:cSld></p:sld>`;
    parts[`ppt/slides/slide${number}.xml`] = slideAlias
      ? slide.replaceAll(/(<\/?)p:/g, "$1show:").replace("xmlns:p=", "xmlns:show=")
      : slide;
    if (number === imageOn) {
      parts[`ppt/slides/_rels/slide${number}.xml.rels`] = relationships([relationship("rImg", "image", "../media/fixture.png")]);
      parts["ppt/media/fixture.png"] = imagePng();
    }
  }
  return officeFixture("pptx", parts);
}
