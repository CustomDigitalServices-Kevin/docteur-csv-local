import { useLocale } from "../i18n/context";
import { fill } from "../i18n/fill";
import type { Doctor } from "../ui/useDoctor";
import type { Report } from "../workers/protocol";

export function Columns({ doctor, report }: { doctor: Doctor; report: Report }) {
  const { t } = useLocale();
  const { change, settings } = doctor;
  const { columns, columnCount } = report;
  return (
    <section data-testid="columns">
      <h2>{t.columns.title}</h2>
      <p>{t.columns.help}</p>
      {columnCount > columns.length && (
        <p className="warning">{fill(t.columns.capped, { n: String(columns.length) })}</p>
      )}
      <ul className="columns">
        {columns.map(({ name, reasons, numbers, type, textCells }, index) => {
          const shown = name || fill(t.columns.unnamed, { n: String(index + 1) });
          const why = reasons.map((reason) => t.reasons[reason]).join(", ");
          return (
            <li key={index}>
              <span>
                <strong>{shown}</strong>
                <small>
                  {t.numbers[numbers]}
                  {why && " (" + why + ")"}
                </small>
                {type === "number" && textCells > 0 && (
                  <small>{fill(t.columns.kept, { n: String(textCells) })}</small>
                )}
              </span>
              <select
                aria-label={fill(t.columns.typeOf, { name: shown })}
                data-testid={"type-" + String(index)}
                value={type}
                onChange={(event) => {
                  const next = event.target.value === "number" ? "number" : "text";
                  change({ types: { ...settings.types, [index]: next } });
                }}
              >
                <option value="text">{t.columns.text}</option>
                <option value="number">{t.columns.number}</option>
              </select>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
