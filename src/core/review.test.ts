import { expect, it } from "vitest";
import { analyze } from "./analyze";
import { damageReason } from "./columns";
import { defaultSettings, type Settings } from "./model";
import { decode } from "./read/decode";

/** Each file below was read wrongly, without a word, by an earlier version. */
function examine(text: string, settings: Partial<Settings> = {}) {
  const all = { ...defaultSettings, ...settings };
  return analyze(decode(new TextEncoder().encode(text), all.encoding), all);
}
const fields = (text: string, settings: Partial<Settings> = {}) =>
  examine(text, settings).rows.map((row) => row.fields);

it("never reads an address as a number", () => {
  const text = "Poste;IP\nA;192.168.100.200\nB;192.168.100.201\n";
  expect(examine(text).columns[1]).toMatchObject({ type: "text", numbers: "none" });
  expect(fields(text, { decimal: "point" })[1]).toEqual(["A", "192.168.100.200"]);
});

it("asks how to read 1.234 even when another column has a decimal comma", () => {
  const text = "Produit;Poids kg;Prix\nA;1.234;12,50\nB;2.500;3,10\n";
  const kept = examine(text);
  expect(kept.columns[1]).toMatchObject({ type: "text", numbers: "ambiguous" });
  expect(kept.columns[2]?.type).toBe("number");
  expect(examine(text, { uncertain: "thousands" }).columns[1]?.type).toBe("number");
  const read = (uncertain: Settings["uncertain"]) =>
    fields(text, { uncertain, decimal: "point" })[1]?.[1];
  expect([read("keep"), read("thousands"), read("fraction")]).toEqual(["1.234", "1234", "1.234"]);
});

it("opens quoted lines below sep= or a title", () => {
  const lines = '"Nom;Ville"\n"A;Lyon"\n"B;Nice"\n';
  expect(fields("sep=;\n" + lines)[0]).toEqual(["Nom", "Ville"]);
  expect(fields("Export du 12/03\n" + lines)).toContainEqual(["A", "Lyon"]);
});

it("leaves a correct table alone when only its last lines are quoted", () => {
  const text = 'Qté,Ville\n-5,\n5-,\n-5,\n"1 234,50 €",\n"Durand, Paul",\n';
  expect(fields(text).at(-1)).toEqual(["Durand, Paul", ""]);
});

it("leaves one column of addresses whole", () => {
  const text = '"Adresse (rue, ville)"\n"1 rue A,Lyon"\n"2 rue B,Nice"\n';
  expect(fields(text)[1]).toEqual(["1 rue A,Lyon"]);
});

it("offers no column when the cut amount can be read in two ways", () => {
  const { cut } = examine("Produit,Quantité,Prix\nStylo,5,12,5\nCahier,3,15,5\n");
  expect(cut).toEqual([]);
});

it("recognises months as headings", () => {
  for (const months of ["janv-24;févr-24", "Jan-24;Feb-24", "01/2024;02/2024"]) {
    const { header, columns } = examine(`Produit;${months}\nStylo;120;130\n`);
    expect([months, header, columns[1]?.type]).toEqual([months, true, "number"]);
  }
});

it("reports every date and every rounded code measured in Excel", () => {
  for (const text of ["1/2025", "5 mai", "1-2-3"]) expect(damageReason(text)).toBe("date");
  for (const text of ["+01,5", "007 €"]) expect(damageReason(text)).toBe("leadingZero");
  expect(damageReason("5E-7")).not.toBeNull();
  const rounded = examine("EAN\n3.60052e+12\n").findings.rounded;
  expect(rounded.count).toBe(1);
});

it("applies the chosen reading in a column that mixes both decimal marks", () => {
  const text = "Nom;Val\nA;1.234\nB;12,50\nC;1,234\nE;0.5\n";
  const read = (uncertain: Settings["uncertain"]) =>
    fields(text, { uncertain, decimal: "point" }).map((row) => row[1]);
  expect(read("thousands")).toEqual(["Val", "1234", "12.50", "1234", "0.5"]);
  expect(read("fraction")).toEqual(["Val", "1.234", "12.50", "1.234", "0.5"]);
  expect(examine(text).columns[1]).toMatchObject({ numbers: "both", type: "text" });
});

it("keeps a column of numbers when some values are missing", () => {
  const text = "Nom;Montant;Qte;Lot\nA;12,50;3;1\nB;-;4;A2\nC;N/A;5;3\nD;13,75; ;4\n";
  expect(examine(text).columns.map(({ type, textCells }) => [type, textCells])).toEqual([
    ["text", 4],
    ["number", 2],
    ["number", 1],
    ["text", 1],
  ]);
  expect(examine("A;B\nx;-\ny;N/A\n").columns[1]?.type).toBe("text");
});

it("finds the heading of two columns below a title", () => {
  expect(examine("Export du 12/03/2025\nNom;Montant\nA;12,50\nB;3,10\n").top).toBe(1);
  expect(examine("Nom;\nVille;Paris\nPays;France\nCP;75000\n").top).toBe(0);
});

it("leaves one column of names whole below its heading", () => {
  const text = 'Contact\n"Dupont,Jean"\n"Martin,Luc"\n"Durand,Anne"\n';
  expect(fields(text, { separator: ";" })[1]).toEqual(["Dupont,Jean"]);
  expect(examine(text).findings.wrapped.count).toBe(0);
});

it("reports two lines joined by an open quote and a later inch mark", () => {
  const head = "Réf;Produit;Ville;Prix\n001;Vis;Lyon;2,10\n";
  const text = head + '002;"Fleurs;Nantes;45,10\n003;Écran 24";x;7\n004;Clou;Metz;1,00\n';
  expect(examine(text).findings.merged).toMatchObject({ count: 1, examples: [{ line: 3 }] });
  const note = head + '002;"Deux lignes\nde note";Nantes;45,10\n';
  expect(examine(note).findings.merged.count).toBe(0);
});
