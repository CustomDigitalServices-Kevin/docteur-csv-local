import { expect, it } from "vitest";
import { guessSeparator, separatorLine } from "./separator";

it.each([
  ["a;b\n1,5;2,5\n", ";"],
  ["a,b\n1.5,2\n", ","],
  ["a\tb\n1,5\t2\n", "\t"],
  ["1,00|2,00\n3,00|4,00\n", "|"],
  // Semicolons inside quotes on every line do not win over the real comma.
  ['a,b\n"x;y",1\n"z;t",2\n', ","],
  ['"Ville",Note;interne\n"Paris",Bon;vu', ","],
  // A quote left open does not hide the separators that follow.
  ['a;b;c\n1;"x;2\n3;"y";4\n', ";"],
  // Decimal commas on every line, with a bad quote on every line.
  ["n;m;p\n" + '1;"a "b" c";2,5\n'.repeat(9), ";"],
  // Decimal commas are steadier than the semicolons of damaged lines, but not in the heading.
  ["n;m;p\n1;2;2,5\n1;2,5\n1;2;3;2,5\n1;2;2,5\n", ";"],
  ["Rapport 2025\n\nA;B\n1;2\n", ";"],
] as const)("finds the separator of %j", (text, expected) => {
  expect(guessSeparator(text)).toBe(expected);
});

it("finds no separator in a single column, decimal commas included", () => {
  expect(guessSeparator("Nom\nAnne\n")).toBeNull();
  expect(guessSeparator("Montant\n12,50\n1 300,75\n")).toBeNull();
});

it("reads the sep= line, quoted or not, with any line ending", () => {
  expect(separatorLine("sep=;\r\nA;B")).toEqual({ separator: ";", length: 7 });
  expect(separatorLine('"sep=,"\nA,B')).toEqual({ separator: ",", length: 8 });
  expect(separatorLine("SEP=\t\nA")).toEqual({ separator: "\t", length: 6 });
  expect(separatorLine("sep=x\nA")).toBeNull();
  expect(separatorLine("A;sep=;\n")).toBeNull();
});
