import type { Separator } from "./model";
import { isBlank, parse } from "./read/parse";
import { separators } from "./read/separator";

const breaks = /(\r\n|\r|\n)/;
/** Lines that may come before the damaged ones: `sep=`, a title, a heading written correctly. */
const maxAbove = 20;

/** A cell of digits other than a year: "12 rue X,75001,Paris" is an address, not a heading. */
const bareNumber = /(?:^|[;,\t|])\s*(?!(?:19|20)\d\d\s*(?:$|[;,\t|]))\d+(?:\.\d+)?\s*(?:$|[;,\t|])/;

/** The content of a line written as one quoted cell, or null. */
function unwrap(line: string) {
  if (!line.startsWith('"')) return null;
  // Empty cells may follow the closing quote when the damaged file was saved again.
  let end = line.length;
  while (separators.some((separator) => separator === line[end - 1])) end--;
  if (end < 2 || line[end - 1] !== '"') return null;
  const content = line.slice(1, end - 1);
  return content.replaceAll('""', "").includes('"') ? null : content.replaceAll('""', '"');
}

/** The heading names enough columns, and nearly every line has the same number of cells. */
function isTable(lines: string[], separator: Separator, minimum: number) {
  const heading = lines[0] ?? "";
  if (!heading.includes(separator)) return false;
  // "Address (street, city)" is the name of one column: this comma belongs to the text.
  if (separator === "," && !/,(?! )/.test(heading)) return false;
  const options = { unclosed: true, undoubled: true, maxRecords: 200 };
  const { records } = parse(lines.slice(0, 200).join("\n"), separator, options);
  const rows = records.filter((record) => !isBlank(record)).map(({ fields }) => fields);
  const width = rows[0]?.length ?? 0;
  if ((rows[0]?.filter(Boolean).length ?? 0) < minimum || rows.length < 2) return false;
  return rows.filter((fields) => fields.length === width).length >= rows.length * 0.9;
}

const isAnyTable = (lines: string[], minimum = 2) =>
  separators.some((separator) => isTable(lines, separator, separator === "," ? minimum : 2));

/**
 * Some programs put a whole line between quotes: "Nom;Ville" then reads as one cell. Returns the
 * text with these lines opened, or the same text when the file is not damaged that way.
 */
export function unwrapLines(text: string) {
  const parts = text.split(breaks);
  const opened = parts.map((part, index) => (index % 2 ? null : unwrap(part)));
  const lines = parts.flatMap((part, index) =>
    index % 2 === 0 && part ? [{ part, content: opened[index] ?? null }] : [],
  );
  const first = lines.findIndex(({ content }) => content !== null);
  if (first < 0 || first > maxAbove) return text;
  // "a;b"; is a correct line below Nom;Ville: its first cell holds a semicolon.
  const original = lines.map(({ part }) => part);
  for (let start = 0; start <= first; start++) {
    if (isAnyTable(original.slice(start))) return text;
  }
  // The heading is the correct line just above the damaged ones, or the first of them.
  const read = lines.map((line) => line.content ?? line.part);
  const belowHeading = first > 0 && isAnyTable(read.slice(first - 1));
  // "Dupont,Jean" below Contact is a name: two columns are not enough when a line comes above.
  const isMarked = first === 0 || /^"?sep=/i.test(lines[0]?.part ?? "");
  const isHeading = isMarked || !bareNumber.test(read[first] ?? "");
  if (!belowHeading && !(isHeading && isAnyTable(read.slice(first), isMarked ? 2 : 3))) return text;
  return parts.map((part, index) => opened[index] ?? part).join("");
}
