import { expect, it } from "vitest";
import type { Separator } from "../model";
import { isBlank, parse } from "./parse";

const repair = { unclosed: true, undoubled: true };
function read(text: string, options = repair, separator: Separator = ";") {
  const { records, issues, width } = parse(text, separator, options);
  return { rows: records.map(({ fields }) => fields), records, issues, width };
}

it("follows RFC 4180 for quotes, doubled quotes and line breaks in a field", () => {
  const { rows, records, issues } = read('a;"b;c";"say ""hi"""\r\n"x\r\ny";;""\r\nlast;1;2');
  expect(rows).toEqual([
    ["a", "b;c", 'say "hi"'],
    ["x\r\ny", "", ""],
    ["last", "1", "2"],
  ]);
  expect(records.map(({ line }) => line)).toEqual([1, 2, 4]);
  expect(records.map(({ eol }) => eol)).toEqual(["\r\n", "\r\n", ""]);
  expect(issues).toEqual([]);
});

it("numbers physical lines with every kind of line ending", () => {
  const { records } = read("a\rb\nc\r\n\r\nd\n");
  expect(records.map(({ line, eol }) => [line, eol])).toEqual([
    [1, "\r"],
    [2, "\n"],
    [3, "\r\n"],
    [4, "\r\n"],
    [5, "\n"],
  ]);
  expect(records.map(isBlank)).toEqual([false, false, false, true, false]);
  expect(
    isBlank(read('""\n').records[0] ?? { line: 0, fields: [], start: 0, end: 0, eol: "" }),
  ).toBe(false);
});

it("closes a quote left open at the next separator and keeps the next lines", () => {
  const text = '1;"Dupont;Paris\n2;"Martin";Lyon\n3;"Fin;Metz';
  const { rows, issues } = read(text);
  expect(rows).toEqual([
    ["1", "Dupont", "Paris"],
    ["2", "Martin", "Lyon"],
    ["3", "Fin", "Metz"],
  ]);
  expect(issues).toEqual([
    { kind: "unclosed", record: 0 },
    { kind: "unclosed", record: 2 },
  ]);
});

it("swallows the rest of the file when the open quote is not repaired", () => {
  const { rows, issues } = read('1;"Fin;Metz\n2;x', { unclosed: false, undoubled: true });
  expect(rows).toEqual([["1", "Fin;Metz\n2;x"]]);
  expect(issues).toEqual([{ kind: "unclosed", record: 0 }]);
});

it("reads a lone quote inside a quoted field as text", () => {
  expect(read('"Ecran 24" large";2\nx;y').rows).toEqual([
    ['Ecran 24" large', "2"],
    ["x", "y"],
  ]);
  const both = read('1;"Garage "Le Relais"";Metz\n2;b;c');
  expect(both.rows).toEqual([
    ["1", 'Garage "Le Relais"', "Metz"],
    ["2", "b", "c"],
  ]);
  expect(both.issues).toEqual([{ kind: "undoubled", record: 0 }]);
});

it("closes the field at the first lone quote when it is not repaired", () => {
  const { rows, issues } = read('"Ecran 24" large";2', { unclosed: true, undoubled: false });
  expect(rows).toEqual([['Ecran 24 large"', "2"]]);
  expect(issues).toEqual([{ kind: "undoubled", record: 0 }]);
});

it("keeps quotes in a bare field and spaces after a closing quote", () => {
  expect(read('5" pipe;"a" ;"b"  \nc;d;e').rows).toEqual([
    ['5" pipe', "a ", "b  "],
    ["c", "d", "e"],
  ]);
});

it("starts after a skipped line and stops at a maximum", () => {
  const { records } = parse("sep=;\na;b\nc;d\n", ";", { ...repair, maxRecords: 1 }, 6, 2);
  expect(records).toEqual([{ line: 2, fields: ["a", "b"], start: 6, end: 9, eol: "\n" }]);
});

it("reads 200,000 hostile quotes in linear time", () => {
  const start = performance.now();
  // Every line opens a quote that never closes, and pairs hide the next openings.
  const { records } = parse('"""x\n'.repeat(200_000), ";", repair);
  expect(records.length).toBeGreaterThan(1);
  expect(performance.now() - start).toBeLessThan(5000);
});

it("refuses more cells than the measured budget", () => {
  expect(() => parse(";".repeat(2_000_000), ";", repair)).toThrow(
    expect.objectContaining({ code: "cells", details: ["2000000"] }),
  );
});
