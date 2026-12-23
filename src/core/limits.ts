// The Excel limits are sourced in docs/sources.md. The size and cell budgets are measured
// with scripts/measure.mjs, results in the README.
export const limits = {
  size: 32 * 1024 * 1024,
  cells: 2_000_000,
  rows: 1_048_576,
  columns: 16_384,
  characters: 32_767,
  /** Digits that Excel keeps in a number. */
  precision: 15,
} as const;
