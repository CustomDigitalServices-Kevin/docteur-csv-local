import { type Analysis, analyze } from "../core/analyze";
import { excerpt } from "../core/evidence";
import { protectedCells, csvLine, exportCsv } from "../core/export/csv";
import { exportXlsx } from "../core/export/xlsx";
import { limits } from "../core/limits";
import { defaultSettings, DoctorError, type Settings } from "../core/model";
import { decode, type Decoded } from "../core/read/decode";
import {
  type IrregularItem,
  type IrregularPage,
  irregularPageSize,
  previewRows,
  type Report,
  type Request,
  type Response,
  shownColumns,
} from "./protocol";

type Reply = Response extends infer R ? (R extends { id: number } ? Omit<R, "id"> : never) : never;
type Export = Extract<Request, { type: "export" }>;

const mime = {
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  csv: "text/csv;charset=utf-8",
};

function irregularPage(analysis: Analysis, settings: Settings, page: number): IrregularPage {
  const start = page * irregularPageSize;
  const items = analysis.irregular
    .slice(start, start + irregularPageSize)
    .flatMap(({ kind, record: index, last, row, joinable }): IrregularItem[] => {
      const record = analysis.records[index];
      const end = analysis.records[last]?.end;
      const output = analysis.rows[row];
      if (!record || end === undefined || !output) return [];
      const base = {
        line: record.line,
        fields: record.fields.length,
        raw: excerpt(analysis.text.slice(record.start, end), 0, 300),
        after: excerpt(csvLine(output.fields, analysis.separator), 0, 300),
      };
      return kind === "short"
        ? [{ ...base, kind, joinable, action: settings.shortRows[record.line] ?? settings.short }]
        : [{ ...base, kind, action: settings.longRows[record.line] ?? settings.long }];
    });
  return { page, items };
}

function countUndecided({ irregular, records, rows, width }: Analysis, settings: Settings) {
  const { short, long, shortRows, longRows } = settings;
  return irregular.filter(({ kind, record, row }) => {
    const line = records[record]?.line ?? 0;
    if (kind === "short") return !shortRows[line] && short === defaultSettings.short;
    // The decimals of this line could be glued in several ways, or in none.
    if ((longRows[line] ?? long) === "decimals") return rows[row]?.fields.length !== width;
    return !longRows[line] && long === defaultSettings.long;
  }).length;
}

function report(size: number, decoded: Decoded, analysis: Analysis, settings: Settings): Report {
  const { separator, separated, sepLine, width, top, cut, header, findings, columns } = analysis;
  const { recordEols, innerEols, numberCells, irregular, records, rows, text } = analysis;
  const { unwraps } = analysis;
  const first = records.find(({ fields }) => fields.length === width) ?? records[0];
  const formulas = protectedCells(rows);
  const short = irregular.filter(({ kind }) => kind === "short").length;
  return {
    settings,
    size,
    unwraps,
    encoding: decoded.encoding,
    bom: decoded.bom,
    fallback: decoded.fallback,
    invalidLine: decoded.invalidLine ?? null,
    ...{ separator, separated, sepLine, width, top, cut, header, findings },
    ...{ recordEols, innerEols, numberCells, short, long: irregular.length - short },
    columns: columns.slice(0, shownColumns),
    columnCount: columns.length,
    rowCount: rows.length,
    joined: records.length - rows.length,
    joinable: irregular.filter(({ joinable }) => joinable).length,
    undecided: countUndecided(analysis, settings),
    irregular: irregularPage(analysis, settings, 0),
    firstLine: {
      before: first ? excerpt(text.slice(first.start, first.end), 0, 160) : "",
      after: (first?.fields ?? []).slice(0, 12).map((field) => excerpt(field, 0, 40)),
    },
    preview: rows.slice(0, previewRows).map(({ line, fields }) => ({
      line,
      fields: fields.slice(0, shownColumns).map((field) => excerpt(field, 0, 200)),
    })),
    protectedCells: {
      count: formulas.count,
      examples: formulas.examples.map(({ line, before, after }) => ({
        line,
        before: excerpt(before),
        after: excerpt(after),
      })),
    },
  };
}

function failure(error: unknown): Reply {
  if (error instanceof DoctorError) {
    return { type: "error", code: error.code, details: error.details.slice(0, 20) };
  }
  console.error(error);
  if (error instanceof RangeError) return { type: "error", code: "memory", details: [] };
  const unreadable =
    error instanceof DOMException && ["NotFoundError", "NotReadableError"].includes(error.name);
  return { type: "error", code: unreadable ? "changed" : "internal", details: [] };
}

interface Current {
  analysis: Analysis;
  settings: Settings;
}

function save(name: string, { analysis, settings }: Current, { output, suffix }: Export): Reply {
  const { rows, source, columns, header, top } = analysis;
  const part =
    output.format === "csv"
      ? exportCsv(rows, { ...output, normalize: settings.lineEndings })
      : exportXlsx({ rows, source, columns, header, top, sheet: output.sheet });
  const data = new Blob([part], { type: mime[output.format] });
  const stem = name.replace(/\.[^.]+$/, "");
  return { type: "download", name: stem + suffix + "." + output.format, data };
}

/** State of one open file. Requests are handled one after the other. */
export function createSession(reply: (response: Response) => void) {
  let name = "";
  let bytes = new Uint8Array();
  let decoded: { forced: Settings["encoding"]; result: Decoded } | null = null;
  let current: Current | null = null;

  function diagnose(settings: Settings): Reply {
    current = null;
    if (decoded?.forced !== settings.encoding) decoded = null;
    decoded ??= { forced: settings.encoding, result: decode(bytes, settings.encoding) };
    const analysis = analyze(decoded.result, settings);
    current = { analysis, settings };
    return { type: "report", report: report(bytes.length, decoded.result, analysis, settings) };
  }

  async function handle(request: Request): Promise<Reply> {
    if (request.type === "open") {
      name = request.file.name;
      bytes = new Uint8Array();
      decoded = null;
      current = null;
      const { size } = request.file;
      if (size > limits.size) throw new DoctorError("size", [String(size)]);
      bytes = new Uint8Array(await request.file.arrayBuffer());
      return diagnose(request.settings);
    }
    if (request.type === "diagnose") return diagnose(request.settings);
    if (!current) throw new DoctorError("empty");
    if (request.type === "export") return save(name, current, request);
    const { analysis, settings } = current;
    return { type: "irregular", irregular: irregularPage(analysis, settings, request.page) };
  }

  let queue = Promise.resolve();
  return (request: Request) => {
    queue = queue.then(async () => {
      const answer = await handle(request).catch(failure);
      reply({ ...answer, id: request.id });
    });
    return queue;
  };
}
