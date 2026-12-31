import { expect, it } from "vitest";
import * as XLSX from "xlsx";
import { describeColumns } from "../columns";
import { defaultSettings, type Row, type Settings } from "../model";
import { exportXlsx } from "./xlsx";

function workbook(fields: string[][], types: Settings["types"] = {}, header = true) {
  const rows = fields.map((list, index): Row => ({ line: index + 1, fields: list, eol: "\n" }));
  const columns = describeColumns(rows, header, { ...defaultSettings, types });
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
  expect(cell("B2")).toEqual({ t: "n", v: 1234.5, z: "0.00" });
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

it("writes amounts and percentages as numbers that show their unit", () => {
  const rows = [
    ["Prix", "Taux", "Solde", "US"],
    ["1 234,50 €", "12,5 %", "1.234,56-", "$5"],
    ["3 €", "7%", "2,00", "$1,5"],
  ].map((fields, index) => ({ line: index + 1, fields, eol: "\n" as const }));
  const columns = describeColumns(rows, true, defaultSettings);
  const book = XLSX.read(exportXlsx({ rows, source: rows, columns, header: true, sheet: "S" }), {
    cellNF: true,
  });
  const cell = (address: string) => {
    const found = book.Sheets.S?.[address] as XLSX.CellObject | undefined;
    return [found?.t, found?.v, found?.z];
  };
  expect(cell("A2")).toEqual(["n", 1234.5, '#,##0.00\\ "€"']);
  expect(cell("A3")).toEqual(["n", 3, '#,##0\\ "€"']);
  expect(cell("B2")).toEqual(["n", 0.125, "0.0%"]);
  expect(cell("B3")).toEqual(["n", 0.07, "0%"]);
  expect(cell("C2").slice(0, 2)).toEqual(["n", -1234.56]);
  expect(cell("D2")).toEqual(["n", 5, '"$"#,##0']);
});

it("keeps the lines above the table as text", () => {
  const rows = [
    ["2025", ""],
    ["Nom", "Prix"],
    ["A", "1,5"],
  ].map((fields, index) => ({
    line: index + 1,
    fields,
    eol: "\n" as const,
  }));
  const columns = describeColumns(rows, true, defaultSettings, 1);
  const input = { rows, source: rows, columns, header: true, top: 1, sheet: "S" };
  const sheet = XLSX.read(exportXlsx(input)).Sheets.S;
  expect((sheet?.A1 as XLSX.CellObject).t).toBe("s");
  expect((sheet?.B3 as XLSX.CellObject).v).toBe(1.5);
});

it("keeps the last zeros of a number on screen", () => {
  const cell = workbook([["Article"], ["12.1"], ["12.10"], ["1234.00"]]);
  expect(cell("A3")).toEqual({ t: "n", v: 12.1, z: "0.00" });
  expect(cell("A4")).toEqual({ t: "n", v: 1234, z: "0.00" });
  expect(cell("A2")?.z).toBe("General");
  const long = workbook([["Article"], ["1.5" + "0".repeat(34)]]);
  expect(long("A2")?.z).toBe("0." + "0".repeat(30));
});
