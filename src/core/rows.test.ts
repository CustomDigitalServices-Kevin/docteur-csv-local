import { expect, it } from "vitest";
import { changeSettings, defaultSettings, type Settings } from "./model";
import { parse } from "./read/parse";
import { repairRows } from "./rows";
import { usualWidth } from "./shape";

function repair(text: string, settings: Partial<Settings> = {}) {
  const { records } = parse(text, ";", { unclosed: true, undoubled: true });
  const result = repairRows(records, ";", { ...defaultSettings, ...settings });
  return { ...result, fields: result.rows.map((row) => row.fields) };
}

it("takes the most frequent width, the first record on a tie", () => {
  const width = (text: string) =>
    usualWidth(parse(text, ";", { unclosed: true, undoubled: true }).records);
  expect(width("Titre\n\na;b;c\n1;2;3\n")).toBe(3);
  expect(width("a;b\n1;2;3\n")).toBe(2);
  expect(width("\n\n")).toBe(1);
});

it("by default pads short rows and keeps every cell of long rows", () => {
  const { fields, irregular, width } = repair("a;b;c\n1;2;3\n4\n5;6;7;8;9\n\nx;y;z\n");
  expect(width).toBe(3);
  expect(fields).toEqual([
    ["a", "b", "c"],
    ["1", "2", "3"],
    ["4", "", ""],
    ["5", "6", "7", "8", "9"],
    [""],
    ["x", "y", "z"],
  ]);
  expect(irregular).toEqual([
    { kind: "short", record: 2, last: 2, row: 2, joinable: false },
    { kind: "long", record: 3, last: 3, row: 3, joinable: false },
  ]);
});

it("applies the choice made for a line before the general one", () => {
  const text = "a;b;c\n1;2;3\n4\n5;6;7;8\n9;8;7;6\n";
  const { fields } = repair(text, {
    short: "keep",
    long: { merge: 1 },
    longRows: { 5: "cut" },
  });
  expect(fields.slice(2)).toEqual([["4"], ["5", "6;7", "8"], ["9", "8", "7"]]);
});

it("groups the surplus in the first or the last column", () => {
  const text = "a;b;c\n1;2;3\n5;6;7;8;9\n";
  expect(repair(text, { long: { merge: 0 } }).fields[2]).toEqual(["5;6;7", "8", "9"]);
  expect(repair(text, { long: { merge: 2 } }).fields[2]).toEqual(["5", "6", "7;8;9"]);
  // An index past the last column falls back to the last column.
  expect(repair(text, { long: { merge: 9 } }).fields[2]).toEqual(["5", "6", "7;8;9"]);
});

it("joins a record cut by line breaks, blank lines included", () => {
  const text = "a;b;c\n1;2;3\n4;premier\n\nfin;6\n7;8;9\n";
  expect(repair(text).irregular.map(({ joinable }) => joinable)).toEqual([true, false]);
  const { fields, rows, irregular } = repair(text, { short: "join" });
  expect(fields).toEqual([
    ["a", "b", "c"],
    ["1", "2", "3"],
    ["4", "premier\n\nfin", "6"],
    ["7", "8", "9"],
  ]);
  expect(rows.map(({ line }) => line)).toEqual([1, 2, 3, 6]);
  expect(irregular).toEqual([{ kind: "short", record: 2, last: 4, row: 2, joinable: true }]);
});

it("does not join pieces that go past the width or meet a full row", () => {
  const past = repair("a;b;c\n1;2;3\n4;5\n6;7;8;9\n4;5\n4;5;6\n4\n", { short: "join" });
  expect(past.irregular.every(({ joinable }) => !joinable)).toBe(true);
  expect(past.fields).toHaveLength(7);
  const tooMany = repair("a;b;c;d\n1;2;3;4\n1;2;3;4\n1;2\n3;4;5\n", { short: "join" });
  expect(tooMany.fields[3]).toEqual(["1", "2\n3", "4", "5"]);
  expect(repair("a;b;c\n1;2;3\n1;2;3\n1;2\n", { short: "join" }).fields[3]).toEqual(["1", "2", ""]);
});

it("forgets the choices tied to a line once the file is read differently", () => {
  const settings = {
    ...defaultSettings,
    shortRows: { 4: "keep" as const },
    types: { 0: "text" as const },
  };
  expect(changeSettings(settings, { decimal: "comma" })).toEqual({ ...settings, decimal: "comma" });
  expect(changeSettings(settings, { separator: "," })).toEqual({
    ...defaultSettings,
    separator: ",",
  });
});
