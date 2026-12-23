import { expect, it } from "vitest";
import * as XLSX from "xlsx";
import { describeColumns } from "../columns";
import type { Row, Settings } from "../model";
import { exportXlsx } from "./xlsx";

function workbook(fields: string[][], types: Settings["types"] = {}, header = true) {
  const rows = fields.map((list, index): Row => ({ line: index + 1, fields: list, eol: "\n" }));
  const columns = describeColumns(rows, header, types);
  const data = exportXlsx({ rows, source: rows, columns, header, sheet: "Données" });
  const book = XLSX.read(data, { cellNF: true });
  expect(book.SheetNames).toEqual(["Données"]);
  const sheet = book.Sheets["Données"] ?? {};
  return (address: string) => {
    const cell = sheet[address] as XLSX.CellObject | undefined;
    return cell && { t: cell.t, v: cell.v, z: cell.z };
  };
}

it("writes identifiers as text cells in the Text format, amounts as numbers", () => {
  const cell = workbook([
    ["Code", "Montant", "Texte"],
    ["00127", "1 234,50", "=1+1"],
    ["1234567890123456789", "-8", "é\nligne 2"],
  ]);
  expect(cell("A2")).toEqual({ t: "s", v: "00127", z: "@" });
  expect(cell("A3")).toEqual({ t: "s", v: "1234567890123456789", z: "@" });
  expect(cell("B2")).toEqual({ t: "n", v: 1234.5, z: "General" });
  expect(cell("B3")).toMatchObject({ t: "n", v: -8 });
  expect(cell("C2")).toMatchObject({ t: "s", v: "=1+1" });
  expect(cell("C3")).toMatchObject({ t: "s", v: "é\nligne 2" });
});

it("follows the forced type and keeps unreadable cells as text", () => {
  const cell = workbook(
    [
      ["A", "B"],
      ["007", "n/c"],
      ["8", "5"],
      ["", ""],
    ],
    { 0: "number", 1: "number" },
  );
  expect(cell("A2")).toMatchObject({ t: "n", v: 7 });
  expect(cell("B2")).toMatchObject({ t: "s", v: "n/c" });
  expect(cell("B3")).toMatchObject({ t: "n", v: 5 });
  expect(cell("A4")).toBeUndefined();
});

it("keeps cells past the usual width, literal escapes and control characters", () => {
  const cell = workbook([["a"], ["b", "_x000D_", "x\ry", "\u0001"]], {}, false);
  expect(cell("B2")).toMatchObject({ v: "_x000D_" });
  expect(cell("C2")).toMatchObject({ v: "x\ry" });
  expect(cell("D2")).toMatchObject({ v: "\u0001" });
});

it("writes more rows than one batch in order", () => {
  const rows = Array.from({ length: 2050 }, (_, index) => ["ligne " + String(index + 1)]);
  const cell = workbook(rows, {}, false);
  for (const line of [1, 1024, 1025, 2050]) {
    expect(cell("A" + String(line))).toMatchObject({ v: "ligne " + String(line) });
  }
});

it("refuses what Excel cannot hold and names the cells", () => {
  const long = "a".repeat(32_768);
  expect(() => workbook([["a"], ["b", long]])).toThrow(
    expect.objectContaining({ code: "longCells", details: ["B2"] }),
  );
  expect(workbook([["a"], ["a".repeat(32_767)]])("A2")?.v).toHaveLength(32_767);
  const line: Row = { line: 1, fields: [""], eol: "\n" };
  const rows = Array.from({ length: 1_048_577 }, () => line);
  expect(() => exportXlsx({ rows, source: rows, columns: [], header: false, sheet: "D" })).toThrow(
    expect.objectContaining({ code: "dimensions" }),
  );
});
