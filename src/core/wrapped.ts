import type { Separator } from "./model";
import { isBlank, parse } from "./read/parse";
import { separators } from "./read/separator";

const breaks = /(\r\n|\r|\n)/;
// Empty cells may follow the closing quote when the damaged file was saved again.
const whole = /^"((?:[^"]|"")*)"[;,\t|]*$/;

function unwrap(line: string) {
  const content = whole.exec(line)?.[1];
  return content === undefined ? line : content.replaceAll('""', '"');
}

/** The heading names several columns, and nearly every line has the same number of cells. */
function isTable(text: string, separator: Separator) {
  if (!text.includes(separator)) return false;
  // "Durand, Paul" in a lone column of names: this comma belongs to the text.
  if (separator === "," && !/,(?! )/.test(text)) return false;
  const { records } = parse(text, separator, { unclosed: true, undoubled: true, maxRecords: 200 });
  const lines = records.filter((record) => !isBlank(record)).map(({ fields }) => fields);
  const names = lines[0]?.filter(Boolean) ?? [];
  if (names.length < 2 || lines.length < 2) return false;
  const widths = lines.map((fields) => fields.length);
  const [heading] = widths;
  return widths.filter((width) => width === heading).length >= widths.length * 0.9;
}

/**
 * Some programs put a whole line between quotes: "Nom;Ville" then reads as one cell. Returns the
 * text with these lines opened, or the same text when the file is not damaged that way.
 */
export function unwrapLines(text: string) {
  const parts = text.split(breaks);
  const lines = parts.filter((part, index) => index % 2 === 0 && part);
  // The heading alone may have been written correctly.
  const damaged = lines.slice(1).filter((line) => whole.test(line)).length;
  if (lines.length < 2 || damaged < (lines.length - 1) * 0.9) return text;
  const opened = parts.map((part, index) => (index % 2 ? part : unwrap(part))).join("");
  // "a;b"; is a correct line below Nom;Ville: its first cell holds a semicolon.
  if (separators.some((separator) => isTable(text, separator))) return text;
  return separators.some((separator) => isTable(opened, separator)) ? opened : text;
}
