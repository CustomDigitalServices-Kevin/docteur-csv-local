import type { Analysis } from "../core/analyze";
import type {
  Encoding,
  ErrorCode,
  Finding,
  LongAction,
  Separator,
  Settings,
  ShortAction,
} from "../core/model";

export const irregularPageSize = 10;
export const previewRows = 20;
export const shownColumns = 100;

export interface CsvRequest {
  format: "csv";
  separator: Separator;
  protect: boolean;
}
export interface XlsxRequest {
  format: "xlsx";
  sheet: string;
}

export type Request = { id: number } & (
  | { type: "open"; file: File; settings: Settings }
  | { type: "diagnose"; settings: Settings }
  | { type: "irregular"; page: number }
  | { type: "export"; suffix: string; output: CsvRequest | XlsxRequest }
);

interface IrregularBase {
  line: number;
  fields: number;
  raw: string;
  /** The row as the exported CSV writes it. */
  after: string;
}
export type IrregularItem = IrregularBase &
  (
    { kind: "short"; action: ShortAction; joinable: boolean } | { kind: "long"; action: LongAction }
  );

export interface IrregularPage {
  page: number;
  items: IrregularItem[];
}

export interface Report extends Pick<
  Analysis,
  | "separator"
  | "separated"
  | "sepLine"
  | "width"
  | "top"
  | "cut"
  | "header"
  | "columns"
  | "findings"
  | "recordEols"
  | "innerEols"
  | "numberCells"
> {
  settings: Settings;
  unwraps: boolean;
  size: number;
  encoding: Encoding;
  bom: boolean;
  fallback: boolean;
  invalidLine: number | null;
  columnCount: number;
  rowCount: number;
  /** Records absorbed by a joined row: each adds a line break inside a cell. */
  joined: number;
  short: number;
  long: number;
  joinable: number;
  /** Irregular rows still on the default action, without a choice from the user. */
  undecided: number;
  irregular: IrregularPage;
  firstLine: { before: string; after: string[] };
  preview: { line: number; fields: string[] }[];
  protectedCells: Finding;
}

export type Response = { id: number } & (
  | { type: "report"; report: Report }
  | { type: "irregular"; irregular: IrregularPage }
  | { type: "download"; name: string; data: Blob }
  | { type: "error"; code: ErrorCode; details: string[] }
);
