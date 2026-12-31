import { expect, type Page, test } from "@playwright/test";
import { readFile } from "node:fs/promises";
import { type CellObject, read, utils } from "xlsx";
import { en } from "../src/i18n/en";
import { fr } from "../src/i18n/fr";
import { accessible, fits, openApp } from "./helpers";

async function idle(page: Page) {
  await expect(page.getByTestId("status")).toHaveAttribute("data-busy", "false");
}

async function download(page: Page, format: "csv" | "xlsx") {
  const event = page.waitForEvent("download");
  await page.getByTestId("export-" + format).click();
  const file = await event;
  return { name: file.suggestedFilename(), bytes: await readFile(await file.path()) };
}

async function load(page: Page, name: string, content: Buffer | string) {
  const buffer = typeof content === "string" ? Buffer.from(content) : content;
  await page.getByTestId("file").setInputFiles({ name, mimeType: "text/csv", buffer });
  await idle(page);
}

const messages = { fr, en };

const cases = {
  fr: {
    csv: "commandes-repare.csv",
    xlsx: "commandes-repare.xlsx",
    decimal: "comma",
    // Lines 5, 6, 7, 8, 9 to 10 and 11 of the example, repaired by hand.
    lines: [
      "00129;Société du Port;Béziers;450,00;+33639980003;Payé",
      '00130;"Garage ""Le Relais""";Nîmes;78,25;+33639980004;Devis envoyé',
      "00131;Atelier Lune;Tours;1250,75;+33639980005;Payé",
      '00132;Boulangerie Petit;Lyon;64,00;+33639980006;"Pain; viennoiseries"',
      '00133;"Menuiserie\nRoux";Dijon;310,00;+33639980007;À livrer',
      "00134;Fleurs du Parc;Nantes;45,10;+33639980008;Facture à refaire",
    ],
    client: "Société Éclair",
  },
  en: {
    csv: "orders-repaired.csv",
    xlsx: "orders-repaired.xlsx",
    decimal: "point",
    lines: [
      "00129,Café du Port,Montréal,450.00,+12025550103,Paid",
      '00130,"Garage ""The Relay""",Austin,78.25,+12025550104,Quote sent',
      "00131,Moon Workshop,Tampa,1250.75,+12025550105,Paid",
      '00132,Little Bakery,Dallas,64.00,+12025550106,"Bread, pastries"',
      '00133,"Reed\nCarpentry",Omaha,310.00,+12025550107,To deliver',
      "00134,Park Flowers,Chicago,45.10,+12025550108,Invoice to redo",
    ],
    client: "Café Bright",
  },
} as const;

for (const language of ["fr", "en"] as const) {
  const expected = cases[language];
  test("repairs the example from diagnosis to both copies, " + language, async ({ page }, info) => {
    await openApp(page, language);
    await page.getByTestId("example").focus();
    await page.keyboard.press("Enter");
    await idle(page);
    for (const id of ["accents", "mojibake", "unclosed", "undoubled", "lineEndings", "codes"]) {
      await expect(page.getByTestId("finding-" + id)).toBeVisible();
    }
    // Nothing is applied to double-encoded text or to surplus cells without a choice.
    await expect(page.getByTestId("preview")).toContainText("Ã©");
    await expect(page.getByTestId("fix-mojibake")).not.toBeChecked();
    await accessible(page);
    await fits(page);

    await page.getByTestId("fix-mojibake").check();
    await page.getByTestId("row-8").selectOption("5");
    await page.getByTestId("row-9-join").click();
    await page.getByTestId("decimal-" + expected.decimal).click();
    await expect(page.getByTestId("row-10")).toHaveCount(0);
    await idle(page);
    await expect(page.getByTestId("preview")).not.toContainText("Ã©");
    // Seven corrections, no open decision, and the codes that a CSV cannot protect.
    const { summary } = messages[language].rx;
    await expect(page.getByTestId("summary")).toHaveText(
      summary.replace("{fixed}", "7").replace("{decide}", "0").replace("{check}", "1"),
    );
    // 11 records become 10 rows: the joined line break moves inside a cell.
    await expect(page.getByTestId("finding-lineEndings")).toContainText("CRLF × 10");
    await expect(page.getByTestId("finding-lineEndings")).toContainText("LF × 2");
    await accessible(page);
    await fits(page);
    await page.screenshot({
      path: `test-results/shots/${language}-${info.project.name}.png`,
      fullPage: true,
    });

    const csv = await download(page, "csv");
    expect(csv.name).toBe(expected.csv);
    expect(Array.from(csv.bytes.subarray(0, 3))).toEqual([0xef, 0xbb, 0xbf]);
    expect(csv.bytes.toString("utf8").split("\r\n").slice(3, 9)).toEqual(expected.lines);
    await expect(page.getByTestId("status")).toContainText(expected.csv);

    const xlsx = await download(page, "xlsx");
    expect(xlsx.name).toBe(expected.xlsx);
    const book = read(xlsx.bytes);
    const sheet = book.Sheets[messages[language].exports.sheet] ?? {};
    const cell = (address: string) => sheet[address] as CellObject;
    expect(cell("A2")).toMatchObject({ t: "s", v: "00127" });
    expect(cell("B2")).toMatchObject({ t: "s", v: expected.client });
    expect(cell("D2")).toMatchObject({ t: "n", v: 1234.5 });
    expect(cell("D6")).toMatchObject({ t: "n", v: 1250.75 });
    expect(cell("E2").t).toBe("s");
    expect(utils.decode_range(sheet["!ref"] ?? "A1").e).toEqual({ r: 9, c: 5 });
  });
}

test("reads a Windows-1252 file and lets the encoding be corrected", async ({ page }) => {
  await openApp(page);
  await load(page, "ansi.csv", Buffer.from("Nom;Ville\r\nZo\u00e9;N\u00eemes\r\n", "latin1"));
  await expect(page.getByTestId("finding-converted")).toContainText("Windows-1252");
  await expect(page.getByTestId("preview")).toContainText("Nîmes");
  await page.getByTestId("encoding").selectOption("utf-8");
  await expect(page.getByTestId("error")).toContainText("UTF-8");
  await accessible(page);
  await page.getByTestId("encoding").selectOption("auto");
  await expect(page.getByTestId("preview")).toContainText("Zoé");
  await expect(page.getByTestId("error")).toHaveCount(0);
});

test("reads files from DOS and from an old Mac once their encoding is chosen", async ({ page }) => {
  await openApp(page);
  const file = (e: number) => Buffer.from([...Buffer.from("Nom;Ville\nL"), e, 0x61, 0x3b, 0x58]);
  for (const [encoding, e] of [
    ["cp850", 0x82],
    ["macintosh", 0x8e],
  ] as const) {
    await load(page, encoding + ".csv", file(e));
    await expect(page.getByTestId("preview")).not.toContainText("Léa");
    await page.getByTestId("encoding").selectOption(encoding);
    await expect(page.getByTestId("preview")).toContainText("Léa");
  }
  await accessible(page);
  await page.screenshot({
    path: `test-results/encoding-${String(page.viewportSize()?.width)}.png`,
    fullPage: true,
  });
});

test("switches a correction off and shows its effect", async ({ page }) => {
  await openApp(page);
  await load(page, "quotes.csv", 'Nom;Prix\n"Ecran 24" large";2\nA;3\n');
  await expect(page.getByTestId("preview")).toContainText('Ecran 24" large');
  await page.getByTestId("fix-undoubled").uncheck();
  await expect(page.getByTestId("preview")).toContainText('Ecran 24 large"');
  await expect(page.getByTestId("finding-undoubled")).toContainText(messages.fr.rx.off);
});

test("writes the CSV with another separator, with and without formula protection", async ({
  page,
}, info) => {
  await openApp(page);
  await load(page, "formules.csv", "Nom;Note\nA;=1+1\n");
  await expect(page.getByTestId("protected")).toContainText("'=1+1");
  await accessible(page);
  await page
    .getByTestId("protected")
    .locator("..")
    .screenshot({ path: `test-results/shots/protect-${info.project.name}.png` });
  await page.getByTestId("csv-separator").selectOption("\t");
  expect((await download(page, "csv")).bytes.toString()).toBe("\ufeffNom\tNote\r\nA\t'=1+1\r\n");
  await page.getByTestId("protect").uncheck();
  expect((await download(page, "csv")).bytes.toString()).toBe("\ufeffNom\tNote\r\nA\t=1+1\r\n");
});

test("pages many irregular rows and keeps the page responsive on 50,000 rows", async ({ page }) => {
  await openApp(page);
  const rows = Array.from({ length: 50_000 }, (_, index) =>
    index % 4000 ? `C${String(index)};Orléans;1 234,50;01000` : "x;y;z;1;2",
  );
  await page.evaluate(() => {
    const state = { longest: 0 };
    Object.assign(window, { state });
    let previous = performance.now();
    const tick = () => {
      const now = performance.now();
      state.longest = Math.max(state.longest, now - previous);
      previous = now;
      setTimeout(tick, 5);
    };
    tick();
  });
  await load(page, "long.csv", "Client;Ville;Montant;Code\n" + rows.join("\n"));
  await expect(page.getByTestId("finding-irregular")).toContainText("13");
  await page.getByTestId("next-page").click();
  await expect(page.getByTestId("finding-irregular")).toContainText("11");
  await idle(page);
  await fits(page);
  const longest = await page.evaluate(
    () => (window as unknown as { state: { longest: number } }).state.longest,
  );
  expect(longest).toBeLessThan(1000);
});

test("stays usable at 320 CSS pixels with a diagnosis on screen", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 800 });
  await openApp(page);
  await page.getByTestId("example").click();
  await idle(page);
  await expect(page.getByTestId("prescription")).toBeVisible();
  // Every choice of three options or fewer is a set of buttons, easy to reach with a finger.
  const choices = page.locator(".choice button");
  await expect(choices.first()).toBeVisible();
  const heights = await choices.evaluateAll((all) =>
    all.map((button) => button.getBoundingClientRect().height),
  );
  expect(Math.min(...heights)).toBeGreaterThanOrEqual(44);
  await page.getByTestId("decimal-comma").focus();
  await page.keyboard.press("Space");
  await expect(page.getByTestId("decimal-comma")).toHaveAttribute("aria-pressed", "true");
  await idle(page);
  await expect(page.getByTestId("decimal-comma")).toBeFocused();
  await fits(page);
  await accessible(page);
});

test("opens quoted lines, then restores them on request", async ({ page }) => {
  await openApp(page);
  await load(page, "lignes.csv", '"Nom,Ville,Note"\n"Durand,Lyon,12"\n"""Petit, SA"",Nice,8"\n');
  await expect(page.getByTestId("finding-wrapped")).toContainText(fr.rx.fixed);
  const { bytes } = await download(page, "xlsx");
  const sheet = Object.values(read(bytes).Sheets)[0];
  expect(utils.sheet_to_json(sheet ?? {}, { header: 1 })).toEqual([
    ["Nom", "Ville", "Note"],
    ["Durand", "Lyon", 12],
    ["Petit, SA", "Nice", 8],
  ]);
  await page.getByTestId("fix-wrapped").uncheck();
  await idle(page);
  await expect(page.getByTestId("preview")).toContainText("Durand,Lyon,12");
});

test("joins amounts cut by their comma below a title line", async ({ page }) => {
  await openApp(page);
  const lines = [
    "Export du 12/03/2025",
    "Nom,Prix,Ville",
    "A,12,50,Lyon",
    "B,3,20,Nice",
    "C,4,Metz",
  ];
  await load(page, "prix.csv", lines.join("\n"));
  await expect(page.getByTestId("finding-above")).toContainText(fr.rx.decide);
  await expect(page.getByTestId("preview").locator("thead")).toContainText("Prix");
  await expect(page.getByTestId("preview").locator("tbody")).toContainText("Export du");
  await page.getByTestId("fix-above").check();
  await idle(page);
  await expect(page.getByTestId("cut")).toContainText("Prix");
  await page.getByTestId("long-all").selectOption("decimals");
  await idle(page);
  await expect(page.getByTestId("finding-irregular")).toContainText(fr.rx.fixed);
  await fits(page);
  await accessible(page);
  const { bytes } = await download(page, "csv");
  expect(bytes.toString("utf8")).toBe(
    '\ufeffNom,Prix,Ville\r\nA,"12,50",Lyon\r\nB,"3,20",Nice\r\nC,4,Metz\r\n',
  );
});

test("warns about dates and rounded codes, and writes amounts as numbers", async ({ page }) => {
  await openApp(page);
  const text = "Taille;EAN;Prix\n10-12;3,60052E+12;1 234,50 €\nMAR1;3,60053E+12;-2,00 €\n";
  await load(page, "codes.csv", text);
  await expect(page.getByTestId("finding-codes")).toContainText(fr.findings.codesDate);
  await expect(page.getByTestId("finding-rounded")).toContainText("3,60052E+12");
  const { bytes } = await download(page, "xlsx");
  const sheet = Object.values(read(bytes).Sheets)[0];
  expect(utils.sheet_to_json(sheet ?? {}, { header: 1 })[1]).toEqual([
    "10-12",
    "3,60052E+12",
    1234.5,
  ]);
});

test("asks how to read uncertain numbers before writing them", async ({ page }) => {
  await openApp(page);
  await load(page, "poids.csv", "Produit;Poids;Prix\nA;1.234;12,50\nB;2.500;3,10\n");
  await expect(page.getByTestId("finding-decimals")).toContainText(fr.rx.decide);
  const weight = async () => {
    const { bytes } = await download(page, "xlsx");
    const sheet = Object.values(read(bytes).Sheets)[0];
    return utils.sheet_to_json<unknown[]>(sheet ?? {}, { header: 1 })[1]?.[1];
  };
  expect(await weight()).toBe("1.234");
  await page.getByTestId("uncertain-thousands").click();
  await idle(page);
  expect(await weight()).toBe(1234);
  await page.getByTestId("uncertain-fraction").click();
  await idle(page);
  expect(await weight()).toBe(1.234);
  await fits(page);
  await accessible(page);
});

test("keeps amounts as numbers around missing values, and says why a column is text", async ({
  page,
}) => {
  await openApp(page);
  await load(page, "manques.csv", "Nom;Montant;Prix\nA;12,50;1,5\nB;-;offert\nC;13,75;2,5\n");
  await expect(page.getByTestId("columns")).toContainText(fr.columns.mixed.replace("{n}", "1"));
  const { bytes } = await download(page, "xlsx");
  const sheet = Object.values(read(bytes).Sheets)[0];
  expect(utils.sheet_to_json(sheet ?? {}, { header: 1 }).slice(1)).toEqual([
    ["A", 12.5, "1,5"],
    ["B", "-", "offert"],
    ["C", 13.75, "2,5"],
  ]);
});

test("reports lines swallowed by a quote", async ({ page }) => {
  await openApp(page);
  const lines = ["Réf;Produit;Ville;Prix", "001;Vis;Lyon;2,10", '002;"Fleurs;Nantes;45,10'];
  lines.push('003;Écran 24";x;7', "004;Clou;Metz;1,00");
  await load(page, "pouce.csv", lines.join("\n"));
  await expect(page.getByTestId("finding-merged")).toContainText(fr.rx.check);
  await fits(page);
  await accessible(page);
});

test("asks before opening quoted lines that may be plain values", async ({ page }) => {
  await openApp(page);
  await load(page, "contacts.csv", 'Contact\n"Dupont,Jean"\n"Martin,Luc"\n"Durand,Anne"\n');
  await expect(page.getByTestId("finding-wrapped")).toContainText(fr.rx.decide);
  await expect(page.getByTestId("fix-wrapped")).not.toBeChecked();
  await expect(page.getByTestId("preview")).toContainText("Dupont,Jean");
  await page.getByTestId("fix-wrapped").check();
  await idle(page);
  await expect(page.getByTestId("finding-wrapped")).toContainText(fr.rx.fixed);
  await expect(page.getByTestId("preview")).not.toContainText("Dupont,Jean");
  await accessible(page);
});
