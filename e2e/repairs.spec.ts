import { expect, test } from "@playwright/test";
import { read, utils } from "xlsx";
import { fr } from "../src/i18n/fr";
import { accessible, download, fits, idle, load, openApp } from "./helpers";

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
