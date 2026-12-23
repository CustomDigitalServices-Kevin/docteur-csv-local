// Time the built tool in Chromium. Start `npm run serve:dist` first.
import { chromium } from "@playwright/test";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { performance } from "node:perf_hooks";
import tool from "../tool.json" with { type: "json" };

const url = `http://127.0.0.1:${tool.port}/outils/${tool.slug}/app/?lang=fr`;

function sample(count) {
  const lines = ["Client;Ville;Date;Montant;Code;Téléphone;Quantité;Note"];
  for (let i = 0; i < count; i++) {
    const amount = "1 234," + String(10 + (i % 90));
    const note = '"Produit ' + String(i % 1000) + ', été"';
    lines.push(
      `C${i};Orléans;25/12/2025;${amount};0${1000 + (i % 9000)};+33639980001;${i % 100};${note}`,
    );
  }
  return Buffer.from(lines.join("\r\n"));
}

/** Longest time during which the page could not answer. */
async function watch(page) {
  await page.evaluate(() => {
    let previous = globalThis.performance.now();
    globalThis.longest = 0;
    const tick = () => {
      const now = globalThis.performance.now();
      globalThis.longest = Math.max(globalThis.longest, now - previous);
      previous = now;
      setTimeout(tick, 1);
    };
    tick();
  });
}

async function save(page, format) {
  const start = performance.now();
  const event = page.waitForEvent("download");
  await page.getByTestId("export-" + format).click();
  await event;
  return Math.round(performance.now() - start);
}

async function measure(page, count) {
  const buffer = sample(count);
  // A path spares the page the transfer of the bytes by Playwright, which would block it.
  const path = join(folder, count + ".csv");
  writeFileSync(path, buffer);
  await page.goto(url);
  await page.getByTestId("ready").waitFor();
  await watch(page);
  const start = performance.now();
  await page.getByTestId("file").setInputFiles(path);
  await page.getByTestId("prescription").waitFor();
  const diagnosisMs = Math.round(performance.now() - start);
  const csvMs = await save(page, "csv");
  const xlsxMs = await save(page, "xlsx");
  const blockedMs = Math.round(await page.evaluate(() => globalThis.longest));
  return { rows: count, bytes: buffer.length, diagnosisMs, csvMs, xlsxMs, blockedMs };
}

const folder = mkdtempSync(join(tmpdir(), "docteur-csv-"));
const browser = await chromium.launch();
try {
  for (const count of [50_000, 100_000, 249_000]) {
    const page = await browser.newPage();
    page.setDefaultTimeout(120_000);
    console.log(JSON.stringify(await measure(page, count)));
    await page.close();
  }
} finally {
  await browser.close();
  rmSync(folder, { recursive: true });
}
