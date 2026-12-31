import type { Finding, Row, Separator } from "../model";

// Formula protection taken from Nettoyeur de tableaux local (src/core/export/csv.ts), where the
// choices are documented and measured in Excel.
function risky(text: string) {
  return (
    /^[=+\-@＝＋－＠\t\r\n]/u.test(text) &&
    // A lone hyphen stands for a missing value. Excel keeps it as text.
    text.trim() !== "-" &&
    !/^[+-]?\d[\d .,\u00a0\u202f]*[€$£%]?$/u.test(text)
  );
}

// A reader may split the text on either foreign separator. Each one is checked on
// its own: a piece between two semicolons keeps its commas, and the reverse.
export function protectText(text: string) {
  const starts = new Set<number>(risky(text) ? [0] : []);
  for (const separator of [",", ";"]) {
    let index = text.indexOf(separator);
    while (index >= 0) {
      const start = text[index + 1] === '"' ? index + 2 : index + 1;
      const next = text.indexOf(separator, start);
      if (risky(text.slice(start, next < 0 ? undefined : next))) starts.add(start);
      index = next;
    }
  }
  let safe = text;
  for (const start of [...starts].sort((a, b) => b - a)) {
    safe = safe.slice(0, start) + "'" + safe.slice(start);
  }
  return safe;
}

export function protectedCells(rows: Row[]): Finding {
  const finding: Finding = { count: 0, examples: [] };
  for (const { line, fields } of rows) {
    for (const before of fields) {
      const after = protectText(before);
      if (after === before) continue;
      finding.count++;
      if (finding.examples.length < 3) finding.examples.push({ line, before, after });
    }
  }
  return finding;
}

export function quote(text: string, separator: Separator) {
  if (!text.includes(separator) && !/["\r\n]/.test(text)) return text;
  return '"' + text.replaceAll('"', '""') + '"';
}

export function csvLine(fields: string[], separator: Separator) {
  // A lone column has no separator that tells a decimal comma apart when the file is read again.
  if (fields.length === 1 && fields[0]?.includes(",")) return quote(fields[0], ",");
  return fields.map((text) => quote(text, separator)).join(separator);
}

export interface CsvOptions {
  separator: Separator;
  protect: boolean;
  /** Write CRLF after every record. Otherwise each record keeps its own line ending. */
  normalize: boolean;
}

export function exportCsv(rows: Row[], options: CsvOptions): Uint8Array<ArrayBuffer> {
  const parts = ["\ufeff"];
  rows.forEach(({ fields, eol }, index) => {
    const safe = options.protect ? fields.map(protectText) : fields;
    // Only the last record may lack a line ending: joining lines never removes the others.
    const ending = options.normalize || (!eol && index < rows.length - 1) ? "\r\n" : eol;
    parts.push(csvLine(safe, options.separator), ending);
  });
  return new TextEncoder().encode(parts.join(""));
}
