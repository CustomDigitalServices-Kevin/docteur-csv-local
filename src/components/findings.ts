import type { EolCount } from "../core/analyze";
import type { Example, Settings } from "../core/model";
import type { Messages } from "../i18n/messages";
import { fill } from "../i18n/fill";
import type { Report } from "../workers/protocol";

export type State = "fixed" | "decide" | "check" | "off";
type Toggle = "mojibake" | "sepLine" | "unclosed" | "undoubled" | "lineEndings";

export interface Entry {
  id: string;
  state: State;
  title: string;
  help: string[];
  count?: string;
  total?: number;
  /** The count is about cells, not lines. */
  cells?: true;
  examples?: Example[];
  headings?: [string, string];
  toggle?: { key: Toggle; label: string };
  decimal?: true;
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

function structureEntries({ report, t }: Input): (Entry | null)[] {
  const { findings, settings, sepLine, recordEols, innerEols } = report;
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
  const mixed = kinds(recordEols) > 1 || kinds(innerEols) > 1;
  const inner = eols(innerEols) || "0";
  return [
    sepLine
      ? {
          id: "sepLine",
          state: state("sepLine"),
          title: t.findings.sepLine,
          help: [t.findings.sepLineHelp],
          toggle: { key: "sepLine", label: t.findings.sepLineToggle },
        }
      : null,
    ...quotes,
    mixed
      ? {
          id: "lineEndings",
          state: state("lineEndings"),
          title: t.findings.eol,
          help: [fill(t.findings.eolHelp, { records: eols(recordEols), inner })],
          toggle: { key: "lineEndings", label: t.findings.eolToggle },
        }
      : null,
  ];
}

function valueEntries({ report, t, language }: Input): (Entry | null)[] {
  const { findings, settings, numberCells } = report;
  const { comma, point, ambiguous } = numberCells;
  const local = ({ before, ...example }: Example) => ({
    ...example,
    before: language === "fr" ? before.replace(".", ",") : before,
  });
  const undecided = (comma > 0 && point > 0) || ambiguous > 0;
  const values = { comma: String(comma), point: String(point), ambiguous: String(ambiguous) };
  const { decimals, codes, blank } = findings;
  return [
    codes.count
      ? {
          id: "codes",
          state: "check",
          title: t.findings.codes,
          help: [t.findings.codesHelp],
          count: fill(t.rx.cells, { n: String(codes.count) }),
          total: codes.count,
          cells: true,
          examples: codes.examples.map(local),
          headings: [t.findings.codesBefore, t.findings.codesAfter],
        }
      : null,
    comma || point || ambiguous
      ? {
          id: "decimals",
          state: settings.decimal !== "keep" ? "fixed" : undecided ? "decide" : "off",
          title: t.findings.decimals,
          help: [
            fill(t.findings.decimalsHelp, values),
            ...(ambiguous ? [t.findings.ambiguousHelp] : []),
          ],
          decimal: true,
          ...(decimals.count
            ? {
                count: fill(t.rx.cells, { n: String(decimals.count) }),
                total: decimals.count,
                cells: true,
                examples: decimals.examples,
              }
            : {}),
        }
      : null,
    blank.count
      ? {
          id: "blank",
          state: "check",
          title: t.findings.blank,
          help: [fill(t.findings.blankHelp, { line: String(blank.examples[0]?.line ?? "") })],
          count: fill(t.rx.count, { n: String(blank.count) }),
        }
      : null,
  ];
}

export function listEntries(input: Input): Entry[] {
  const list = [...encodingEntries(input), ...structureEntries(input), ...valueEntries(input)];
  return list.filter((entry) => entry !== null);
}

/** Names of the checks that found nothing. */
export function healthyChecks({ report, t }: Input) {
  const { findings, encoding, separated, numberCells, recordEols, innerEols } = report;
  const checks: [boolean, string][] = [
    [encoding === "utf-8" && !findings.accents.count && !findings.lost.count, t.findings.encoding],
    [!findings.mojibake.count, t.findings.mojibake],
    [separated, t.reading.separator],
    [!findings.unclosed.count, t.findings.unclosed],
    [!findings.undoubled.count, t.findings.undoubled],
    [!report.short && !report.long, t.findings.irregular],
    [kinds(recordEols) < 2 && kinds(innerEols) < 2, t.findings.eol],
    [!findings.codes.count, t.findings.codes],
    [!numberCells.comma && !numberCells.point && !numberCells.ambiguous, t.findings.decimals],
  ];
  return checks.filter(([healthy]) => healthy).map(([, name]) => name);
}
