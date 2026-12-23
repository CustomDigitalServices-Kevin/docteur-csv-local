import { expect, it } from "vitest";
import type { Eol, Row } from "../model";
import { csvLine, exportCsv, protectedCells, protectText } from "./csv";

const row = (fields: string[], eol: Eol = "\n"): Row => ({ line: 1, fields, eol });
const text = (bytes: Uint8Array) => Buffer.from(bytes).toString("utf8");
const plain = { separator: ";", protect: false, normalize: true } as const;

it("starts with the UTF-8 signature and ends every record with CRLF", () => {
  const bytes = exportCsv([row(["é", "b"]), row(["1", "2"], "")], plain);
  expect(Array.from(bytes.subarray(0, 5))).toEqual([0xef, 0xbb, 0xbf, 0xc3, 0xa9]);
  expect(text(bytes)).toBe("\ufeffé;b\r\n1;2\r\n");
});

it("keeps the original line endings on request, without gluing two records", () => {
  const rows = [row(["a"], "\r"), row(["b"], ""), row(["c"], "\n"), row(["d"], "")];
  expect(text(exportCsv(rows, { ...plain, normalize: false }))).toBe("\ufeffa\rb\r\nc\nd");
});

it("quotes only what needs it, for the chosen separator", () => {
  expect(csvLine(["a;b", "a,b", 'x"y', "l1\nl2", ""], ";")).toBe('"a;b";a,b;"x""y";"l1\nl2";');
  expect(csvLine(["a;b", "a,b"], ",")).toBe('a;b,"a,b"');
  // A lone column keeps its decimal comma in one cell.
  expect(csvLine(["12,50"], ";")).toBe('"12,50"');
});

// Cases taken from the acceptance tests of Nettoyeur de tableaux local (A-INJ-2, A-INJ-7, CE2).
it.each([
  ["=1+1", "'=1+1"],
  ["+cmd", "'+cmd"],
  ["@a", "'@a"],
  ["＝1", "'＝1"],
  ["\tcmd", "'\tcmd"],
  ["a;=1", "a;'=1"],
  ["=x;+1;@a,＝1", "'=x;+1;'@a,'＝1"],
  ["Tarif;+1,2+3;EUR", "Tarif;'+1,2+3;EUR"],
  ["Prix;+1,5;EUR", "Prix;+1,5;EUR"],
  ["-45,00", "-45,00"],
  ["+33639980001", "+33639980001"],
  ["+1\u202f000", "+1\u202f000"],
  ['a;"=1', "a;\"'=1"],
])("protects %j", (input, expected) => {
  expect(protectText(input)).toBe(expected);
});

it("counts and writes the protected cells, headings included", () => {
  const rows = [row(["@name", "b"]), row(["=1+1", "-5"])];
  expect(protectedCells(rows)).toEqual({
    count: 2,
    examples: [
      { line: 1, before: "@name", after: "'@name" },
      { line: 1, before: "=1+1", after: "'=1+1" },
    ],
  });
  expect(text(exportCsv(rows, { ...plain, protect: true }))).toBe("\ufeff'@name;b\r\n'=1+1;-5\r\n");
  expect(text(exportCsv(rows, plain))).toBe("\ufeff@name;b\r\n=1+1;-5\r\n");
});
