import type { LongAction, Record, Row, Separator, Settings } from "./model";
import { isBlank } from "./read/parse";
import { usualWidth } from "./shape";
import { repairCut } from "./split";

/** A record whose field count differs from the rest of the file. */
export interface Irregular {
  kind: "short" | "long";
  /** First and last record behind the output row: several once lines are joined. */
  record: number;
  last: number;
  /** Index of the output row. */
  row: number;
  joinable: boolean;
}

/**
 * A line break without quotes splits one record over several short lines. Returns the index of the
 * last piece when the pieces add up to exactly one full record, otherwise null.
 */
function joinEnd(records: Record[], start: number, width: number) {
  let total = records[start]?.fields.length ?? 0;
  for (let i = start + 1; i < records.length && i <= start + 20; i++) {
    const count = records[i]?.fields.length ?? 0;
    if (count >= width) return null;
    total += count - 1;
    if (total === width) return i;
    if (total > width) return null;
  }
  return null;
}

function join(records: Record[], start: number, end: number) {
  const fields: string[] = [];
  let glue = "";
  for (const record of records.slice(start, end + 1)) {
    const [first = "", ...rest] = record.fields;
    if (fields.length) fields.push((fields.pop() ?? "") + glue + first, ...rest);
    else fields.push(...record.fields);
    glue = record.eol;
  }
  return fields;
}

export interface Layout {
  /** Records above the table, left as they are. */
  top: number;
  /** Columns whose decimal comma was read as a separator. */
  cut: number[];
}

function shorten(
  fields: string[],
  width: number,
  action: LongAction,
  { separator, cut }: { separator: Separator; cut: number[] },
) {
  if (action === "keep") return fields;
  if (action === "decimals") return repairCut(fields, width, cut) ?? fields;
  if (action === "cut") return fields.slice(0, width);
  const surplus = fields.length - width;
  const at = Math.min(action.merge, width - 1);
  const merged = fields.slice(at, at + surplus + 1).join(separator);
  return [...fields.slice(0, at), merged, ...fields.slice(at + surplus + 1)];
}

export function repairRows(
  records: Record[],
  separator: Separator,
  settings: Settings,
  { top, cut }: Layout = { top: 0, cut: [] },
) {
  const width = usualWidth(records, top);
  const rows: Row[] = [];
  const irregular: Irregular[] = [];
  for (let i = 0; i < records.length; i++) {
    const record = records[i];
    if (!record) break;
    const { line, fields } = record;
    if (i < top || isBlank(record) || fields.length === width) {
      rows.push({ line, fields, eol: record.eol });
      continue;
    }
    if (fields.length > width) {
      const action = settings.longRows[line] ?? settings.long;
      irregular.push({ kind: "long", record: i, last: i, row: rows.length, joinable: false });
      const output = shorten(fields, width, action, { separator, cut });
      rows.push({ line, fields: output, eol: record.eol });
      continue;
    }
    const action = settings.shortRows[line] ?? settings.short;
    const end = joinEnd(records, i, width);
    const last = action === "join" && end !== null ? end : i;
    irregular.push({ kind: "short", record: i, last, row: rows.length, joinable: end !== null });
    let output = last > i ? join(records, i, last) : fields;
    if (action !== "keep" && output.length < width) {
      output = [...output, ...Array.from({ length: width - output.length }, () => "")];
    }
    rows.push({ line, fields: output, eol: records[last]?.eol ?? record.eol });
    i = last;
  }
  return { rows, width, irregular };
}
