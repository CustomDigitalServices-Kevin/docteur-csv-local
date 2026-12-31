import { hasOneEol, type Input } from "./findings";

/** Names of the checks that found nothing. */
export function healthyChecks({ report, t }: Input) {
  const { findings, encoding, separated, numberCells } = report;
  const checks: [boolean, string][] = [
    [encoding === "utf-8" && !findings.accents.count && !findings.lost.count, t.findings.encoding],
    [!findings.mojibake.count, t.findings.mojibake],
    [separated, t.reading.separator],
    [!findings.unclosed.count && !findings.merged.count, t.findings.unclosed],
    [!findings.undoubled.count, t.findings.undoubled],
    [!report.short && !report.long && !findings.merged.count, t.findings.irregular],
    [hasOneEol(report), t.findings.eol],
    [!findings.codes.count, t.findings.codes],
    [!numberCells.comma && !numberCells.point && !numberCells.ambiguous, t.findings.decimals],
  ];
  return checks.filter(([healthy]) => healthy).map(([, name]) => name);
}
