import type { Decimal } from "./model";

// Groups of three digits share one mark. A group never starts with zero: "0,123" is a decimal.
const shapes = {
  comma: /^(?:\d+|[1-9]\d{0,2}(?:([ .\u00a0\u202f'])\d{3})(?:\1\d{3})*)(?:,\d+)?$/u,
  point: /^(?:\d+|[1-9]\d{0,2}(?:([ ,\u00a0\u202f'])\d{3})(?:\1\d{3})*)(?:\.\d+)?$/u,
};

export type Unit = "€" | "$" | "£" | "%";

export interface Amount {
  /** Text around the number: spaces and unit. */
  before: string;
  after: string;
  negative: boolean;
  /** Digits and marks, without any sign. */
  digits: string;
  unit: Unit | null;
}

const units: readonly Unit[] = ["€", "$", "£", "%"];
const amount =
  /^(\s*(?:([$€£])\s?)?)([+-]?)(\d[\d.,' \u00a0\u202f]*(?<=\d))(-?)((?:\s?([$€£%]))?\s*)$/u;

/** "192.168.100.200" also reads as a number with groups of three digits. */
function isAddress(text: string) {
  const parts = text.split(".");
  return parts.length === 4 && parts.every((part) => /^\d{1,3}$/.test(part) && Number(part) < 256);
}

/** Split "1 234,50 €" or "1.234,56-", or null when the text is no amount. */
export function readAmount(text: string): Amount | null {
  const match = amount.exec(text);
  if (!match) return null;
  const [, before = "", first, sign = "", digits = "", last = "", after = "", second] = match;
  const marked = /[.,]\d/.test(digits);
  // "+33" is a phone prefix and "12-" may be a code: these signs need a decimal or a group mark.
  if ((sign === "+" || last) && !marked) return null;
  if ((sign && last) || (first && second) || isAddress(digits)) return null;
  const unit = units.find((item) => item === (first ?? second)) ?? null;
  return { before, after, negative: sign === "-" || last === "-", digits, unit };
}

function plain({ digits, negative }: Amount, decimal: Decimal) {
  if (!shapes[decimal].test(digits)) return null;
  const value =
    decimal === "comma"
      ? digits.replace(/[ .\u00a0\u202f']/gu, "").replace(",", ".")
      : digits.replace(/[ ,\u00a0\u202f']/gu, "");
  return (negative ? "-" : "") + value;
}

/** Canonical digits with a point as decimal mark, or null if the text is no number. */
export function canonical(text: string, decimal: Decimal) {
  const parts = readAmount(text);
  return parts && plain(parts, decimal);
}

export type Reading = Decimal | "integer" | "ambiguous" | null;

/** "1,234" is 1.234 in French and 1234 in English: only the context can tell. */
export function readNumber(text: string): Reading {
  const parts = readAmount(text);
  if (!parts) return null;
  const comma = plain(parts, "comma");
  const point = plain(parts, "point");
  if (comma === null) return point === null ? null : "point";
  if (point === null) return "comma";
  return comma === point ? "integer" : "ambiguous";
}

export function significantDigits(value: string) {
  const digits = value.replace(/[-.]/g, "").replace(/^0+/, "");
  // Trailing zeros carry no information in a number.
  return digits.replace(/0+$/, "").length;
}

/** How Excel shows a code typed in a General cell: no leading zero, an exponent from 12 digits. */
export function excelReading(text: string) {
  const digits = text
    .trim()
    .replace(/^\+/, "")
    .replace(/^(-?)0+(?=\d)/, "$1");
  const long = digits.length >= 12 && !/[.,]/.test(digits);
  return long || /^\d+e[+-]?\d+$/i.test(digits)
    ? Number(digits)
        .toExponential(2)
        .replace(/e\+?(-?)(\d)$/, "E+$10$2")
        .replace("+-", "-")
        .replace("e", "E")
    : digits;
}
