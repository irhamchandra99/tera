/**
 * Test helper: text drawn on each page of a PDF made by pdf-lib (hex strings shown with Tj),
 * decoded from the (Flate) content streams. Tests only.
 */
import { inflateSync } from "node:zlib";
import { PDFArray, PDFDocument, PDFName, PDFRawStream, type PDFObject } from "pdf-lib";

function streamText(obj: PDFObject | undefined, doc: PDFDocument): string {
  const resolved = obj ? doc.context.lookup(obj) : undefined;
  if (resolved instanceof PDFArray) return resolved.asArray().map((o) => streamText(o, doc)).join("\n");
  if (!(resolved instanceof PDFRawStream)) return "";
  const raw = resolved.getContents();
  const filter = resolved.dict.get(PDFName.of("Filter"));
  const bytes = filter && filter.toString() === "/FlateDecode" ? inflateSync(Buffer.from(raw)) : Buffer.from(raw);
  return bytes.toString("latin1");
}

export async function extractPages(pdf: Uint8Array): Promise<string[][]> {
  const doc = await PDFDocument.load(pdf);
  return doc.getPages().map((page) => {
    const ops = streamText(page.node.get(PDFName.of("Contents")), doc);
    const lines: string[] = [];
    for (const m of ops.matchAll(/<([0-9A-Fa-f]*)>\s*Tj/g)) lines.push(Buffer.from(m[1] ?? "", "hex").toString("latin1"));
    return lines;
  });
}
