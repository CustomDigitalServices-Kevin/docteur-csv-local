import { expect, it } from "vitest";
import { decode } from "./decode";

const bytes = (...values: number[]) => Uint8Array.from(values);
const utf16 = (text: string) => Uint8Array.from(Buffer.from(text, "utf16le"));

it("reads UTF-8 with and without its signature", () => {
  expect(decode(bytes(0xef, 0xbb, 0xbf, 0xc3, 0xa9))).toEqual({
    text: "é",
    encoding: "utf-8",
    bom: true,
    fallback: false,
  });
  expect(decode(bytes(0xc3, 0xa9))).toMatchObject({ text: "é", encoding: "utf-8", bom: false });
});

it("falls back to Windows-1252 and names the first line that is not UTF-8", () => {
  // 0xE9 is é and 0x80 is the euro sign in Windows-1252.
  const input = Buffer.from('A;B\r\n"x\ny";1\ncaf\u00e9;5 \u0080', "latin1");
  expect(decode(Uint8Array.from(input))).toEqual({
    text: 'A;B\r\n"x\ny";1\ncafé;5 €',
    encoding: "windows-1252",
    bom: false,
    fallback: true,
    invalidLine: 4,
  });
});

it("reads UTF-16 in both byte orders, with or without a signature", () => {
  const swap = (input: Uint8Array) => Uint8Array.from(Buffer.from(input).swap16());
  const plain = utf16("Nom;Âge\n");
  const signed = utf16("\ufeffNom;Âge\n");
  expect(decode(plain)).toMatchObject({ text: "Nom;Âge\n", encoding: "utf-16le", bom: false });
  expect(decode(signed)).toMatchObject({ text: "Nom;Âge\n", encoding: "utf-16le", bom: true });
  expect(decode(swap(plain))).toMatchObject({ text: "Nom;Âge\n", encoding: "utf-16be" });
  expect(decode(swap(signed))).toMatchObject({
    text: "Nom;Âge\n",
    encoding: "utf-16be",
    bom: true,
  });
});

it("obeys a forced encoding", () => {
  expect(decode(bytes(0xc3, 0xa9), "windows-1252")).toMatchObject({ text: "Ã©", fallback: false });
  expect(() => decode(bytes(0xe9, 0x3b), "utf-8")).toThrow(
    expect.objectContaining({ code: "encoding", details: ["utf-8"] }),
  );
  // An odd number of bytes cannot be UTF-16.
  expect(() => decode(bytes(0xff, 0xfe, 0x41))).toThrow(
    expect.objectContaining({ code: "encoding", details: ["utf-16le"] }),
  );
});

it("reads the DOS and Mac encodings when they are chosen", () => {
  // Codes taken from the CP850 and ROMAN tables of unicode.org, see docs/sources.md.
  const dos = bytes(0x4c, 0x82, 0x61, 0x3b, 0x85, 0x87, 0xd5, 0xff);
  expect(decode(dos, "cp850")).toEqual({
    text: "Léa;àçı\u00a0",
    encoding: "cp850",
    bom: false,
    fallback: false,
  });
  const mac = bytes(0x4c, 0x8e, 0x61, 0x3b, 0x88, 0x8d, 0xdb, 0xca);
  expect(decode(mac, "macintosh").text).toBe("Léa;àç€\u00a0");
  expect(() => decode(bytes(0x41, 0), "cp850")).toThrow("binary");
});

it("matches the Mac table of the browser on every byte", () => {
  const all = Uint8Array.from({ length: 255 }, (_, index) => index + 1);
  expect(decode(all, "macintosh").text).toBe(new TextDecoder("macintosh").decode(all));
  expect(new Set(decode(all, "cp850").text).size).toBe(255);
});

it("refuses an empty file, a workbook and binary content", () => {
  expect(() => decode(bytes())).toThrow("empty");
  expect(() => decode(bytes(0x50, 0x4b, 3, 4, 20))).toThrow("workbook");
  expect(() => decode(bytes(0xd0, 0xcf, 0x11, 0xe0))).toThrow("workbook");
  const nul = new TextEncoder().encode("Nom;Ville\r\nAnne;Lyon\nPaul;\0Metz, un texte plus long");
  expect(() => decode(nul)).toThrow(expect.objectContaining({ code: "binary", details: ["3"] }));
});
