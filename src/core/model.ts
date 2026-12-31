export type Encoding = "utf-8" | "windows-1252" | "cp850" | "macintosh" | "utf-16le" | "utf-16be";
export type Separator = ";" | "," | "\t" | "|";
export type Decimal = "comma" | "point";
export type Eol = "\r\n" | "\n" | "\r" | "";

export type ErrorCode =
  | "empty"
  | "size"
  | "workbook"
  | "binary"
  | "encoding"
  | "cells"
  | "dimensions"
  | "longCells"
  | "memory"
  | "changed"
  | "worker"
  | "internal";

export class DoctorError extends Error {
  constructor(
    readonly code: ErrorCode,
    readonly details: string[] = [],
  ) {
    super(code);
    this.name = "DoctorError";
  }
}

/** One record of the file. `line` is the physical line where it starts, counted from 1. */
export interface Record {
  line: number;
  fields: string[];
  start: number;
  end: number;
  eol: Eol;
}

export type QuoteKind = "unclosed" | "undoubled";
export interface QuoteIssue {
  kind: QuoteKind;
  record: number;
}

export type ShortAction = "pad" | "join" | "keep";
/** `merge` glues the surplus fields into the column of that index. */
/** `decimals` glues back the amounts cut in two by their decimal comma. */
export type LongAction = "keep" | "cut" | "decimals" | { merge: number };
export type ColumnType = "text" | "number";

export interface Settings {
  encoding: Encoding | null;
  separator: Separator | null;
  header: boolean | null;
  mojibake: boolean;
  sepLine: boolean;
  /** Open the lines written as one quoted cell. */
  /** Null: open the quoted lines only when the file leaves no doubt. */
  wrapped: boolean | null;
  /** Drop the lines written above the table. */
  removeTop: boolean;
  unclosed: boolean;
  undoubled: boolean;
  lineEndings: boolean;
  decimal: Decimal | "keep";
  /** How to read "1,234" when its column does not tell. */
  uncertain: Uncertain;
  short: ShortAction;
  long: LongAction;
  /** Choices for single rows, keyed by physical line. */
  shortRows: { [line: number]: ShortAction };
  longRows: { [line: number]: LongAction };
  /** Choices for the workbook, keyed by column index. */
  types: { [column: number]: ColumnType };
}

export const defaultSettings: Settings = {
  encoding: null,
  separator: null,
  header: null,
  mojibake: false,
  sepLine: true,
  wrapped: null,
  removeTop: false,
  unclosed: true,
  undoubled: true,
  lineEndings: true,
  decimal: "keep",
  uncertain: "keep",
  short: "pad",
  long: "keep",
  shortRows: {},
  longRows: {},
  types: {},
};

/** Choices tied to a line or a column no longer apply once the file is read differently. */
export function changeSettings(old: Settings, changes: Partial<Settings>): Settings {
  const next = { ...old, ...changes };
  const reread = (
    ["encoding", "separator", "sepLine", "wrapped", "removeTop", "unclosed", "undoubled"] as const
  ).some((key) => old[key] !== next[key]);
  if (!reread) return next;
  return { ...next, shortRows: {}, longRows: {}, types: {}, long: "keep" };
}

export interface Example {
  line: number;
  before: string;
  after: string;
  /** Excel turns the text into a date or a time. */
  date?: true;
}

export interface Finding {
  count: number;
  examples: Example[];
}

export type IdentifierReason =
  "leadingZero" | "plusDigits" | "longDigits" | "exponent" | "date" | "rounded" | "header";
/** `thousands` and `fraction` are the two readings of "1,234" that the user can choose. */
export type Uncertain = "keep" | "thousands" | "fraction";
export type NumberFormat =
  Decimal | "both" | "integer" | "ambiguous" | "thousands" | "fraction" | "none";

export interface Column {
  name: string;
  reasons: IdentifierReason[];
  numbers: NumberFormat;
  /** Codes to leave exactly as written. */
  identifier: boolean;
  type: ColumnType;
  /** Cells that stay text in a number column. */
  textCells: number;
}

export interface Row {
  line: number;
  fields: string[];
  eol: Eol;
}
