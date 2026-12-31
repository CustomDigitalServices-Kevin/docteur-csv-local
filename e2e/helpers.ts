import { readFile } from "node:fs/promises";
import { expect, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

export async function openApp(page: Page, language: "fr" | "en" = "fr") {
  await page.goto("./?lang=" + language);
  await expect(page.getByTestId("ready")).toBeVisible();
  await expect(page.locator("html")).toHaveAttribute("lang", language);
}

export async function fits(page: Page) {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);
}

export async function accessible(page: Page) {
  const { violations } = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
    .analyze();
  expect(violations.map((item) => item.id + " " + item.nodes.map((n) => n.html).join())).toEqual(
    [],
  );
}

export async function idle(page: Page) {
  await expect(page.getByTestId("status")).toHaveAttribute("data-busy", "false");
}

export async function download(page: Page, format: "csv" | "xlsx") {
  const event = page.waitForEvent("download");
  await page.getByTestId("export-" + format).click();
  const file = await event;
  return { name: file.suggestedFilename(), bytes: await readFile(await file.path()) };
}

export async function load(page: Page, name: string, content: Buffer | string) {
  const buffer = typeof content === "string" ? Buffer.from(content) : content;
  await page.getByTestId("file").setInputFiles({ name, mimeType: "text/csv", buffer });
  await idle(page);
}
