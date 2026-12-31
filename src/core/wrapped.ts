import type { Separator } from "./model";
import { isBlank, parse } from "./read/parse";
import { separators } from "./read/separator";

const breaks = /(\r\n|\r|\n)/;
/** Lines that may come before the damaged ones: `sep=`, a title, a heading written correctly. */
const maxAbove = 20;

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
function isTable(lines: string[], separator: Separator, minimum = 2) {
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

const isAnyTable = (lines: string[]) => separators.some((separator) => isTable(lines, separator));

/** A title such as "Export du 12/03/2025": at most one cell is filled. */
const isTitle = (line: string) =>
  line.split(/[;\t|]|,(?! )/).filter((text) => text.trim()).length < 2;

/** How the lines read once opened, from their heading: a table for sure, perhaps, or not at all. */
function judge(lines: string[], first: number): "sure" | "perhaps" | "no" {
  // A correct heading just above the damaged lines.
  if (first > 0 && isAnyTable(lines.slice(first - 1))) return "sure";
  let start = first;
  while (start < Math.min(lines.length, first + maxAbove) && isTitle(lines[start] ?? "")) start++;
  const table = lines.slice(start);
  if (!isAnyTable(table)) {
    // A line such as "Company;ACME" may come before the headings.
    const isBelow = [1, 2, 3, 4].some((skipped) => {
      const rest = table.slice(skipped);
      return rest.length > 2 && separators.some((mark) => isTable(rest, mark, 3));
    });
    return isBelow ? "perhaps" : "no";
  }
  if (lines.slice(0, start).every((line) => /^sep=/i.test(line))) return "sure";
  // Below another line, "Dupont,Jean" or "red;blue" can also be the values of a single column.
  const isWide = separators.some((mark) => mark !== "," && isTable(table, mark, 3));
  return isWide ? "sure" : "perhaps";
}

export interface Unwrapped {
  text: string;
  /** False when the lines may also be the values of a single column: the user decides. */
  sure: boolean;
}

/**
 * Some programs put a whole line between quotes: "Nom;Ville" then reads as one cell. Returns the
 * text with these lines opened, or the same text when the file is not damaged that way.
 */
export function unwrapLines(text: string): Unwrapped {
  const same = { text, sure: false };
  const parts = text.split(breaks);
  const opened = parts.map((part, index) => (index % 2 ? null : unwrap(part)));
  const lines = parts.flatMap((part, index) =>
    index % 2 === 0 && part ? [{ part, content: opened[index] ?? null }] : [],
  );
  const first = lines.findIndex(({ content }) => content !== null);
  if (first < 0 || first > maxAbove) return same;
  // "a;b"; is a correct line below Nom;Ville: its first cell holds a semicolon.
  const original = lines.map(({ part }) => part);
  for (let start = 0; start <= first; start++) {
    if (isAnyTable(original.slice(start))) return same;
  }
  const verdict = judge(
    lines.map(({ part, content }) => content ?? part),
    first,
  );
  if (verdict === "no") return same;
  const joined = parts.map((part, index) => opened[index] ?? part).join("");
  return { text: joined, sure: verdict === "sure" };
}
