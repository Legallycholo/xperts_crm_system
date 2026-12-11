/** Minimal CSV/TSV reader: quoted fields, escaped quotes, CRLF, BOM, and comma / tab / semicolon delimiters. */

export function decodeBytes(bytes: ArrayBuffer): string {
  const u8 = new Uint8Array(bytes);
  // Google's "Excel CSV" export is UTF-16 with a byte-order mark.
  if (u8[0] === 0xff && u8[1] === 0xfe) return new TextDecoder("utf-16le").decode(u8).replace(/^﻿/, "");
  if (u8[0] === 0xfe && u8[1] === 0xff) return new TextDecoder("utf-16be").decode(u8).replace(/^﻿/, "");
  return new TextDecoder("utf-8").decode(u8).replace(/^﻿/, "");
}

function detectDelimiter(text: string): string {
  const lines = text.split(/\r?\n/).filter((l) => l.trim() !== "").slice(0, 10);
  const counts = { ",": 0, "\t": 0, ";": 0 };
  for (const line of lines) {
    for (const d of Object.keys(counts) as (keyof typeof counts)[]) counts[d] += line.split(d).length - 1;
  }
  return (Object.entries(counts).sort((a, b) => b[1] - a[1])[0][0] as string) || ",";
}

export function parseCsv(text: string): string[][] {
  const delimiter = detectDelimiter(text);
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let inQuotes = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i++;
        } else inQuotes = false;
      } else field += ch;
    } else if (ch === '"' && field === "") inQuotes = true;
    else if (ch === delimiter) {
      row.push(field);
      field = "";
    } else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && text[i + 1] === "\n") i++;
      row.push(field);
      field = "";
      if (row.some((c) => c.trim() !== "")) rows.push(row);
      row = [];
    } else field += ch;
  }
  row.push(field);
  if (row.some((c) => c.trim() !== "")) rows.push(row);
  return rows;
}

export const normalizeHeader = (h: string) => h.toLowerCase().replace(/[^a-z0-9]/g, "");
