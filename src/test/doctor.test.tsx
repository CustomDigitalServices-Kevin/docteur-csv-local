// @vitest-environment happy-dom
import { act, cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { LocaleProvider } from "../i18n/LocaleProvider";
import { LOCALE_STORAGE_KEY, messages } from "../i18n/messages";
import { App } from "../ui/App";
import type { Request, Response } from "../workers/protocol";
import { createSession } from "../workers/session";

// The real session answers, but the test decides when each answer reaches the page.
const requests: Request[] = [];
let answers: Response[] = [];
let deliver: (response: Response) => void;
let crash: (error: Error) => void;
vi.mock("../workers/doctor.worker?worker&inline", () => ({
  default: class {
    onmessage?: (message: { data: Response }) => void;
    onerror?: (error: Error) => void;
    terminate = vi.fn();
    private readonly handle = createSession((response) => answers.push(response));

    constructor() {
      deliver = (data) => {
        act(() => this.onmessage?.({ data }));
      };
      crash = (error) => {
        act(() => this.onerror?.(error));
      };
    }

    postMessage(request: Request) {
      requests.push(request);
      void this.handle(request);
    }
  },
}));

beforeEach(() => {
  localStorage.setItem(LOCALE_STORAGE_KEY, "fr");
  requests.length = 0;
  answers = [];
  render(
    <LocaleProvider>
      <App />
    </LocaleProvider>,
  );
});
afterEach(() => {
  cleanup();
  localStorage.clear();
  vi.restoreAllMocks();
});

async function answer(count: number) {
  await vi.waitFor(() => {
    expect(answers).toHaveLength(count);
  });
}

async function load(content: string) {
  await userEvent.upload(screen.getByTestId("file"), new File([content], "a.csv"));
  await answer(1);
  for (const response of answers) deliver(response);
}

test("ignores an answer older than the latest choice", async () => {
  await load("Nom;Prix\nA;1,5\nB;2,5\n");
  await userEvent.click(screen.getByTestId("decimal-point"));
  await userEvent.click(screen.getByTestId("decimal-comma"));
  await answer(3);
  expect(requests.map(({ id }) => id)).toEqual([1, 2, 3]);
  const [, point, comma] = answers;
  if (!point || !comma) throw Error("Missing answers");
  deliver(point);
  expect(screen.getByTestId("status").dataset.busy).toBe("true");
  expect(screen.getByTestId("preview").textContent).not.toContain("1.5");
  deliver(comma);
  expect(screen.getByTestId("status").dataset.busy).toBe("false");
  expect(screen.getByTestId("decimal-comma").getAttribute("aria-pressed")).toBe("true");
});

test("shows three options or fewer as buttons and longer lists as a menu", async () => {
  await load("Nom;Prix\nA;1,5\nB\nC;2,5;x\n");
  const pressed = (name: string) =>
    within(screen.getByRole("group", { name }))
      .getAllByRole("button")
      .map((button) => [button.textContent, button.getAttribute("aria-pressed")]);
  const { irregular, columns, findings } = messages.fr;
  const short = [
    [irregular.pad, "true"],
    [irregular.keepShort, "false"],
  ];
  expect(pressed(irregular.short)).toEqual(short);
  expect(pressed("Correction de la ligne 3")).toEqual(short);
  expect(pressed("Type de la colonne Prix")).toEqual([
    [columns.text, "false"],
    [columns.number, "true"],
  ]);
  expect(pressed(findings.decimalsSelect)).toEqual([
    [findings.keep, "true"],
    [findings.comma, "false"],
    [findings.point, "false"],
  ]);
  // Two columns make four choices for a long line.
  expect(screen.getByTestId("long-all").tagName).toBe("SELECT");
  for (const menu of screen.getAllByRole("combobox")) {
    expect(menu.querySelectorAll("option").length).toBeGreaterThan(3);
  }

  await userEvent.click(screen.getByTestId("type-1-text"));
  await userEvent.click(screen.getByTestId("row-3-keep"));
  await answer(3);
  const last = requests.at(-1);
  expect(last).toMatchObject({
    type: "diagnose",
    settings: { types: { 1: "text" }, shortRows: { 3: "keep" } },
  });
});

test("keeps the diagnosis when an export is refused and offers the CSV", async () => {
  await load("Nom;Note\nA;" + "a".repeat(32_768) + "\n");
  await userEvent.click(screen.getByTestId("export-xlsx"));
  await answer(2);
  const refused = answers[1];
  if (!refused) throw Error("Missing answer");
  deliver(refused);
  expect(screen.getByTestId("error").textContent).toContain("B2");
  expect(screen.getByTestId("export-csv")).toBeTruthy();
});

test("explains a stopped engine and an unreadable file", async () => {
  vi.spyOn(console, "error").mockImplementation(() => undefined);
  await load("PK\u0003\u0004 workbook");
  expect(screen.getByTestId("error").textContent).toBe(messages.fr.errors.workbook);
  expect(screen.queryByTestId("reading")).toBeNull();
  crash(new Error("stopped"));
  expect(screen.getByTestId("error").textContent).toBe(messages.fr.errors.worker);
});
