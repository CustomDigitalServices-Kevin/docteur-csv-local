import { useLocale } from "../i18n/context";
import { fill } from "../i18n/fill";
import type { Report } from "../workers/protocol";

function PreviewTable({ report }: { report: Report }) {
  const { t, language } = useLocale();
  const { preview, header, rowCount, top } = report;
  const width = preview.reduce((most, { fields }) => Math.max(most, fields.length), 0);
  // The lines kept above the table stay in the list, before the data.
  const body = header ? preview.filter((_, index) => index !== top) : preview;
  const headings = header ? (preview[top]?.fields ?? []) : [];
  const total = rowCount - (header ? 1 : 0);
  const name = (index: number) =>
    headings[index] || fill(t.columns.unnamed, { n: String(index + 1) });
  const cells = (fields: string[]) =>
    Array.from({ length: width }, (_, index) => (
      <td key={index} data-label={name(index)}>
        {fields[index]}
      </td>
    ));
  return (
    <table data-testid="preview">
      <caption>
        {fill(t.preview.caption, {
          shown: body.length.toLocaleString(language),
          total: total.toLocaleString(language),
        })}
      </caption>
      <thead>
        <tr>
          <th scope="col" className="number">
            {t.line}
          </th>
          {Array.from({ length: width }, (_, index) => (
            <th scope="col" key={index}>
              {name(index)}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {body.map(({ line, fields }) => (
          <tr key={line}>
            <th scope="row" className="number" data-label={t.line}>
              {line}
            </th>
            {cells(fields)}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export function Preview({ report }: { report: Report }) {
  const { t } = useLocale();
  return (
    <section>
      <h2 id="preview">{t.preview.title}</h2>
      <div className="scroll preview" tabIndex={0} role="region" aria-labelledby="preview">
        <PreviewTable report={report} />
      </div>
    </section>
  );
}
