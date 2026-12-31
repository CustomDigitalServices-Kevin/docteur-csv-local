import * as XLSX from "xlsx";
import { exactNumber, resolve } from "../columns";
import { limits } from "../limits";
import { type Column, DoctorError, type NumberFormat, type Row } from "../model";
import { readAmount } from "../numbers";

// Even a missing final underscore can be supplied by an adjacent encoded carriage return.
const escape = (text: string) => text.replace(/_(?=x[0-9a-f]{4})/gi, "_x005F_");

/** Text cells carry the Text format, so that Excel keeps a code as text when it is edited. */
function textCell(text: string): XLSX.CellObject {
  return { t: "s", v: escape(text), z: "@" };
}

/** The unit stays visible, on the side where it was written. */
function numberCell(text: string, value: number, format: NumberFormat): XLSX.CellObject {
  const parts = readAmount(text);
  const unit = parts?.unit;
  const plain = resolve(text, format) ?? "";
  // Excel offers 30 decimals at most.
  const decimals = Math.min(plain.split(".")[1]?.length ?? 0, 30);
  const digits = decimals ? "0." + "0".repeat(decimals) : "0";
  // Without this format, 8471.30 would lose its last zero on screen.
  if (!unit) return /\.\d*0$/.test(plain) ? { t: "n", v: value, z: digits } : { t: "n", v: value };
  if (unit === "%") return { t: "n", v: value, z: digits + "%" };
  const amount = "#,##" + digits;
  const first = parts.before.includes(unit);
  return { t: "n", v: value, z: first ? `"${unit}"${amount}` : `${amount}\\ "${unit}"` };
}

export interface WorkbookInput {
  rows: Row[];
  /** Rows before the decimal conversion: the numbers are read from them. */
  source: Row[];
  columns: Column[];
  header: boolean;
  /** Rows above the table. */
  top?: number;
  sheet: string;
}

function checkSize({ rows, columns }: WorkbookInput) {
  if (rows.length > limits.rows || columns.length > limits.columns) {
    throw new DoctorError("dimensions", [String(rows.length), String(columns.length)]);
  }
  const long: string[] = [];
  rows.forEach(({ fields }, r) => {
    fields.forEach((text, c) => {
      if (escape(text).length > limits.characters) long.push(XLSX.utils.encode_cell({ r, c }));
    });
  });
  if (long.length) throw new DoctorError("longCells", long);
}

export function exportXlsx(input: WorkbookInput): ArrayBuffer {
  checkSize(input);
  const { rows, source, columns, header, top = 0 } = input;
  const start = top + Number(header);
  const cells = (r: number) =>
    (rows[r]?.fields ?? []).map((text, c): XLSX.CellObject | null => {
      if (!text) return null;
      const column = columns[c];
      if (column?.type === "number" && r >= start) {
        const original = source[r]?.fields[c] ?? "";
        const value = exactNumber(original, column.numbers);
        if (value !== null) return numberCell(original, value, column.numbers);
      }
      return textCell(text);
    });
  const sheet = XLSX.utils.sheet_new({ dense: true });
  // Batches bound the number of temporary row arrays.
  for (let origin = 0; origin < rows.length; origin += 1024) {
    const length = Math.min(1024, rows.length - origin);
    const batch = Array.from({ length }, (_, index) => cells(origin + index));
    XLSX.utils.sheet_add_aoa(sheet, batch, { origin });
  }
  const book = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(book, sheet, input.sheet);
  Object.assign(book, { SSF: { 0: "General", 49: "@" } });
  return XLSX.write(book, {
    type: "array",
    bookType: "xlsx",
    bookSST: true,
    compression: true,
  }) as ArrayBuffer;
}
