import { csvLine } from "./export/csv";
import type { Finding, Record, Separator } from "./model";
import type { Decoded } from "./read/decode";
import { isBlank, type Parsed } from "./read/parse";

export const maxExamples = 3;
export const none = (): Finding => ({ count: 0, examples: [] });

/** A short extract that starts just before the first difference. */
export function excerpt(text: string, from = 0, length = 90) {
  const start = Math.max(0, from - 20);
  const part = text.slice(start, start + length);
  return (start ? "…" : "") + part + (start + length < text.length ? "…" : "");
}

export function changedLines(before: string, after: string): Finding {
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
export function accentLines(text: string, { encoding, bom }: Decoded): Finding {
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

export function lostCharacters(text: string): Finding {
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

export function quoteFindings(text: string, { records, issues }: Parsed, separator: Separator) {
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

export function blankLines(records: Record[]): Finding {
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

export function aboveLines(text: string, records: Record[]): Finding {
  const written = records.filter((record) => !isBlank(record));
  const examples = written.slice(0, maxExamples).map(({ line, start, end }) => {
    const shown = excerpt(text.slice(start, end));
    return { line, before: shown, after: shown };
  });
  return { count: written.length, examples };
}
