import { expect, it } from "vitest";
import { analyze } from "./analyze";
import { excerpt } from "./evidence";
import { defaultSettings, type Settings } from "./model";
import { decode } from "./read/decode";

function examine(text: string, settings: Partial<Settings> = {}) {
  const all = { ...defaultSettings, ...settings };
  return analyze(decode(new TextEncoder().encode(text), all.encoding), all);
}
const fields = (text: string, settings: Partial<Settings> = {}) =>
  examine(text, settings).rows.map((row) => row.fields);

it("finds nothing to repair in a clean file", () => {
  const { findings, irregular, recordEols, innerEols, header } = examine(
    "\ufeffNom;Ville\r\nZoé;Nîmes\r\n",
  );
  expect(Object.entries(findings).filter(([, { count }]) => count > 0)).toEqual([]);
  expect(irregular).toEqual([]);
  expect(recordEols).toEqual({ crlf: 2, lf: 0, cr: 0 });
  expect(innerEols).toEqual({ crlf: 0, lf: 0, cr: 0 });
  expect(header).toBe(true);
});

it("shows how the accents look without a signature", () => {
  const { accents } = examine("Nom\nZoé\n").findings;
  expect(accents).toEqual({ count: 1, examples: [{ line: 2, before: "ZoÃ©", after: "Zoé" }] });
  expect(examine("Nom\nZoe\n").findings.accents.count).toBe(0);
});

it("proposes the double encoding repair and never applies it alone", () => {
  const text = "Nom;Ville\nZoÃ©;NÃ®mes\nAnne;Metz\n";
  const proposed = examine(text);
  expect(proposed.rows[1]?.fields).toEqual(["ZoÃ©", "NÃ®mes"]);
  expect(proposed.findings.mojibake).toEqual({
    count: 1,
    examples: [{ line: 2, before: "ZoÃ©;NÃ®mes", after: "Zoé;Nîmes" }],
  });
  expect(fields(text, { mojibake: true })[1]).toEqual(["Zoé", "Nîmes"]);
});

it("removes a misread signature once the repair is accepted", () => {
  expect(fields("ï»¿sep=;\nNom;Ã‚ge\nA;1\n", { mojibake: true })[0]).toEqual(["Nom", "Âge"]);
});

it("reads the sep= line, removes it and keeps physical line numbers", () => {
  const text = "sep=,\r\na,b;c\r\n1,2\r\n";
  const result = examine(text);
  expect(result).toMatchObject({ separator: ",", sepLine: "," });
  expect(result.rows.map(({ line, fields: list }) => [line, ...list])).toEqual([
    [2, "a", "b;c"],
    [3, "1", "2"],
  ]);
  expect(fields(text, { sepLine: false })[0]).toEqual(["sep=", ""]);
  expect(examine(text, { separator: ";" }).separator).toBe(";");
});

it("reports each quote problem with its correction, even when it is switched off", () => {
  const text = 'a;b\n"Bar "Le 9"";1\n"Fin;2\n"x";3\n';
  const { findings } = examine(text);
  expect(findings.undoubled).toEqual({
    count: 1,
    examples: [{ line: 2, before: '"Bar "Le 9"";1', after: '"Bar ""Le 9""";1' }],
  });
  expect(findings.unclosed).toEqual({
    count: 1,
    examples: [{ line: 3, before: '"Fin;2', after: "Fin;2" }],
  });
  const off = examine(text, { undoubled: false, unclosed: false });
  expect(off.findings.undoubled.count).toBe(1);
  expect(off.findings.unclosed.count).toBe(1);
  expect(off.rows[1]?.fields).toEqual(['Bar Le 9""', "1"]);
});

it("counts line endings between and inside records and makes them uniform", () => {
  const text = 'a;b\r\n"x\r\ny\rz\nt";2\n3;4\r5;6';
  const mixed = examine(text);
  expect(mixed.recordEols).toEqual({ crlf: 1, lf: 1, cr: 1 });
  expect(mixed.innerEols).toEqual({ crlf: 1, lf: 1, cr: 1 });
  expect(mixed.rows[1]?.fields).toEqual(["x\ny\nz\nt", "2"]);
  expect(fields(text, { lineEndings: false })[1]).toEqual(["x\r\ny\rz\nt", "2"]);
});

it("lists lost characters, blank lines and damaged codes", () => {
  const { findings, numberCells } = examine(
    "Code;Nom;Prix\n007;Zo\ufffd;1,5\n\n3760123456789;A;2.5\n+33639980001;B;1,234\n",
  );
  expect(findings.lost).toMatchObject({ count: 1, examples: [{ line: 2 }] });
  expect(findings.blank).toEqual({ count: 1, examples: [{ line: 3, before: "", after: "" }] });
  expect(findings.codes).toEqual({
    count: 3,
    examples: [
      { line: 2, before: "7", after: "007" },
      { line: 4, before: "3.76E+12", after: "3760123456789" },
      { line: 5, before: "33639980001", after: "+33639980001" },
    ],
  });
  expect(numberCells).toEqual({ comma: 1, point: 1, ambiguous: 1 });
});

it("counts as uncertain only the numbers that nothing settles, and never converts those", () => {
  // 1,5 settles the column: 1,234 is 1.234, written with a point on request.
  const settled = examine("Prix\n1,5\n1,234\n", { decimal: "point" });
  expect(settled.numberCells).toEqual({ comma: 2, point: 0, ambiguous: 0 });
  expect(settled.rows.map((row) => row.fields[0])).toEqual(["Prix", "1.5", "1.234"]);
  const unknown = examine("Prix;Nom\n1,234;A\n", { decimal: "point" });
  expect(unknown.numberCells).toEqual({ comma: 0, point: 0, ambiguous: 1 });
  expect(unknown.rows[1]?.fields).toEqual(["1,234", "A"]);
  // Both marks in one column settle nothing.
  const both = examine("Prix;Nom\n1,5;A\n2.5;B\n1,234;C\n", { decimal: "point" });
  expect(both.numberCells).toEqual({ comma: 1, point: 1, ambiguous: 1 });
  expect(both.rows.map((row) => row.fields[0])).toEqual(["Prix", "1.5", "2.5", "1,234"]);
});

it("converts decimals only on request", () => {
  const text = "Nom;Prix\nA;1 234,50\nB;2.5\n";
  expect(fields(text)[1]).toEqual(["A", "1 234,50"]);
  const point = examine(text, { decimal: "point" });
  expect(point.rows[1]?.fields).toEqual(["A", "1234.50"]);
  expect(point.findings.decimals.count).toBe(1);
  expect(point.source[1]?.fields).toEqual(["A", "1 234,50"]);
});

it("reads a single column and refuses a file without data", () => {
  expect(examine("Nom\nAnne\n")).toMatchObject({ separated: false, width: 1, separator: ";" });
  expect(() => examine("\ufeff")).toThrow("empty");
  expect(() => examine("\n\r\n;;\n")).toThrow("empty");
});

it("shortens an extract on both sides", () => {
  expect(excerpt("abc")).toBe("abc");
  expect(excerpt("a".repeat(30) + "é" + "b".repeat(90), 30, 40)).toBe(
    "…" + "a".repeat(20) + "é" + "b".repeat(19) + "…",
  );
});
