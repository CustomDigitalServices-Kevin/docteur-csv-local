import { expect, it } from "vitest";
import { analyze } from "./analyze";
import { defaultSettings, type Settings } from "./model";
import { decode } from "./read/decode";

function examine(text: string, settings: Partial<Settings> = {}) {
  const all = { ...defaultSettings, ...settings };
  return analyze(decode(new TextEncoder().encode(text), all.encoding), all);
}
const fields = (text: string, settings: Partial<Settings> = {}) =>
  examine(text, settings).rows.map((row) => row.fields);

it("opens the lines written as one quoted cell", () => {
  const text = '"Nom,Ville,Note"\r\n"Durand,Lyon,12"\r\n"""Petit, SA"",Nice,8";;\r\n';
  const { findings, separator, columns } = examine(text);
  expect(separator).toBe(",");
  expect(findings.wrapped.count).toBe(3);
  expect(columns[2]?.type).toBe("number");
  expect(fields(text)[2]).toEqual(["Petit, SA", "Nice", "8"]);
  expect(fields(text, { wrapped: false })[0]).toEqual(["Nom,Ville,Note"]);
  expect(fields('Nom;Ville\n"A;Lyon"\n"B;Nice"\n')[1]).toEqual(["A", "Lyon"]);
});

it("leaves a column of quoted texts alone", () => {
  for (const text of [
    'Nom\n"Durand, Paul"\n"Petit, Anne"\n',
    '"Nom, prénom"\n"Durand, Paul"\n"Petit, Anne"\n',
    '"Note"\n"a;b;c"\n"d;e"\n',
    '"a";"b"\n"c";"d"\n',
    'Nom;Ville\n"a;b";\n"c;d";\n',
  ]) {
    expect(examine(text).findings.wrapped.count).toBe(0);
  }
  expect(fields("Nom\nDurand, Paul\nPetit, Anne\n")[1]).toEqual(["Durand, Paul"]);
});

it("keeps the heading as reference when decimal commas cut the amounts", () => {
  const text = "Nom,Prix,Ville\nA,12,50,Lyon\nB,3,20,Nice\nC,4,Metz\n";
  const kept = examine(text);
  expect(kept.width).toBe(3);
  expect(kept.cut).toEqual([1]);
  expect(kept.irregular).toHaveLength(2);
  expect(kept.rows[1]?.fields).toEqual(["A", "12", "50", "Lyon"]);
  const joined = examine(text, { long: "decimals" });
  expect(joined.rows.map((row) => row.fields)).toEqual([
    ["Nom", "Prix", "Ville"],
    ["A", "12,50", "Lyon"],
    ["B", "3,20", "Nice"],
    ["C", "4", "Metz"],
  ]);
  expect(joined.columns[1]).toMatchObject({ type: "number", numbers: "comma" });
});

it("joins two amounts per line, and only what a line really holds", () => {
  const text =
    "Nom,HT,TTC,Ville\nA,10,00,12,00,Lyon\nB,5,00,6,Nice\nC,7,8,40,Metz\nD,1,00,1,20,Tours\n";
  const { cut, rows } = examine(text, { long: "decimals" });
  expect(cut).toEqual([1, 2]);
  expect(rows[1]?.fields).toEqual(["A", "10,00", "12,00", "Lyon"]);
  expect(rows[2]?.fields).toEqual(["B", "5,00", "6", "Nice"]);
  expect(rows[3]?.fields).toEqual(["C", "7", "8,40", "Metz"]);
});

it("proposes nothing when the cut has several explanations", () => {
  expect(examine("Nom,Prix,Lot\nA,12,50,10\nB,13,20,11\n").cut).toEqual([]);
  expect(examine("Nom,Note,Ville\nA,x,y,Lyon\nB,z,t,Nice\n").cut).toEqual([]);
  expect(examine("Nom;Prix;Ville\nA;12;50;Lyon\nB;3;20;Nice\n").cut).toEqual([]);
});

it("keeps an empty column when each line ends with a separator", () => {
  expect(examine("a;b;c\n1;2;3;\n4;5;6;\n").width).toBe(4);
});

it("reads the headings below the lines written above the table", () => {
  for (const above of ["Export du 12/03/2025\n\n", "Export du 12/03/2025;;;\nPériode;2025;;\n"]) {
    const text = above + "Nom;Ville;Prix;Note\nA;Lyon;1,5;x\nB;Nice;2;y\n";
    const kept = examine(text);
    expect(kept.columns.map(({ name }) => name)).toEqual(["Nom", "Ville", "Prix", "Note"]);
    expect(kept.columns[2]?.type).toBe("number");
    expect(kept.irregular.filter(({ kind }) => kind === "short")).toHaveLength(0);
    expect(kept.rows).toHaveLength(5);
    const removed = examine(text, { removeTop: true });
    expect(removed.findings.above.count).toBe(kept.findings.above.count);
    expect(removed.rows).toHaveLength(3);
    expect(removed.rows[0]?.fields).toEqual(["Nom", "Ville", "Prix", "Note"]);
  }
});

it("does not take a broken heading or sparse data for a title", () => {
  expect(examine("Nom;Pré\nnom;Ville\nA;B;C\nD;E;F\n").findings.above.count).toBe(0);
  expect(examine("Nom;Ville;Prix\nA;;1\nB;Nice;2\n").findings.above.count).toBe(0);
  expect(examine("A;;\nLyon;12;3\nB;4;5\n").findings.above.count).toBe(0);
});

it("accepts years as headings above other values", () => {
  expect(examine("Produit;2023;2024\nA;1,5;2\n").header).toBe(true);
  expect(examine("Anne;1980\nPaul;1975\n").header).toBe(false);
});

it("warns about dates and about codes rounded earlier", () => {
  const { findings, columns } = examine("Taille;EAN\n10-12;3,60052E+12\n12-14;3,60053E+12\n");
  expect(findings.codes).toMatchObject({ count: 2, examples: [{ date: true }, { date: true }] });
  expect(findings.rounded.count).toBe(2);
  expect(columns.map(({ type }) => type)).toEqual(["text", "text"]);
});

it("changes the decimal mark and keeps the unit", () => {
  const text = "P;R\n1.234,50 €;12,5 %\n-3,20 €;1,00%\n";
  expect(fields(text, { decimal: "point" }).slice(1)).toEqual([
    ["1234.50 €", "12.5 %"],
    ["-3.20 €", "1.00%"],
  ]);
});
