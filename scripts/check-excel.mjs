// Windows with Excel only. Export copies from the built tool, open them in the real Excel and
// compare the cells. Run `npm run build` first. Results are kept in docs/bench.md.
import { chromium } from "@playwright/test";
import { execFileSync, spawn } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import tool from "../tool.json" with { type: "json" };

const url = `http://127.0.0.1:${tool.port}/outils/${tool.slug}/app/?lang=fr`;
const local = (name) => fileURLToPath(new URL(name, import.meta.url));

// Fictional rows. The formulas are harmless sums.
const source = [
  "Code;Client;Date;Numéro long;Téléphone;Montant;Note;Taille;Prix;Taux;Solde",
  '00127;Société Éclair;25/12/2025;1234567890123456789;+33639980001;1234,50;"Pain; ""bio""";10-12;1 234,50 €;12,5 %;12,50-',
  "00128;Zoë Müller;2025-12-25;123456789012;+33639980002;89,90;=1+1;MAR1;-3,20 €;7 %;1.234,56-",
  "00129;Cœur & Forêt €;01/02/2026;1234567890123456;+33639980003;450,00;+1+1;1/2;5 €;0,5 %;2,00",
  "00130;Garage Nîmes;03/04/2026;9876543210987654;+33639980004;78,25;-2+3;12NOV;6 €;100 %;3,00",
  "00131;Atelier Ça;05/06/2026;1111222233334444;+33639980005;64,00;@SUM(1);16:9;7,10 €;1 %;4,00",
].join("\r\n");

const text = (value) => ({ value, formula: false, type: "String" });
const number = (value) => ({ value, formula: false, type: "Double" });

// What the tool promises. A difference is a failure.
const accents = { B2: "Société Éclair", B3: "Zoë Müller", B4: "Cœur & Forêt €", B6: "Atelier Ça" };
const readable = { D1: "Numéro long", ...accents, G2: 'Pain; "bio"' };
const promised = {
  "xlsx.xlsx": {
    ...mapText(readable),
    ...mapText({ A2: "00127", A6: "00131", E2: "+33639980001" }),
    ...mapText({ D2: "1234567890123456789", D3: "123456789012", D4: "1234567890123456" }),
    // The README says that dates stay as text.
    ...mapText({ C2: "25/12/2025", C3: "2025-12-25" }),
    F2: number(1234.5),
    F6: number(64),
    ...mapText({ G3: "=1+1", G4: "+1+1", G5: "-2+3", G6: "@SUM(1)" }),
    ...mapText({ H2: "10-12", H3: "MAR1", H4: "1/2", H5: "12NOV", H6: "16:9" }),
    ...{ I2: number(1234.5), I3: number(-3.2), J2: number(0.125), J3: number(0.07) },
    ...{ K2: number(-12.5), K3: number(-1234.56) },
  },
  "protected.csv": {
    ...mapText(readable),
    F2: number(1234.5),
    ...mapText({ G3: "'=1+1", G4: "'+1+1", G5: "'-2+3", G6: "'@SUM(1)" }),
  },
  "plain.csv": mapText(readable),
};

// Damage that a CSV cannot prevent, as announced by the tool. A difference is only reported.
const damage = {
  A2: number(127),
  C2: number(46016),
  C3: number(46016),
  D2: number(1234567890123450000),
  D3: number(123456789012),
  D4: number(1234567890123450),
  E2: number(33639980001),
  // The day depends on the year of the test: only the type is compared.
  ...Object.fromEntries(["H2", "H3", "H4", "H5", "H6"].map((ref) => [ref, { type: "Double" }])),
  I2: number(1234.5),
  J2: number(0.125),
  ...mapText({ K2: "12,50-" }),
};
const announced = {
  "protected.csv": damage,
  "plain.csv": {
    G3: { value: 2, formula: true },
    G4: { value: 2, formula: true },
    G5: { value: 1, formula: true },
    G6: { formula: true },
  },
};

function mapText(cells) {
  return Object.fromEntries(Object.entries(cells).map(([ref, value]) => [ref, text(value)]));
}

async function save(page, format, path) {
  const download = page.waitForEvent("download");
  await page.getByTestId("export-" + format).click();
  await (await download).saveAs(path);
}

async function exportTo(folder) {
  const server = spawn(process.execPath, [local("serve-dist.mjs")], { stdio: "ignore" });
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage();
    for (let tries = 0; ; tries++) {
      const answer = await page.goto(url).catch(() => null);
      if (answer?.ok()) break;
      if (tries === 20) throw Error("The built tool does not answer on " + url);
      await new Promise((resolve) => setTimeout(resolve, 250));
    }
    const file = { name: "essai.csv", mimeType: "text/csv", buffer: Buffer.from(source) };
    await page.getByTestId("file").setInputFiles(file);
    await page.getByTestId("prescription").waitFor();
    await save(page, "xlsx", join(folder, "xlsx.xlsx"));
    await save(page, "csv", join(folder, "protected.csv"));
    await page.getByTestId("protect").uncheck();
    await save(page, "csv", join(folder, "plain.csv"));
  } finally {
    await browser.close();
    server.kill();
  }
}

function readInExcel(folder) {
  const script = ["-File", local("read-excel.ps1"), "-Folder", folder];
  const command = ["-NoProfile", "-ExecutionPolicy", "Bypass", ...script];
  try {
    return JSON.parse(
      execFileSync("powershell", command, { encoding: "utf8", timeout: 120_000 }).trim(),
    );
  } finally {
    // The file remains only if the reader was cut before it could close its own Excel.
    const pidFile = join(folder, "excel.pid");
    if (existsSync(pidFile)) process.kill(Number(readFileSync(pidFile, "utf8")));
  }
}

function compare(files, expectations, failure) {
  let different = 0;
  for (const [name, expected] of Object.entries(expectations)) {
    const cells = files.find((file) => file.name === name)?.cells ?? [];
    for (const [ref, wanted] of Object.entries(expected)) {
      const cell = cells.find((item) => item.ref === ref) ?? {};
      const same = Object.entries(wanted).every(([key, value]) => cell[key] === value);
      if (!same) different++;
      const { value, type, formula, text: shown } = cell;
      console.log(
        same ? "OK  " : failure,
        name,
        ref,
        JSON.stringify({ value, type, formula, shown }),
      );
      if (!same) console.log("     expected", JSON.stringify(wanted));
    }
  }
  return different;
}

const folder = mkdtempSync(join(tmpdir(), "docteur-csv-excel-"));
try {
  await exportTo(folder);
  const { version, list, decimal, files } = readInExcel(folder);
  console.log(`Excel ${version}, list separator "${list}", decimal mark "${decimal}"`);
  console.log("\nPromised by the tool");
  const failed = compare(files, promised, "FAIL");
  console.log("\nDamage announced for a CSV");
  const surprises = compare(files, announced, "DIFF");
  console.log(`\n${failed} broken promises, ${surprises} differences from the announced damage`);
  process.exitCode = failed ? 1 : 0;
} finally {
  rmSync(folder, { recursive: true });
}
