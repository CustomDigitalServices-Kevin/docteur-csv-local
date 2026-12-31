import type { Record } from "./model";
import { readNumber } from "./numbers";
import { isBlank } from "./read/parse";

const filled = ({ fields }: Record) => fields.filter((text) => text.trim()).length;

const isYear = (text: string) => /^(?:19|20)\d\d$/.test(text);

/** Every cell holds a name, or a year next to a name: a heading, not a line of data. */
function isHeading({ fields }: Record) {
  const isName = (text: string) => text.trim() !== "" && readNumber(text) === null;
  // The column of row numbers often has no name.
  const isEmptyFirst = (text: string, index: number) => index === 0 && !text.trim();
  return (
    fields.some(isName) &&
    fields.every((text, index) => isName(text) || isYear(text) || isEmptyFirst(text, index))
  );
}

/** The most frequent field count. The first record wins a tie. */
function frequentWidth(records: Record[]) {
  const counts = new Map<number, number>();
  for (const { fields } of records) counts.set(fields.length, (counts.get(fields.length) ?? 0) + 1);
  let width = 1;
  let best = 0;
  // A Map keeps the insertion order, so the first count seen stays on equality.
  for (const [candidate, count] of counts) {
    if (count > best) {
      width = candidate;
      best = count;
    }
  }
  return width;
}

/**
 * Number of columns of the table. "Nom,Prix,Ville" above lines such as "A,12,50,Lyon" means that a
 * decimal comma cut a cell in two: the heading is right, although most lines disagree with it.
 */
export function usualWidth(all: Record[], top = 0) {
  const records = all.slice(top).filter((record) => !isBlank(record));
  const width = frequentWidth(records);
  const [heading, ...lines] = records;
  if (!heading || heading.fields.length < 2 || heading.fields.length >= width) return width;
  const wide = lines.filter(({ fields }) => fields.length === width);
  // A separator at the end of each line only adds an empty column.
  const extra = wide.filter(({ fields }) => fields[width - 1]?.trim()).length;
  return isHeading(heading) && extra > wide.length / 2 ? heading.fields.length : width;
}

const maxTop = 20;

/** With two columns, "Nom;Montant" is a heading when numbers fill one of its columns. */
function isAboveNumbers(lines: Record[], width: number) {
  const rows = lines.filter((record) => !isBlank(record));
  return Array.from({ length: width }, (_, index) => index).some((index) => {
    const numbers = rows.filter(({ fields }) => readNumber(fields[index] ?? "") !== null);
    return numbers.length > 0 && numbers.length >= rows.length * 0.8;
  });
}

/** Lines written above the table, such as "Export du 12/03/2025": how many records they take. */
export function countTop(records: Record[]) {
  const width = frequentWidth(records.filter((record) => !isBlank(record)));
  if (width < 2) return 0;
  const index = records
    .slice(0, maxTop + 1)
    .findIndex((record) => record.fields.length === width && isHeading(record));
  if (index < 1 || (width === 2 && !isAboveNumbers(records.slice(index + 1), width))) return 0;
  const above = records.slice(0, index);
  const sparse = above.every((record) => filled(record) <= width / 2);
  return sparse && above.some(filled) ? index : 0;
}
