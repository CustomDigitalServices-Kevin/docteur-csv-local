import { convertDecimals, damageReason, describeColumns, guessHeader, isRounded } from "./columns";
import {
  aboveLines,
  accentLines,
  blankLines,
  changedLines,
  lostCharacters,
  maxExamples,
  none,
  quoteFindings,
} from "./evidence";
import {
  type Column,
  DoctorError,
  type Example,
  type Finding,
  type Record,
  type Row,
  type Separator,
  type Settings,
} from "./model";
import { excelReading, readNumber } from "./numbers";
import type { Decoded } from "./read/decode";
import { repairMojibake } from "./read/mojibake";
import { countLines, parse } from "./read/parse";
import { guessSeparator, separatorLine } from "./read/separator";
import { type Irregular, repairRows } from "./rows";
import { countTop, usualWidth } from "./shape";
import { cutColumns } from "./split";
import { unwrapLines } from "./wrapped";

export interface EolCount {
  crlf: number;
  lf: number;
  cr: number;
}

export interface Findings {
  /** Characters that Excel would show wrongly without the signature. */
  accents: Finding;
  mojibake: Finding;
  /** Characters already replaced by U+FFFD before the file came here. */
  lost: Finding;
  unclosed: Finding;
  undoubled: Finding;
  blank: Finding;
  codes: Finding;
  /** Codes that Excel rounded before the file was saved. */
  rounded: Finding;
  /** Cells that hold a whole line of the file. */
  merged: Finding;
  /** Whole lines written as one quoted cell. */
  wrapped: Finding;
  /** Lines written above the table. */
  above: Finding;
  /** Cells rewritten by the decimal choice. */
  decimals: Finding;
}

export interface Analysis {
  text: string;
  separator: Separator;
  /** False when the file holds a single column. */
  separated: boolean;
  /** The lines between quotes are opened unless the user refuses. */
  unwraps: boolean;
  sepLine: Separator | null;
  records: Record[];
  width: number;
  /** Rows kept above the table. */
  top: number;
  /** Columns whose decimal comma was read as a separator. */
  cut: number[];
  header: boolean;
  columns: Column[];
  irregular: Irregular[];
  source: Row[];
  rows: Row[];
  findings: Findings;
  recordEols: EolCount;
  innerEols: EolCount;
  numberCells: { comma: number; point: number; ambiguous: number };
}

function countEols(text: string): EolCount {
  const count = { crlf: 0, lf: 0, cr: 0 };
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i);
    if (code === 10) count.lf++;
    else if (code === 13) {
      if (text.charCodeAt(i + 1) === 10) {
        count.crlf++;
        i++;
      } else count.cr++;
    }
  }
  return count;
}

function eolCounts(text: string, records: Record[]) {
  const recordEols = { crlf: 0, lf: 0, cr: 0 };
  for (const { eol } of records) {
    if (eol === "\r\n") recordEols.crlf++;
    else if (eol === "\n") recordEols.lf++;
    else if (eol) recordEols.cr++;
  }
  const all = countEols(text);
  const innerEols = {
    crlf: all.crlf - recordEols.crlf,
    lf: all.lf - recordEols.lf,
    cr: all.cr - recordEols.cr,
  };
  return { recordEols, innerEols };
}

/**
 * A quote left open can end at the inch mark of a later line: these lines then read as one cell,
 * which holds at least the separators of a full line. The comma of a sentence does not count.
 */
function mergedLines(records: Record[], separator: Separator, width: number): Finding {
  const finding = none();
  if (width < 2) return finding;
  // Some programs write a space after each comma: these commas then separate the cells.
  const [, ...names] = records[0]?.fields ?? [];
  const isSpaced = names.length > 0 && names.every((text) => text.startsWith(" "));
  const mark = separator === "," && !isSpaced ? /,(?! )/ : separator;
  for (const { line, fields } of records) {
    for (const text of fields) {
      if (!/[\r\n]/.test(text) || text.split(mark).length < width) continue;
      finding.count++;
      if (finding.examples.length < maxExamples) {
        finding.examples.push({ line, before: text, after: text });
      }
    }
  }
  return finding;
}

/** Excel writes a line break inside a cell as LF. */
function normalizeBreaks(rows: Row[]) {
  return rows.map((row) =>
    row.fields.some((text) => text.includes("\r"))
      ? { ...row, fields: row.fields.map((text) => text.replace(/\r\n?/g, "\n")) }
      : row,
  );
}

function inspectCells(rows: Row[], top: number, header: boolean, columns: Column[]) {
  const codes = none();
  const rounded = none();
  const numberCells = { comma: 0, point: 0, ambiguous: 0 };
  for (const [row, { line, fields }] of rows.slice(top).entries()) {
    const isData = !header || row > 0;
    for (const [index, text] of fields.entries()) {
      if (!text) continue;
      const reading = readNumber(text);
      if (isData && reading && reading !== "integer" && !columns[index]?.identifier) {
        // The rest of the column, or of the file, can settle a cell such as "1,234".
        const format = columns[index]?.numbers;
        const settled = format === "comma" || format === "point" ? format : "ambiguous";
        numberCells[reading === "ambiguous" ? settled : reading]++;
      }
      if (isRounded(text)) {
        rounded.count++;
        if (rounded.examples.length < maxExamples) {
          rounded.examples.push({ line, before: text, after: text });
        }
      }
      const reason = damageReason(text);
      if (!reason) continue;
      const example: Example =
        reason === "date"
          ? { line, before: text, after: text, date: true }
          : { line, before: excelReading(text), after: text };
      // "+12" and "012" lose a character, twelve digits turn into an exponent.
      codes.count++;
      if (codes.examples.length < maxExamples) codes.examples.push(example);
    }
  }
  return { codes, rounded, numberCells };
}

function readRecords(text: string, separator: Separator, settings: Settings, start: number) {
  const firstLine = start ? 1 + countLines(text, 0, start) : 1;
  const all = parse(text, separator, { unclosed: true, undoubled: true }, start, firstLine);
  if (settings.unclosed && settings.undoubled) return { all, used: all };
  return { all, used: parse(text, separator, settings, start, firstLine) };
}

export function analyze(decoded: Decoded, settings: Settings): Analysis {
  const repaired = repairMojibake(decoded.text);
  const mojibake = changedLines(decoded.text, repaired);
  // A signature read with the wrong encoding comes back as U+FEFF at the start.
  const written = (settings.mojibake ? repaired : decoded.text).replace(/^\ufeff+/, "");
  const opened = unwrapLines(written);
  const text = (settings.wrapped ?? opened.sure) ? opened.text : written;
  const marker = separatorLine(text);
  const start = marker && settings.sepLine ? marker.length : 0;
  const guess = marker?.separator ?? guessSeparator(text.slice(start, start + 65536));
  const separator = settings.separator ?? guess ?? ";";
  const { all, used } = readRecords(text, separator, settings, start);
  const above = countTop(used.records);
  const records = settings.removeTop ? used.records.slice(above) : used.records;
  const top = settings.removeTop ? 0 : above;
  if (!records.some(({ fields }) => fields.some(Boolean))) throw new DoctorError("empty");
  const cut = cutColumns(separator === "," ? records.slice(top) : [], usualWidth(records, top));
  const layout = { top, cut };
  const { rows: repairedRows, width, irregular } = repairRows(records, separator, settings, layout);
  const source = settings.lineEndings ? normalizeBreaks(repairedRows) : repairedRows;
  const header = settings.header ?? guessHeader(source.slice(top));
  const columns = describeColumns(source, header, settings, top);
  const converted =
    settings.decimal === "keep"
      ? null
      : convertDecimals(source, columns, header, settings.decimal, top);
  const cells = inspectCells(source, top, header, columns);
  return {
    text,
    separator,
    separated: width > 1,
    sepLine: marker?.separator ?? null,
    records,
    width,
    top,
    cut: cut.columns,
    header,
    columns,
    irregular,
    source,
    rows: converted?.rows ?? source,
    unwraps: opened.sure,
    findings: {
      accents: accentLines(text, decoded),
      mojibake,
      lost: lostCharacters(text),
      ...quoteFindings(text, all, separator),
      blank: blankLines(records),
      codes: cells.codes,
      rounded: cells.rounded,
      merged: mergedLines(records, separator, width),
      wrapped: changedLines(written, opened.text),
      above: aboveLines(text, used.records.slice(0, above)),
      decimals: { count: converted?.count ?? 0, examples: converted?.examples ?? [] },
    },
    ...eolCounts(text.slice(start), records),
    numberCells: cells.numberCells,
  };
}
