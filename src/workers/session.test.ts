import { expect, it, vi } from "vitest";
import * as XLSX from "xlsx";
import { defaultSettings, type Settings } from "../core/model";
import type { Request, Response } from "./protocol";
import { createSession } from "./session";

type Body<T> = T extends { id: number } ? Omit<T, "id"> : never;

function start() {
  const answers: Response[] = [];
  const handle = createSession((response) => answers.push(response));
  let id = 0;
  return async (body: Body<Request>) => {
    await handle({ ...body, id: ++id });
    const answer = answers.at(-1);
    if (answer?.id !== id) throw Error("Missing answer");
    return answer;
  };
}
type Send = ReturnType<typeof start>;

async function open(send: Send, content: BlobPart, changes: Partial<Settings> = {}) {
  const file = new File([content], "export mars.csv");
  const answer = await send({ type: "open", file, settings: { ...defaultSettings, ...changes } });
  if (answer.type !== "report") throw Error(JSON.stringify(answer));
  return answer.report;
}

async function saved(send: Send, output: Extract<Request, { type: "export" }>["output"]) {
  const answer = await send({ type: "export", output, suffix: "-repare" });
  if (answer.type !== "download") throw Error(JSON.stringify(answer));
  return { name: answer.name, data: Buffer.from(await answer.data.arrayBuffer()) };
}

const csv = { format: "csv", separator: ";", protect: true } as const;
const xlsx = { format: "xlsx", sheet: "Données" } as const;

/** Both copies, read again: the CSV by an independent parser, the workbook by SheetJS. */
async function reread(send: Send) {
  const text = await saved(send, csv);
  expect(Array.from(text.data.subarray(0, 3))).toEqual([0xef, 0xbb, 0xbf]);
  const book = XLSX.read((await saved(send, xlsx)).data);
  const sheet = book.Sheets["Données"] ?? {};
  const cell = (address: string) => {
    const { t, v } = sheet[address] as XLSX.CellObject;
    return [t, v];
  };
  const raw = XLSX.read(text.data.toString("utf8").slice(1), {
    type: "string",
    raw: true,
    FS: ";",
  });
  const again = raw.Sheets[raw.SheetNames[0] ?? ""] ?? {};
  const rows = XLSX.utils.sheet_to_json<string[]>(again, { header: 1, defval: "" });
  return { csv: text.data.toString("utf8"), rows, cell };
}

it("FICHE: les accents d'un fichier Windows-1252 ou UTF-8 sont intacts dans les deux copies", async () => {
  // é E9, œ 9C, € 80, ç E7 in Windows-1252.
  const ansi = Uint8Array.from(
    Buffer.from("Nom;Prix\r\nCaf\u00e9 c\u009cur gar\u00e7on;5 \u0080\r\n", "latin1"),
  );
  for (const content of [ansi, "Nom;Prix\nCafé cœur garçon;5 €\n"]) {
    const send = start();
    await open(send, content);
    const copy = await reread(send);
    expect(copy.csv).toBe("\ufeffNom;Prix\r\nCafé cœur garçon;5 €\r\n");
    expect(copy.rows[1]).toEqual(["Café cœur garçon", "5 €"]);
    expect(copy.cell("A2")).toEqual(["s", "Café cœur garçon"]);
  }
});

it("FICHE: un champ multiligne reste dans une seule cellule", async () => {
  const send = start();
  const report = await open(
    send,
    'Nom;Note;Ville\r\nAnne;"ligne 1\r\nligne ""2""; fin";Metz\r\nPaul;ok;Lyon\r\n',
  );
  expect(report).toMatchObject({ rowCount: 3, width: 3, short: 0, long: 0 });
  const copy = await reread(send);
  expect(copy.csv).toBe(
    '\ufeffNom;Note;Ville\r\nAnne;"ligne 1\nligne ""2""; fin";Metz\r\nPaul;ok;Lyon\r\n',
  );
  expect(copy.rows[1]).toEqual(["Anne", 'ligne 1\nligne "2"; fin', "Metz"]);
  expect(copy.cell("B2")).toEqual(["s", 'ligne 1\nligne "2"; fin']);
  expect(copy.cell("C3")).toEqual(["s", "Lyon"]);
});

it("FICHE: les virgules décimales deviennent des nombres dans le XLSX et restent telles quelles dans le CSV", async () => {
  const send = start();
  await open(send, "Article;Montant\nA;12,50\nB;1 234,56\nC;-0,75\n");
  const copy = await reread(send);
  expect(copy.csv).toBe("\ufeffArticle;Montant\r\nA;12,50\r\nB;1 234,56\r\nC;-0,75\r\n");
  expect(["B2", "B3", "B4"].map(copy.cell)).toEqual([
    ["n", 12.5],
    ["n", 1234.56],
    ["n", -0.75],
  ]);
  const settings = { ...defaultSettings, decimal: "point" as const };
  await send({ type: "diagnose", settings });
  const point = await reread(send);
  expect(point.csv).toBe("\ufeffArticle;Montant\r\nA;12.50\r\nB;1234.56\r\nC;-0.75\r\n");
  expect(point.cell("B3")).toEqual(["n", 1234.56]);
});

it("FICHE: les codes commençant par zéro restent en texte dans le XLSX et complets dans le CSV", async () => {
  const send = start();
  const report = await open(
    send,
    "Code postal;EAN;Quantité\n01000;3760123456789;5\n75001;0012345678905;12\n",
  );
  expect(report.columns.map(({ type }) => type)).toEqual(["text", "text", "number"]);
  const copy = await reread(send);
  expect(copy.rows.slice(1)).toEqual([
    ["01000", "3760123456789", "5"],
    ["75001", "0012345678905", "12"],
  ]);
  expect(["A2", "A3", "B2", "B3", "C2"].map(copy.cell)).toEqual([
    ["s", "01000"],
    ["s", "75001"],
    ["s", "3760123456789"],
    ["s", "0012345678905"],
    ["n", 5],
  ]);
});

it("names the copies and protects formulas in the CSV only", async () => {
  const send = start();
  const report = await open(send, "Nom;Note\nA;=1+1\n");
  expect(report.protectedCells).toEqual({
    count: 1,
    examples: [{ line: 2, before: "=1+1", after: "'=1+1" }],
  });
  const copy = await saved(send, csv);
  expect(copy.name).toBe("export mars-repare.csv");
  expect(copy.data.toString()).toContain("A;'=1+1");
  expect((await reread(send)).cell("B2")).toEqual(["s", "=1+1"]);
});

it("pages the irregular rows with the action applied to each", async () => {
  const send = start();
  const body = Array.from({ length: 30 }, (_, i) => (i % 2 ? "a;b;c" : i % 4 ? "x" : "1;2;3;4"));
  const report = await open(send, ["A;B;C", ...body].join("\n"), { longRows: { 2: "cut" } });
  expect(report).toMatchObject({ short: 7, long: 8, joinable: 0, undecided: 14 });
  expect(report.irregular.items).toHaveLength(10);
  expect(report.irregular.items[0]).toEqual({
    line: 2,
    fields: 4,
    raw: "1;2;3;4",
    after: "1;2;3",
    kind: "long",
    action: "cut",
  });
  const next = await send({ type: "irregular", page: 1 });
  expect(next.type === "irregular" && next.irregular.items).toHaveLength(5);
  expect(next.type === "irregular" && next.irregular.items[0]).toEqual({
    line: 22,
    fields: 4,
    raw: "1;2;3;4",
    after: "1;2;3;4",
    kind: "long",
    action: "keep",
  });
});

it("answers errors with a code and recovers with another choice", async () => {
  const send = start();
  await open(send, Uint8Array.from([0x4e, 0x3b, 0xe9, 10, 0x61, 0x3b, 0x62]));
  const refused = await send({
    type: "diagnose",
    settings: { ...defaultSettings, encoding: "utf-8" },
  });
  expect(refused).toMatchObject({ type: "error", code: "encoding", details: ["utf-8"] });
  expect(await send({ type: "irregular", page: 0 })).toMatchObject({
    type: "error",
    code: "empty",
  });
  expect(await send({ type: "diagnose", settings: defaultSettings })).toMatchObject({
    type: "report",
  });
  const large = new File([new Uint8Array(32 * 1024 * 1024 + 1)], "a.csv");
  expect(await send({ type: "open", file: large, settings: defaultSettings })).toMatchObject({
    code: "size",
  });
  expect(await send({ type: "export", output: csv, suffix: "" })).toMatchObject({ code: "empty" });
});

it("tells apart a file that vanished and an unexpected failure", async () => {
  const log = vi.spyOn(console, "error").mockImplementation(() => undefined);
  const send = start();
  const file = new File(["a"], "a.csv");
  for (const [error, code] of [
    [new DOMException("gone", "NotFoundError"), "changed"],
    [new RangeError("allocation"), "memory"],
    [new Error("bug"), "internal"],
  ] as const) {
    file.arrayBuffer = () => Promise.reject(error);
    expect(await send({ type: "open", file, settings: defaultSettings })).toMatchObject({ code });
  }
  expect(log).toHaveBeenCalledTimes(3);
  log.mockRestore();
});
