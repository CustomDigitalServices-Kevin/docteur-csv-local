import type { Separator } from "../model";
import { isBlank, parse } from "./parse";

export const separators: readonly Separator[] = [";", ",", "\t", "|"];
// On a tie the comma comes last: it is the separator most often found inside values.
const preference: readonly Separator[] = [";", "\t", "|", ","];

/** The first line some programs write for Excel, such as `sep=;`. */
export function separatorLine(text: string) {
  const match = /^"?sep=([;,\t|])"?(\r\n|\n|\r|$)/i.exec(text);
  const separator = separators.find((item) => item === match?.[1]);
  return match && separator ? { separator, length: match[0].length } : null;
}

const occurrences = (text: string, part: string) => text.split(part).length - 1;

/** Quoted fields touch the real separator. */
function touchesQuotes(sample: string, separator: Separator) {
  return occurrences(sample, '"' + separator) + occurrences(sample, separator + '"');
}

/**
 * Votes of the records that hold the separator: a steady count and a heading with the same count
 * weigh more. Bad quotes count against a separator only when the quotes point to another one.
 */
function score(sample: string, separator: Separator, disputed: boolean) {
  if (!sample.includes(separator)) return 0;
  // "Durand, Paul" under a heading without any comma: this comma belongs to the text.
  const [title = ""] = sample.split(/[\r\n]/, 1);
  if (separator === "," && !title.includes(",") && !/,(?! )/.test(sample)) return 0;
  const options = { unclosed: true, undoubled: true, maxRecords: 50 };
  const { records, issues } = parse(sample, separator, options);
  const widths = records.filter((record) => !isBlank(record)).map(({ fields }) => fields.length);
  const frequencies = new Map<number, number>();
  for (const width of widths) {
    if (width > 1) frequencies.set(width, (frequencies.get(width) ?? 0) + 1);
  }
  const present = widths.filter((width) => width > 1).length;
  const steady = Math.max(0, ...frequencies.values());
  const heading = frequencies.get(widths[0] ?? 0) === steady ? steady : 0;
  return steady * 2 + present + heading - (disputed ? issues.length * 3 : 0);
}

/** A lone column of amounts: the commas are decimals, below a heading without any comma. */
function isAmountColumn(sample: string) {
  const [heading = "", ...lines] = sample.split(/[\r\n]+/).filter(Boolean);
  const amount = /^-?[\d \u00a0\u202f]+(?:,\d+)?$/u;
  // The sample may end in the middle of a line, after its comma.
  return !/[;,\t|]/.test(heading) && lines.every((line) => amount.test(line.replace(/,$/, "")));
}

/** Null when the text holds a single column. */
export function guessSeparator(text: string): Separator | null {
  const sample = text.slice(0, 65536);
  if (isAmountColumn(sample)) return null;
  const quotes = preference.map((separator) => touchesQuotes(sample, separator));
  let best: Separator | null = null;
  let highest = 0;
  preference.forEach((candidate, index) => {
    const disputed = Math.max(...quotes) > (quotes[index] ?? 0);
    const value = score(sample, candidate, disputed);
    if (value > highest) {
      best = candidate;
      highest = value;
    }
  });
  return best;
}
