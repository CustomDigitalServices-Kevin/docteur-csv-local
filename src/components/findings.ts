import type { EolCount } from "../core/analyze";
import type { Settings } from "../core/model";
import type { Messages } from "../i18n/messages";
import { fill } from "../i18n/fill";
import type { ShownExample } from "./Examples";
import type { Report } from "../workers/protocol";

export type State = "fixed" | "decide" | "check" | "off";
type Toggle =
  "mojibake" | "sepLine" | "wrapped" | "removeTop" | "unclosed" | "undoubled" | "lineEndings";

export interface Entry {
  id: string;
  state: State;
  title: string;
  help: string[];
  count?: string;
  total?: number;
  /** The count is about cells, not lines. */
  cells?: true;
  examples?: ShownExample[];
  headings?: [string, string];
  toggle?: { key: Toggle; label: string };
  decimal?: true;
  uncertain?: true;
}

interface Input {
  report: Report;
  t: Messages;
  language: string;
}

function eols({ crlf, lf, cr }: EolCount) {
  const parts = [
    [crlf, "CRLF"],
    [lf, "LF"],
    [cr, "CR"],
  ] as const;
  return parts.flatMap(([count, name]) => (count ? [name + " × " + String(count)] : [])).join(", ");
}

function kinds({ crlf, lf, cr }: EolCount) {
  return [crlf, lf, cr].filter(Boolean).length;
}

/** LF is what Excel writes inside a cell: any other line break there is rewritten. */
function hasOneEol({ recordEols, innerEols }: Report) {
  return kinds(recordEols) < 2 && !innerEols.crlf && !innerEols.cr;
}

function encodingEntries({ report, t }: Input): (Entry | null)[] {
  const { findings, encoding, fallback, invalidLine } = report;
  const values = { encoding: t.encodings[encoding], line: String(invalidLine) };
  const count = (n: number) => fill(t.rx.count, { n: String(n) });
  return [
    encoding === "utf-8"
      ? null
      : {
          id: "converted",
          state: fallback ? "check" : "fixed",
          title: t.findings.converted,
          help: [fill(fallback ? t.findings.fallbackHelp : t.findings.convertedHelp, values)],
        },
    findings.accents.count
      ? {
          id: "accents",
          state: "fixed",
          title: t.findings.accents,
          help: [t.findings.accentsHelp],
          count: count(findings.accents.count),
          total: findings.accents.count,
          examples: findings.accents.examples,
          headings: [t.findings.accentsBefore, t.after],
        }
      : null,
    findings.mojibake.count
      ? {
          id: "mojibake",
          state: report.settings.mojibake ? "fixed" : "decide",
          title: t.findings.mojibake,
          help: [t.findings.mojibakeHelp],
          count: count(findings.mojibake.count),
          total: findings.mojibake.count,
          examples: findings.mojibake.examples,
          toggle: { key: "mojibake", label: t.findings.mojibakeToggle },
        }
      : null,
    findings.lost.count
      ? {
          id: "lost",
          state: "check",
          title: t.findings.lost,
          help: [t.findings.lostHelp],
          count: count(findings.lost.count),
        }
      : null,
  ];
}

function eolEntry({ report, t }: Input): Entry | null {
  const { recordEols, innerEols, settings, rowCount, joined } = report;
  if (hasOneEol(report)) return null;
  const inner = innerEols.crlf + innerEols.lf + innerEols.cr;
  const examples = [
    {
      line: 0,
      where: t.findings.eolRecords,
      before: eols(recordEols),
      after: "CRLF × " + String(rowCount),
    },
  ];
  if (inner + joined) {
    const after = "LF × " + String(inner + joined);
    examples.push({ line: 0, where: t.findings.eolInner, before: eols(innerEols) || "0", after });
  }
  return {
    id: "lineEndings",
    state: settings.lineEndings ? "fixed" : "off",
    title: t.findings.eol,
    help: [t.findings.eolHelp],
    examples,
    toggle: { key: "lineEndings", label: t.findings.eolToggle },
  };
}

function structureEntries(input: Input): (Entry | null)[] {
  const { report, t } = input;
  const { findings, settings, sepLine } = report;
  const state = (key: keyof Settings): State => (settings[key] ? "fixed" : "off");
  const quotes = (["unclosed", "undoubled"] as const).map((key): Entry | null =>
    findings[key].count
      ? {
          id: key,
          state: state(key),
          title: t.findings[key],
          help: [t.findings[`${key}Help`]],
          count: fill(t.rx.count, { n: String(findings[key].count) }),
          total: findings[key].count,
          examples: findings[key].examples,
          toggle: { key, label: t.findings[`${key}Toggle`] },
        }
      : null,
  );
  return [
    sepLine
      ? {
          id: "sepLine",
          state: state("sepLine"),
          title: t.findings.sepLine,
          help: [t.findings.sepLineHelp],
          examples: [{ line: 1, before: "sep=" + sepLine, after: t.removed }],
          toggle: { key: "sepLine", label: t.findings.sepLineToggle },
        }
      : null,
    ...quotes,
    eolEntry(input),
  ];
}

function codesEntry({ report, t, language }: Input): Entry | null {
  const { count, examples } = report.findings.codes;
  if (!count) return null;
  return {
    id: "codes",
    state: "check",
    title: t.findings.codes,
    help: [t.findings.codesHelp],
    count: fill(t.rx.cells, { n: String(count) }),
    total: count,
    cells: true,
    examples: examples.map(({ before, date, ...example }) => ({
      ...example,
      before: date ? t.findings.codesDate : language === "fr" ? before.replace(".", ",") : before,
    })),
    headings: [t.findings.codesBefore, t.findings.codesAfter],
  };
}

function roundedEntry({ report, t }: Input): Entry | null {
  const { count, examples } = report.findings.rounded;
  if (!count) return null;
  return {
    id: "rounded",
    state: "check",
    title: t.findings.rounded,
    help: [t.findings.roundedHelp],
    count: fill(t.rx.cells, { n: String(count) }) + " " + examples.map((e) => e.before).join(" ; "),
  };
}

function layoutEntries({ report, t }: Input): (Entry | null)[] {
  const { findings, settings } = report;
  const { wrapped, above } = findings;
  const count = (n: number) => fill(t.rx.count, { n: String(n) });
  return [
    wrapped.count
      ? {
          id: "wrapped",
          state: settings.wrapped ? "fixed" : "off",
          title: t.findings.wrapped,
          help: [t.findings.wrappedHelp],
          count: count(wrapped.count),
          total: wrapped.count,
          examples: wrapped.examples,
          toggle: { key: "wrapped", label: t.findings.wrappedToggle },
        }
      : null,
    above.count
      ? {
          id: "above",
          state: settings.removeTop ? "fixed" : "decide",
          title: t.findings.above,
          help: [t.findings.aboveHelp],
          count: count(above.count),
          total: above.count,
          examples: above.examples.map((example) => ({
            ...example,
            after: settings.removeTop ? t.removed : example.after,
          })),
          toggle: { key: "removeTop", label: t.findings.aboveToggle },
        }
      : null,
  ];
}

function decimalsEntry({ report, t }: Input): Entry | null {
  const { comma, point, ambiguous } = report.numberCells;
  if (!comma && !point && !ambiguous) return null;
  const { count, examples } = report.findings.decimals;
  const { decimal, uncertain } = report.settings;
  const unread = ambiguous > 0 && uncertain === "keep";
  const chosen = decimal !== "keep" || ambiguous > 0;
  const values = { comma: String(comma), point: String(point), ambiguous: String(ambiguous) };
  const help = [fill(t.findings.decimalsHelp, values)];
  if (ambiguous) help.push(t.findings.ambiguousHelp);
  return {
    id: "decimals",
    state: unread ? "decide" : chosen ? "fixed" : comma && point ? "decide" : "off",
    title: t.findings.decimals,
    help,
    decimal: true,
    ...(ambiguous ? { uncertain: true as const } : {}),
    cells: true,
    ...(count ? { count: fill(t.rx.cells, { n: String(count) }), total: count, examples } : {}),
  };
}

function blankEntry({ report, t }: Input): Entry | null {
  const { count, examples } = report.findings.blank;
  if (!count) return null;
  return {
    id: "blank",
    state: "check",
    title: t.findings.blank,
    help: [fill(t.findings.blankHelp, { line: String(examples[0]?.line ?? "") })],
    count: fill(t.rx.count, { n: String(count) }),
  };
}

export function listEntries(input: Input): Entry[] {
  const values = [codesEntry(input), roundedEntry(input), decimalsEntry(input), blankEntry(input)];
  return [
    ...encodingEntries(input),
    ...layoutEntries(input),
    ...structureEntries(input),
    ...values,
  ].filter((entry) => entry !== null);
}

/** Names of the checks that found nothing. */
export function healthyChecks({ report, t }: Input) {
  const { findings, encoding, separated, numberCells } = report;
  const checks: [boolean, string][] = [
    [encoding === "utf-8" && !findings.accents.count && !findings.lost.count, t.findings.encoding],
    [!findings.mojibake.count, t.findings.mojibake],
    [separated, t.reading.separator],
    [!findings.unclosed.count, t.findings.unclosed],
    [!findings.undoubled.count, t.findings.undoubled],
    [!report.short && !report.long, t.findings.irregular],
    [hasOneEol(report), t.findings.eol],
    [!findings.codes.count, t.findings.codes],
    [!numberCells.comma && !numberCells.point && !numberCells.ambiguous, t.findings.decimals],
  ];
  return checks.filter(([healthy]) => healthy).map(([, name]) => name);
}
