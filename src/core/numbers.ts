import type { Decimal } from "./model";

// Groups of three digits share one mark. A group never starts with zero: "0,123" is a decimal.
const shapes = {
  comma: /^-?(?:\d+|[1-9]\d{0,2}(?:([ .\u00a0\u202f'])\d{3})(?:\1\d{3})*)(?:,\d+)?$/u,
  point: /^-?(?:\d+|[1-9]\d{0,2}(?:([ ,\u00a0\u202f'])\d{3})(?:\1\d{3})*)(?:\.\d+)?$/u,
};

/** Canonical digits with a point as decimal mark, or null if the text is no number. */
export function canonical(text: string, decimal: Decimal) {
  if (!shapes[decimal].test(text)) return null;
  return decimal === "comma"
    ? text.replace(/[ .\u00a0\u202f']/gu, "").replace(",", ".")
    : text.replace(/[ ,\u00a0\u202f']/gu, "");
}

export type Reading = Decimal | "integer" | "ambiguous" | null;

/** "1,234" is 1.234 in French and 1234 in English: only the context can tell. */
export function readNumber(text: string): Reading {
  const comma = canonical(text, "comma");
  const point = canonical(text, "point");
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
  const digits = text.replace(/^\+/, "").replace(/^(-?)0+(?=\d)/, "$1");
  return digits.length < 12 || /[.,]/.test(digits)
    ? digits
    : Number(digits).toExponential(2).replace("e", "E");
}
