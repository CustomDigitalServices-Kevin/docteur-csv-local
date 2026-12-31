import type { Record } from "./model";

export interface Cut {
  /** Columns whose decimal comma was read as a separator. */
  columns: number[];
  /** Every amount of the file has two decimals. */
  cents: boolean;
}

const isCut = (fields: string[], index: number, cents: boolean) =>
  /^\s*[+-]?\d+$/.test(fields[index] ?? "") &&
  (cents ? /^\d\d$/ : /^\d+$/).test(fields[index + 1] ?? "");

/** Glue the cells back for these target columns, or null when a line does not fit. */
function rejoin(fields: string[], columns: number[], cents: boolean) {
  const output: string[] = [];
  let i = 0;
  while (i < fields.length) {
    if (columns.includes(output.length)) {
      if (!isCut(fields, i, cents)) return null;
      output.push((fields[i] ?? "") + "," + (fields[i + 1] ?? ""));
      i += 2;
    } else output.push(fields[i++] ?? "");
  }
  return output;
}

function* choices(width: number, size: number, from = 0): Generator<number[]> {
  if (size === 0) yield [];
  for (let first = from; first <= width - size && size > 0; first++) {
    for (const rest of choices(width, size - 1, first + 1)) yield [first, ...rest];
  }
}

/** A line may hold whole amounts too: only the columns that fit are glued, if there is one way. */
export function repairCut(fields: string[], width: number, { columns, cents }: Cut) {
  const found: string[][] = [];
  for (const picked of choices(columns.length, fields.length - width)) {
    const output = rejoin(
      fields,
      picked.map((index) => columns[index] ?? -1),
      cents,
    );
    if (output) found.push(output);
  }
  return found.length === 1 ? found[0] : undefined;
}

const maxSurplus = 3;
const maxWidth = 30;

/**
 * The columns whose decimal comma was read as a separator. Empty when no set of columns, or more
 * than one, explains every line that is too long: guessing would move amounts.
 */
export function cutColumns(records: Record[], width: number): Cut {
  const none = { columns: [], cents: false };
  const long = records.filter(({ fields }) => fields.length > width).map(({ fields }) => fields);
  const surplus = Math.max(0, ...new Set(long.map((fields) => fields.length - width)));
  if (!surplus || surplus > maxSurplus || width > maxWidth) return none;
  const full = long.filter((fields) => fields.length === width + surplus);
  let found: number[] = [];
  for (const columns of choices(width, surplus)) {
    if (!full.every((fields) => rejoin(fields, columns, false))) continue;
    if (found.length) return none;
    found = columns;
  }
  const cents = full.every((fields) => rejoin(fields, found, true));
  return found.length ? { columns: found, cents } : none;
}
