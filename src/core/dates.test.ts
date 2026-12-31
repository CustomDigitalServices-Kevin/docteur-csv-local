import { expect, it } from "vitest";
import { looksLikeDate } from "./dates";

// Each value was opened in a French Excel, see docs/bench.md.
it.each(
  "10-12 1/2 31/12 01-02 12-14 1/32 2-30 29/2 1-31 MAR1 SEPT2 mars-1 1-mars 12NOV oct-04 1:2 16:9 1:2:3 janvier-2024 AVRIL1 décembre5 FÉVR3 March1 1/2025 1-2-3".split(
    " ",
  ),
)("expects a date or a time from %s", (text) => {
  // 29/2 stays text in a year without this day, and becomes a date in a leap year.
  expect(looksLikeDate(text)).toBe(true);
});

it.each(
  "32/12 13/13 30-2 0-5 100-200 2025-12 25:6 10:30 1:02:03 AOUT5 fevr3 1.2 3D 1-A MARS mardi 25/12/2025 1/2/ MARC1".split(
    " ",
  ),
)("expects no change for %s", (text) => {
  expect(looksLikeDate(text)).toBe(false);
});
