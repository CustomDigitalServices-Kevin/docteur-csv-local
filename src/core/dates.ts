// Which short codes Excel turns into dates was measured in a French Excel, see docs/bench.md. The
// English month names follow the same rule in an English Excel.
const days = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
const months =
  "jan|janv|janvier|january|feb|february|févr?|février|mar|mars|march|apr|april|avr|avril|may|mai|" +
  "june?|juin|july?|juil|juillet|aug|august|août|sept?|septembre|september|oct|octobre|october|" +
  "nov|novembre|november|d[ée]c|décembre|december";
const named = new RegExp(
  `^(?:(?:${months})[-/ ]?(?:\\d{1,2}|\\d{4})|\\d{1,2}[-/ ]?(?:${months}))$`,
  "i",
);

/** "10-12", "1/2" or "MAR1": a size, a batch or a gene that Excel opens as a date or a time. */
export function looksLikeDate(text: string) {
  // "16:9" becomes 16:09. A real time has two digits for the minutes.
  if (/^(?:1?\d|2[0-3]):\d$/.test(text)) return true;
  // "1:2:3" becomes 01:02:03.
  if (/^\d{1,2}:(?:\d:\d{1,2}|\d\d:\d)$/.test(text)) return true;
  // A month and a year, or three single digits.
  if (/^(?:0?[1-9]|1[0-2])[-/](?:19|20)\d\d$/.test(text)) return true;
  if (/^[1-9]([-/])[1-9]\1\d$/.test(text)) return true;
  const pair = /^(\d{1,2})[-/](\d{1,2})$/.exec(text);
  if (!pair) return named.test(text);
  const first = Number(pair[1]);
  const second = Number(pair[2]);
  const dayMonth = first >= 1 && first <= (days[second - 1] ?? 0);
  const monthYear = first >= 1 && first <= 12 && second > 12;
  return dayMonth || monthYear;
}
