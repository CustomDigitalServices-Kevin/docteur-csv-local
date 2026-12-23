import type { Encoding } from "../core/model";
import { useLocale } from "../i18n/context";
import { fill } from "../i18n/fill";
import type { Doctor } from "../ui/useDoctor";
import type { Report } from "../workers/protocol";
import { SeparatorSelect } from "./SeparatorSelect";

const encodings: readonly Encoding[] = [
  "utf-8",
  "windows-1252",
  "cp850",
  "macintosh",
  "utf-16le",
  "utf-16be",
];

function EncodingSelect({ doctor }: { doctor: Doctor }) {
  const { t } = useLocale();
  const { report, settings, change } = doctor;
  const found = report ? " (" + t.encodings[report.encoding] + ")" : "";
  return (
    <label>
      {t.reading.encoding}
      <select
        data-testid="encoding"
        value={settings.encoding ?? "auto"}
        onChange={(event) => {
          const { value } = event.target;
          change({ encoding: encodings.find((item) => item === value) ?? null });
        }}
      >
        <option value="auto">
          {t.reading.auto}
          {settings.encoding ? "" : found}
        </option>
        {encodings.map((encoding) => (
          <option key={encoding} value={encoding}>
            {t.encodings[encoding]}
          </option>
        ))}
      </select>
    </label>
  );
}

function FirstLine({ report }: { report: Report }) {
  const { t, language } = useLocale();
  const number = (value: number) => value.toLocaleString(language);
  return (
    <>
      {!report.separated && <p className="warning">{t.reading.single}</p>}
      <h3 className="gap">{t.reading.cut}</h3>
      <p className="code raw">{report.firstLine.before}</p>
      <ol className="split" data-testid="split">
        {report.firstLine.after.map((field, index) => (
          <li key={index}>{field || "\u00a0"}</li>
        ))}
      </ol>
      <p data-testid="size">
        {fill(t.reading.size, {
          rows: number(report.rowCount),
          columns: number(report.width),
          size: number(Math.max(1, Math.round(report.size / 1024))),
        })}
      </p>
    </>
  );
}

export function Reading({ doctor }: { doctor: Doctor }) {
  const { t } = useLocale();
  const { report, settings, change } = doctor;
  return (
    <section data-testid="reading">
      <h2>{t.reading.title}</h2>
      <p>{t.reading.help}</p>
      <div className="fields">
        <EncodingSelect doctor={doctor} />
        <SeparatorSelect
          label={t.reading.separator}
          testId="separator"
          value={report?.separator ?? settings.separator ?? ";"}
          onChange={(separator) => {
            change({ separator });
          }}
        />
        <label className="check">
          <input
            type="checkbox"
            data-testid="header"
            checked={settings.header ?? report?.header ?? true}
            onChange={(event) => {
              change({ header: event.target.checked });
            }}
          />
          {t.reading.header}
        </label>
      </div>
      {report && <FirstLine report={report} />}
    </section>
  );
}
