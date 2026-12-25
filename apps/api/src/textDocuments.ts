import { fromBufferPromise, type Entry } from "yauzl";
import { SaxesParser } from "saxes";
import { officeFiles, textFiles } from "../../../packages/shared/index.ts";
import { Problem } from "./auth.ts";

const maxText = 280_000;
const oversized = () =>
  new Problem("Too much text. Split this document into smaller files.");
const decode = (data: Buffer) =>
  new TextDecoder("utf-8", { fatal: true }).decode(data);

// Only read body text. Never unpack to disk, run macros, resolve external
// relationships or fetch images. Bound both inflated bytes and expanded text.
async function officeText(file: Buffer, ext: string) {
  const zip = await fromBufferPromise(file, {
    autoClose: false,
    validateEntrySizes: true,
  });
  const allowed =
    ext === "docx"
      ? /^word\/document\.xml$/
      : ext === "pptx"
        ? /^ppt\/slides\/slide\d+\.xml$/
        : ext === "xlsx"
          ? /^xl\/(sharedStrings|worksheets\/sheet\d+)\.xml$/
          : /^content\.xml$/;
  const entries: Entry[] = [];
  const shared: string[] = [];
  let remaining = 12 * 1024 * 1024;
  let text = "";
  const add = (s: string) => {
    if (s.length + text.length > maxText) throw oversized();
    text += s;
  };
  try {
    if (zip.entryCount > 3000) throw oversized();
    for await (const entry of zip.eachEntry()) {
      if (!allowed.test(entry.fileName)) continue;
      remaining -= entry.uncompressedSize;
      if (remaining < 0 || entries.length >= 200) throw oversized();
      entries.push(entry);
    }
    entries.sort((a, b) =>
      a.fileName.localeCompare(b.fileName, "en", { numeric: true }),
    );
    for (const entry of entries) {
      const stream = await zip.openReadStreamPromise(entry);
      const parts: Buffer[] = [];
      let left = entry.uncompressedSize;
      for await (const part of stream) {
        left -= part.length;
        if (left < 0) throw oversized();
        parts.push(part);
      }
      const xml = new SaxesParser();
      const strings = entry.fileName === "xl/sharedStrings.xml";
      let depth = 0,
        body = 0,
        cellType = "",
        value = "";
      const isOpen = ext.startsWith("od");
      xml.on("doctype", () => {
        throw new Problem(
          "This document contains an unsupported XML declaration.",
        );
      });
      xml.on("opentag", ({ name, attributes }) => {
        if (++depth > 128) throw oversized();
        if (name === "c") cellType = String(attributes.t || "");
        if (name === "si" || name === "v") value = "";
        if (
          isOpen
            ? name === "text:p" || name === "text:h"
            : ["w:t", "a:t", "t", "v"].includes(name)
        )
          body++;
        if (name === "w:tab" || name === "text:tab") add("\t");
        if (name === "w:br" || name === "text:line-break") add("\n");
      });
      xml.on("text", (s) => {
        if (!body) return;
        if (strings || (ext === "xlsx" && cellType === "s")) value += s;
        else add(s);
      });
      xml.on("closetag", ({ name }) => {
        depth--;
        if (
          isOpen
            ? name === "text:p" || name === "text:h"
            : ["w:t", "a:t", "t", "v"].includes(name)
        )
          body--;
        if (strings && name === "si") shared.push(value);
        if (name === "v" && cellType === "s") add(shared[Number(value)] ?? "");
        if (["w:p", "a:p", "row", "text:p", "text:h"].includes(name)) add("\n");
        if (name === "c") add("\t");
      });
      xml.write(decode(Buffer.concat(parts))).close();
      if (!strings) add("\n");
    }
    return text;
  } finally {
    zip.close();
  }
}

// Each section is a single, non-overlapping row. A learner can reopen the
// extracted text in the library with exactly the numbers cited by the tutor.
export async function extractText(file: Buffer, ext: string) {
  if (file.length > 4 * 1024 * 1024)
    throw new Problem("Use a document up to 4 MB, or a PDF up to 10 MB.");
  let text: string;
  try {
    if (textFiles.includes(ext)) {
      text = decode(file);
      if (/[\x00-\x08\x0B\x0E-\x1F]/.test(text) || text.startsWith("%PDF-"))
        throw new Problem("Choose a readable UTF-8 text file.");
    } else if (officeFiles.includes(ext)) text = await officeText(file, ext);
    else
      throw new Problem(
        "Unsupported file type. Export your document as a text PDF or TXT file.",
      );
  } catch (e) {
    if (e instanceof Problem) throw e;
    throw new Problem(
      "Unable to read this file. Try an unencrypted document or UTF-8 text.",
    );
  }
  text = text.replace(/\r\n?/g, "\n").trim();
  if (!text)
    throw new Problem("No readable text. Try a document with selectable text.");
  if (text.length > maxText) throw oversized();
  const parts = [];
  while (text) {
    let end = 1400;
    if (text.length > end) {
      const lineBreak = text.lastIndexOf("\n", end);
      const space = text.lastIndexOf(" ", end);
      end = lineBreak >= 900 ? lineBreak : space >= 900 ? space : end;
      if (/[\uD800-\uDBFF]/.test(text[end - 1])) end--;
    }
    parts.push({ page: parts.length + 1, body: text.slice(0, end) });
    if (parts.length > 200) throw oversized();
    text = text.slice(end).trimStart();
  }
  return parts;
}
