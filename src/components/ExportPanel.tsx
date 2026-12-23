import { useState } from "react";
import type { Separator } from "../core/model";
import { useLocale } from "../i18n/context";
import { fill } from "../i18n/fill";
import type { Doctor } from "../ui/useDoctor";
import type { Report } from "../workers/protocol";
import { SeparatorSelect } from "./SeparatorSelect";

function CsvExport({ doctor, report }: { doctor: Doctor; report: Report }) {
  const { t } = useLocale();
  const [chosen, choose] = useState<Separator | null>(null);
  const [protect, setProtect] = useState(true);
  const separator = chosen ?? report.separator;
  return (
    <div>
      <h3>{t.exports.csv}</h3>
      <p>{t.exports.csvHelp}</p>
      <SeparatorSelect
        label={t.exports.csvSeparator}
        testId="csv-separator"
        value={separator}
        onChange={choose}
      />
      <label className="check">
        <input
          type="checkbox"
          data-testid="protect"
          checked={protect}
          onChange={(event) => {
            setProtect(event.target.checked);
          }}
        />
        {t.exports.protect}
      </label>
      {protect && report.protectedCells > 0 && (
        <p data-testid="protected">
          {fill(t.exports.protected, { n: String(report.protectedCells) })}
        </p>
      )}
      <button
        data-testid="export-csv"
        onClick={() => {
          doctor.save({ format: "csv", separator, protect }, t.exports.suffix);
        }}
      >
        {t.exports.csvButton}
      </button>
    </div>
  );
}

export function ExportPanel({ doctor, report }: { doctor: Doctor; report: Report }) {
  const { t } = useLocale();
  return (
    <section>
      <h2>{t.exports.title}</h2>
      <p>{t.exports.help}</p>
      <div className="downloads">
        <div>
          <h3>{t.exports.xlsx}</h3>
          <p>{t.exports.xlsxHelp}</p>
          <button
            className="primary"
            data-testid="export-xlsx"
            onClick={() => {
              doctor.save({ format: "xlsx", sheet: t.exports.sheet }, t.exports.suffix);
            }}
          >
            {t.exports.xlsxButton}
          </button>
        </div>
        <CsvExport doctor={doctor} report={report} />
      </div>
      <p>
        {t.exports.next}{" "}
        <a href={t.exports.cleanerUrl} target="_blank" rel="noopener noreferrer">
          {t.exports.cleaner}
        </a>
        .
      </p>
    </section>
  );
}
