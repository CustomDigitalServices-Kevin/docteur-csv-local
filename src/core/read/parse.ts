import { limits } from "../limits";
import {
  DoctorError,
  type Eol,
  type QuoteIssue,
  type QuoteKind,
  type Record,
  type Separator,
} from "../model";

export interface ParseOptions {
  /** Recover a quote that never closes: the field stops at the next separator. */
  unclosed: boolean;
  /** Read a lone quote inside a quoted field as text. */
  undoubled: boolean;
  /** Stop after this number of records. */
  maxRecords?: number;
}

export interface Parsed {
  records: Record[];
  issues: QuoteIssue[];
  width: number;
}

interface Field {
  value: string;
  end: number;
  issue?: QuoteKind;
}

const LF = 10;
const CR = 13;
const unescape = (text: string) => text.replaceAll('""', '"');

/**
 * Tolerant CSV reader. It follows RFC 4180 for valid input and records an issue, never an
 * exception, for the quotes that break the rules.
 */
class Reader {
  /** Characters scanned for a closing quote that never came. */
  private wasted = 0;
  private readonly code: number;

  constructor(
    private readonly text: string,
    private readonly separator: Separator,
    private readonly options: ParseOptions,
  ) {
    this.code = separator.charCodeAt(0);
  }

  private stops(index: number) {
    const code = this.text.charCodeAt(index);
    return index >= this.text.length || code === this.code || code === LF || code === CR;
  }

  private lineEnd(start: number) {
    let i = start;
    while (i < this.text.length && this.text.charCodeAt(i) !== LF) {
      if (this.text.charCodeAt(i) === CR) break;
      i++;
    }
    return i;
  }

  private bare(start: number) {
    let i = start;
    while (!this.stops(i)) i++;
    return i;
  }

  private recover(start: number, scanned: number): Field {
    this.wasted += scanned - start;
    const end = this.bare(start + 1);
    return { value: unescape(this.text.slice(start + 1, end)), end, issue: "unclosed" };
  }

  /** A quote right after a separator or a line break, with text behind it, opens a new field. */
  private opens(index: number, start: number) {
    const previous = index - 1;
    return previous > start && this.stops(previous);
  }

  /** Spaces between the closing quote and the separator are common and stay in the value. */
  private closesAfterSpaces(index: number) {
    let i = index;
    while (this.text[i] === " ") i++;
    return this.stops(i) ? i : -1;
  }

  private quoted(start: number): Field {
    const { text, options } = this;
    // Past this budget a quote may not span lines any more, so hostile input stays linear.
    const limit = this.wasted > text.length ? this.lineEnd(start) : text.length;
    let issue: QuoteKind | undefined;
    let lone = 0;
    const done = (value: string, end: number): Field => ({
      value,
      end,
      ...(issue ? { issue } : {}),
    });
    let from = start + 1;
    for (;;) {
      const quote = text.indexOf('"', from);
      if (quote < 0 || quote >= limit) {
        if (options.unclosed) return this.recover(start, limit);
        issue = "unclosed";
        return done(unescape(text.slice(start + 1, limit)), limit);
      }
      from = quote + 1;
      if (text[from] === '"') {
        from++;
        // "Garage "Le Relais"": after a lone quote, the last pair is a quote and the closing one.
        if (lone % 2 && this.stops(from))
          return done(unescape(text.slice(start + 1, from - 1)), from);
        continue;
      }
      const inner = () => unescape(text.slice(start + 1, quote));
      if (this.stops(from)) return done(inner(), from);
      const spaced = this.closesAfterSpaces(from);
      if (spaced >= 0) return done(inner() + text.slice(from, spaced), spaced);
      if (options.unclosed && this.opens(quote, start)) return this.recover(start, quote);
      issue = "undoubled";
      lone++;
      if (options.undoubled) continue;
      const end = this.bare(from);
      return done(inner() + text.slice(from, end), end);
    }
  }

  field(start: number): Field {
    if (this.text[start] === '"') return this.quoted(start);
    const end = this.bare(start);
    return { value: this.text.slice(start, end), end };
  }

  isSeparator(index: number) {
    return this.text.charCodeAt(index) === this.code;
  }
}

function eolAt(text: string, index: number): Eol {
  if (text[index] === "\n") return "\n";
  if (text[index] !== "\r") return "";
  return text[index + 1] === "\n" ? "\r\n" : "\r";
}

/** Physical line breaks between two positions. CRLF counts once. */
export function countLines(text: string, start: number, end: number) {
  let lines = 0;
  for (let i = start; i < end; i++) {
    const code = text.charCodeAt(i);
    if (code === LF || (code === CR && text.charCodeAt(i + 1) !== LF)) lines++;
  }
  return lines;
}

export function parse(
  text: string,
  separator: Separator,
  options: ParseOptions,
  start = 0,
  firstLine = 1,
): Parsed {
  const reader = new Reader(text, separator, options);
  const records: Record[] = [];
  const issues: QuoteIssue[] = [];
  const maximum = options.maxRecords ?? Infinity;
  let width = 0;
  let cells = 0;
  let line = firstLine;
  let i = start;
  while (i < text.length && records.length < maximum) {
    const from = i;
    const fields: string[] = [];
    for (;;) {
      const { value, end, issue } = reader.field(i);
      fields.push(value);
      if (issue) issues.push({ kind: issue, record: records.length });
      i = end;
      if (!reader.isSeparator(end)) break;
      i++;
    }
    const eol = eolAt(text, i);
    records.push({ line, fields, start: from, end: i, eol });
    i += eol.length;
    line += countLines(text, from, i);
    width = Math.max(width, fields.length);
    cells += fields.length;
    if (cells > limits.cells) throw new DoctorError("cells", [String(limits.cells)]);
  }
  return { records, issues, width };
}

/** An empty line, as opposed to a record made of one quoted empty field. */
export function isBlank(record: Record) {
  return record.start === record.end;
}
