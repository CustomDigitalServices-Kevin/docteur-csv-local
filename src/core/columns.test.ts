import { expect, it } from "vitest";
import {
  convertDecimals,
  damageReason,
  describeColumns,
  exactNumber,
  guessHeader,
} from "./columns";
import { defaultSettings, type Row, type Settings } from "./model";

const table = (...rows: string[][]): Row[] =>
  rows.map((fields, index) => ({ line: index + 1, fields, eol: "\n" }));

it("recognises the codes Excel damages", () => {
  expect(damageReason("01000")).toBe("leadingZero");
  for (const text of ["01.11", "00,5", "-007", "01.500"]) {
    expect(damageReason(text)).toBe("leadingZero");
  }
  expect(damageReason("+33639980001")).toBe("plusDigits");
  expect(damageReason("123456789012")).toBe("longDigits");
  for (const text of ["0", "0,5", "-0.5", "0.05", "10.20", "00:30", "12345678901", "A01"])
    expect(damageReason(text)).toBeNull();
});

it("keeps codes with a leading zero before a decimal mark as text", () => {
  const rows = table(
    ["NAF", "Compte", "Taux"],
    ["01.11", "01.500", "0.5"],
    ["10.20", "10.250", "-0.25"],
  );
  const columns = describeColumns(rows, true, defaultSettings);
  expect(columns.map(({ type }) => type)).toEqual(["text", "text", "number"]);
  expect(convertDecimals(rows, columns, true, "comma").rows[1]?.fields).toEqual([
    "01.11",
    "01.500",
    "0,5",
  ]);
});

it("types columns: identifiers and mixed content stay text, numbers become numbers", () => {
  const rows = table(
    ["Code postal", "Montant", "Mixte", "Vide", "refClient", "Lot"],
    ["75001", "1 234,50", "12,5", "", "12", "12E3"],
    ["33000", "8", "offert", "", "13", "14"],
  );
  const columns = describeColumns(rows, true, defaultSettings);
  expect(columns.map(({ type }) => type)).toEqual([
    "text",
    "number",
    "text",
    "text",
    "text",
    "text",
  ]);
  expect(columns.map(({ reasons }) => reasons)).toEqual([
    ["header"],
    [],
    [],
    [],
    ["header"],
    ["exponent"],
  ]);
  expect(columns[2]).toMatchObject({ textCells: 1, numbers: "comma", identifier: false });
});

it("lets the user choose the type of a column", () => {
  const rows = table(["A", "B"], ["007", "1,5"]);
  const columns = describeColumns(rows, true, {
    ...defaultSettings,
    types: { 0: "number", 1: "text" },
  });
  expect(columns.map(({ type, identifier }) => [type, identifier])).toEqual([
    ["number", false],
    ["text", true],
  ]);
});

it("settles an ambiguous cell with its column or with the user, never with another column", () => {
  const byColumn = describeColumns(table(["1,234"], ["2,5"]), false, defaultSettings);
  expect(byColumn[0]).toMatchObject({ numbers: "comma", type: "number" });
  const apart = describeColumns(table(["1,234", "2.5"]), false, defaultSettings);
  expect(apart[0]).toMatchObject({ numbers: "ambiguous", type: "text" });
  expect(exactNumber("1,234", "thousands")).toBe(1234);
  expect(exactNumber("1.234", "fraction")).toBe(1.234);
  expect(exactNumber("1,234", "point")).toBe(1234);
  expect(exactNumber("1,234", "comma")).toBe(1.234);
  const unknown = describeColumns(table(["1,234"]), false, defaultSettings);
  expect(unknown[0]).toMatchObject({ numbers: "ambiguous", type: "text", textCells: 1 });
  const both = describeColumns(table(["1,5"], ["2.5"], ["1,234"]), false, defaultSettings);
  expect(both[0]).toMatchObject({ numbers: "both", type: "text", textCells: 1 });
});

it("keeps as text a number with more than 15 digits", () => {
  expect(exactNumber("1234567890,12345", "comma")).toBe(1234567890.12345);
  expect(exactNumber("1234567890,123456", "comma")).toBeNull();
  expect(exactNumber("abc", "comma")).toBeNull();
});

it("converts decimals only where the reading is certain and outside identifiers", () => {
  const rows = table(["Code", "Prix", "Prix 2"], ["1 234", "1 234,50", "1.5"], ["2", "n/c", "7"]);
  const columns = describeColumns(rows, true, defaultSettings);
  const point = convertDecimals(rows, columns, true, "point");
  expect(point.rows.map(({ fields }) => fields)).toEqual([
    ["Code", "Prix", "Prix 2"],
    ["1 234", "1234.50", "1.5"],
    ["2", "n/c", "7"],
  ]);
  expect(point).toMatchObject({
    count: 1,
    examples: [{ line: 2, before: "1 234,50", after: "1234.50" }],
  });
  const comma = convertDecimals(rows, columns, true, "comma");
  expect(comma.rows[1]?.fields).toEqual(["1 234", "1234,50", "1,5"]);
  const unknown = table(["1,234"]);
  const kept = convertDecimals(
    unknown,
    describeColumns(unknown, false, defaultSettings),
    false,
    "point",
  );
  expect(kept.count).toBe(0);
});

it("leaves a column of versions alone once it is set to text", () => {
  const rows = table(["Version"], ["1.1"], ["1.10"]);
  const convert = (types: Settings["types"]) =>
    convertDecimals(rows, describeColumns(rows, true, { ...defaultSettings, types }), true, "comma")
      .count;
  expect([convert({}), convert({ 0: "text" })]).toEqual([2, 0]);
});

it("guesses a heading from its content", () => {
  expect(guessHeader(table(["Nom", "Montant"], ["Anne", "12"]))).toBe(true);
  expect(guessHeader(table(["Anne", "12"], ["Paul", "13"]))).toBe(false);
  expect(guessHeader(table(["+33639980001"], ["x"]))).toBe(false);
  expect(guessHeader(table(["Nom"]))).toBe(false);
  expect(guessHeader(table(["", ""], ["a", "b"]))).toBe(false);
  expect(guessHeader([])).toBe(false);
});
