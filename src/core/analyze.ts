import { convertDecimals, damageReason, describeColumns, guessHeader } from "./columns";
import { csvLine } from "./export/csv";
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
import { countLines, isBlank, parse, type Parsed } from "./read/parse";
import { guessSeparator, separatorLine } from "./read/separator";
import { type Irregular, repairRows } from "./rows";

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
  /** Cells rewritten by the decimal choice. */
  decimals: Finding;
}

export interface Analysis {
  text: string;
  separator: Separator;
  /** False when the file holds a single column. */
  separated: boolean;
  sepLine: Separator | null;
  records: Record[];
  width: number;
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

const maxExamples = 3;
const none = (): Finding => ({ count: 0, examples: [] });

/** A short extract that starts just before the first difference. */
export function excerpt(text: string, from = 0, length = 90) {
  const start = Math.max(0, from - 20);
  const part = text.slice(start, start + length);
  return (start ? "…" : "") + part + (start + length < text.length ? "…" : "");
}

function changedLines(before: string, after: string): Finding {
  const finding = none();
  if (before === after) return finding;
  const old = before.split(/\r\n|\r|\n/);
  after.split(/\r\n|\r|\n/).forEach((line, index) => {
    const previous = old[index] ?? "";
    if (previous === line) return;
    finding.count++;
    if (finding.examples.length >= maxExamples) return;
    let at = 0;
    while (previous[at] === line[at]) at++;
    finding.examples.push({
      line: index + 1,
      before: excerpt(previous, at),
      after: excerpt(line, at),
    });
  });
  return finding;
}

/** Lines whose accents Excel shows as two characters when the UTF-8 file has no signature. */
function accentLines(text: string, { encoding, bom }: Decoded): Finding {
  if (encoding !== "utf-8" || bom || !/[^\0-\x7f]/.test(text)) return none();
  const ansi = new TextDecoder("windows-1252");
  const encoder = new TextEncoder();
  const finding = none();
  text.split(/\r\n|\r|\n/).forEach((line, index) => {
    const at = line.search(/[^\0-\x7f]/);
    if (at < 0) return;
    finding.count++;
    if (finding.examples.length >= maxExamples) return;
    const after = excerpt(line, at);
    finding.examples.push({
      line: index + 1,
      before: ansi.decode(encoder.encode(after.replaceAll("…", ""))),
      after: after.replaceAll("…", ""),
    });
  });
  return finding;
}

function lostCharacters(text: string): Finding {
  const finding = none();
  if (!text.includes("\ufffd")) return finding;
  text.split(/\r\n|\r|\n/).forEach((line, index) => {
    const at = line.indexOf("\ufffd");
    if (at < 0) return;
    finding.count++;
    const shown = excerpt(line, at);
    if (finding.examples.length < maxExamples) {
      finding.examples.push({ line: index + 1, before: shown, after: shown });
    }
  });
  return finding;
}

function quoteFindings(text: string, { records, issues }: Parsed, separator: Separator) {
  const findings = { unclosed: none(), undoubled: none() };
  const seen = new Set<string>();
  for (const { kind, record: index } of issues) {
    const key = kind + String(index);
    const record = records[index];
    if (!record || seen.has(key)) continue;
    seen.add(key);
    const finding = findings[kind];
    finding.count++;
    if (finding.examples.length >= maxExamples) continue;
    finding.examples.push({
      line: record.line,
      before: excerpt(text.slice(record.start, record.end), 0, 160),
      after: excerpt(csvLine(record.fields, separator), 0, 160),
    });
  }
  return findings;
}

function blankLines(records: Record[]): Finding {
  const finding = none();
  for (const record of records) {
    if (!isBlank(record)) continue;
    finding.count++;
    if (finding.examples.length < maxExamples) {
      finding.examples.push({ line: record.line, before: "", after: "" });
    }
  }
  return finding;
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

/** Excel writes a line break inside a cell as LF. */
function normalizeBreaks(rows: Row[]) {
  return rows.map((row) =>
    row.fields.some((text) => text.includes("\r"))
      ? { ...row, fields: row.fields.map((text) => text.replace(/\r\n?/g, "\n")) }
      : row,
  );
}

function inspectCells(rows: Row[], header: boolean, columns: Column[]) {
  const codes = none();
  const numberCells = { comma: 0, point: 0, ambiguous: 0 };
  for (const { line, fields } of header ? rows.slice(1) : rows) {
    for (const [index, text] of fields.entries()) {
      if (!text) continue;
      const reading = readNumber(text);
      if (reading && reading !== "integer" && !columns[index]?.identifier) {
        // The rest of the column, or of the file, can settle a cell such as "1,234".
        const format = columns[index]?.numbers;
        const settled = format === "comma" || format === "point" ? format : "ambiguous";
        numberCells[reading === "ambiguous" ? settled : reading]++;
      }
      if (!damageReason(text)) continue;
      const example: Example = { line, before: excelReading(text), after: text };
      // "+12" and "012" lose a character, twelve digits turn into an exponent.
      codes.count++;
      if (codes.examples.length < maxExamples) codes.examples.push(example);
    }
  }
  return { codes, numberCells };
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
  const text = (settings.mojibake ? repaired : decoded.text).replace(/^\ufeff+/, "");
  const marker = separatorLine(text);
  const start = marker && settings.sepLine ? marker.length : 0;
  const guess = marker?.separator ?? guessSeparator(text.slice(start, start + 65536));
  const separator = settings.separator ?? guess ?? ";";
  const { all, used } = readRecords(text, separator, settings, start);
  const { records } = used;
  if (!records.some(({ fields }) => fields.some(Boolean))) throw new DoctorError("empty");
  const { rows: repairedRows, width, irregular } = repairRows(records, separator, settings);
  const source = settings.lineEndings ? normalizeBreaks(repairedRows) : repairedRows;
  const header = settings.header ?? guessHeader(source);
  const columns = describeColumns(source, header, settings.types);
  const converted =
    settings.decimal === "keep" ? null : convertDecimals(source, columns, header, settings.decimal);
  const { codes, numberCells } = inspectCells(source, header, columns);
  return {
    text,
    separator,
    separated: width > 1 || text.includes(separator),
    sepLine: marker?.separator ?? null,
    records,
    width,
    header,
    columns,
    irregular,
    source,
    rows: converted?.rows ?? source,
    findings: {
      accents: accentLines(text, decoded),
      mojibake,
      lost: lostCharacters(text),
      ...quoteFindings(text, all, separator),
      blank: blankLines(records),
      codes,
      decimals: { count: converted?.count ?? 0, examples: converted?.examples ?? [] },
    },
    ...eolCounts(text.slice(start), records),
    numberCells,
  };
}
