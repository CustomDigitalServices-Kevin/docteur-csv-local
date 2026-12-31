import { looksLikeDate } from "./dates";
import { limits } from "./limits";
import type {
  Column,
  Decimal,
  IdentifierReason,
  NumberFormat,
  Row,
  Settings,
  Uncertain,
} from "./model";
import { canonical, readAmount, readNumber, significantDigits } from "./numbers";

const keywords = new Set(
  "code codes cp postal zip id ids iban siret siren ean gtin isbn ref reference sku tel telephone phone mobile fax".split(
    " ",
  ),
);

/** "Prix de référence" or "Mobile revenue" holds amounts, although it also names a code. */
const amounts = new Set(
  "prix montant montants cout couts tarif total totaux ca chiffre remise solde stock quantite qte marge tva ht ttc duree nb nombre price amount cost revenue sales discount balance quantity qty margin tax rate count".split(
    " ",
  ),
);

/** Codes that Excel alters when it opens a CSV, see docs/sources.md. */
export function damageReason(value: string): IdentifierReason | null {
  // Excel ignores the spaces around a number.
  const text = value.trim();
  // "01.11" or "00,5" is a code too: no number is written with a useless leading zero.
  if (/^[+-]?0\d+(?:[.,]\d+)?(?:\s?[€$£%])?$/.test(text)) return "leadingZero";
  if (/^\+\d+$/.test(text)) return "plusDigits";
  if (/^\d{12,}$/.test(text)) return "longDigits";
  if (/^\d+e[+-]?\d+$/i.test(text)) return "exponent";
  if (looksLikeDate(text)) return "date";
  return null;
}

/** "3,60052E+12": Excel already rounded this code before the file was saved. */
export function isRounded(text: string) {
  return /^\d(?:[.,]\d+)?e\+\d\d$/i.test(text);
}

function namesCode(name: string) {
  const plain = name.normalize("NFD").replace(/\p{M}/gu, "");
  const words = plain.replace(/([a-z\d])([A-Z])/g, "$1 $2").toLowerCase();
  const list = words.split(/[^a-z\d]+/);
  // "Code tarif" is a code, "Montant code promo" is an amount.
  if (/^codes?$/.test(list[0] ?? "")) return true;
  return list.some((word) => keywords.has(word)) && !list.some((word) => amounts.has(word));
}

interface Tally {
  filled: number;
  comma: number;
  point: number;
  integer: number;
  ambiguous: number;
  /** Cells with a decimal comma: "903.904.795" also reads as a French number, without one. */
  decimal: number;
  /** Cells such as "-" or "N/A", which stand for a missing number. */
  missing: number;
  reasons: Set<IdentifierReason>;
}

const isMissing = (text: string) =>
  /^(?:[\s\p{P}]*|#?n\/?[acdr]\.?|null|nan|none|#ref!|#value!|#valeur!|#div\/0!)$/iu.test(
    text.trim(),
  );

function tally(rows: Row[], width: number) {
  const columns = Array.from({ length: width }, (): Tally => ({
    filled: 0,
    comma: 0,
    point: 0,
    integer: 0,
    ambiguous: 0,
    decimal: 0,
    missing: 0,
    reasons: new Set(),
  }));
  for (const { fields } of rows) {
    for (let c = 0; c < fields.length; c++) {
      const text = fields[c];
      const column = columns[c];
      if (!text || !column) continue;
      column.filled++;
      const reason = isRounded(text) ? "rounded" : damageReason(text);
      if (reason) column.reasons.add(reason);
      const reading = readNumber(text);
      if (reading) column[reading]++;
      else if (isMissing(text)) column.missing++;
      if (reading === "comma" && text.includes(",")) column.decimal++;
    }
  }
  return columns;
}

/** Another column proves nothing: "1.234" can be a weight next to a price such as "12,50". */
function formatOf({ comma, point, integer, ambiguous }: Tally, uncertain: Uncertain) {
  // The user's choice also settles a column that mixes "12,50" and "0.5".
  if (comma && point) return ambiguous && uncertain !== "keep" ? uncertain : "both";
  if (comma) return "comma";
  if (point) return "point";
  if (ambiguous) return uncertain === "keep" ? "ambiguous" : uncertain;
  return integer ? "integer" : "none";
}

/** Plain digits with a point, or null when the cell is no number or its reading is unknown. */
export function resolve(text: string, format: NumberFormat) {
  const reading = readNumber(text);
  if (reading === null) return null;
  if (reading === "integer") return canonical(text, "comma");
  if (reading !== "ambiguous") return canonical(text, reading);
  if (format === "comma" || format === "point") return canonical(text, format);
  if (format !== "thousands" && format !== "fraction") return null;
  // The text holds one mark, a comma or a point. Its role was chosen by the user.
  return canonical(text, text.includes(",") === (format === "fraction") ? "comma" : "point");
}

/** The number to write in the workbook, or null when the cell must stay text. */
export function exactNumber(text: string, format: NumberFormat) {
  const digits = resolve(text, format);
  if (digits === null || significantDigits(digits) > limits.precision) return null;
  const value = Number(readAmount(text)?.unit === "%" ? digits + "e-2" : digits);
  return Number.isFinite(value) ? value : null;
}

/** "2024" or "janv-24": the heading of a period, or a plain value. */
const isPeriod = (text = "") => /^(?:19|20)\d\d$/.test(text) || looksLikeDate(text);

/** A heading holds text, or periods above other values. The user can override this guess. */
export function guessHeader(rows: Row[]) {
  const first = rows[0]?.fields ?? [];
  const below = rows.slice(1, 50);
  const isValue = (text: string, c: number) => {
    if (isPeriod(text)) {
      return below.every(({ fields }) => !fields[c] || isPeriod(fields[c]));
    }
    return readNumber(text) !== null || damageReason(text) !== null;
  };
  return rows.length > 1 && first.some((text) => text && !isPeriod(text)) && !first.some(isValue);
}

/** `top` counts the rows above the table: they are left out of the description. */
export function describeColumns(
  rows: Row[],
  header: boolean,
  { types, uncertain }: Pick<Settings, "types" | "uncertain">,
  top = 0,
) {
  const data = rows.slice(top + Number(header));
  const width = rows.reduce((most, { fields }) => Math.max(most, fields.length), 0);
  const tallies = tally(data, width);
  const columns = tallies.map((entry, index): Column => {
    const name = (header && rows[top]?.fields[index]) || "";
    const reasons = Array.from(entry.reasons);
    // "12.10" below SKU is a code as much as "1210" is. A decimal comma tells an amount.
    const { integer, comma, point, ambiguous, decimal } = entry;
    const hasCodes = integer > 0 || (comma + point + ambiguous > 0 && !decimal);
    if (hasCodes && namesCode(name)) reasons.push("header");
    const identifier = types[index] ? types[index] === "text" : reasons.length > 0;
    const numbers = formatOf(entry, uncertain);
    return { name, reasons, numbers, identifier, type: "text", textCells: 0 };
  });
  for (const { fields } of data) {
    fields.forEach((text, c) => {
      const column = columns[c];
      if (column && text && exactNumber(text, column.numbers) === null) column.textCells++;
    });
  }
  columns.forEach((column, c) => {
    const { filled = 0, missing = 0 } = tallies[c] ?? {};
    // The missing values stay text, cell by cell. Any other word keeps the column as text.
    const numeric = filled > missing && column.textCells === missing && !column.identifier;
    column.type = types[c] ?? (numeric ? "number" : "text");
  });
  return columns;
}

/** Rewrite the decimal mark and drop the group marks, except in identifier columns. */
export function convertDecimals(
  rows: Row[],
  columns: Column[],
  header: boolean,
  target: Decimal,
  top = 0,
) {
  const converted: { line: number; before: string; after: string }[] = [];
  let count = 0;
  const output = rows.map((row, index) => {
    if (index < top + Number(header)) return row;
    let fields = row.fields;
    row.fields.forEach((text, c) => {
      const column = columns[c];
      if (!text || !column || column.identifier) return;
      const digits = resolve(text, column.numbers);
      if (digits === null) return;
      const { before = "", after: end = "" } = readAmount(text) ?? {};
      const after = before + (target === "comma" ? digits.replace(".", ",") : digits) + end;
      if (after === text) return;
      if (fields === row.fields) fields = [...row.fields];
      fields[c] = after;
      count++;
      if (converted.length < 3) converted.push({ line: row.line, before: text, after });
    });
    return fields === row.fields ? row : { ...row, fields };
  });
  return { rows: output, count, examples: converted };
}
