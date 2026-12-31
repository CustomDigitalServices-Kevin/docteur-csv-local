import { useLocale } from "../i18n/context";
import { fill } from "../i18n/fill";
import type { NumberFormat } from "../core/model";
import type { Doctor } from "../ui/useDoctor";
import type { Report } from "../workers/protocol";
import { Choice } from "./Choice";

/** A column of numbers that a few words keep as text. */
const isReadable = (numbers: NumberFormat) => numbers !== "none" && numbers !== "ambiguous";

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
                {type === "text" && textCells > 0 && !why && isReadable(numbers) && (
                  <small>{fill(t.columns.mixed, { n: String(textCells) })}</small>
                )}
                {type === "number" && textCells > 0 && (
                  <small>{fill(t.columns.kept, { n: String(textCells) })}</small>
                )}
              </span>
              <Choice
                label={fill(t.columns.typeOf, { name: shown })}
                hideLabel
                testId={"type-" + String(index)}
                value={type}
                options={[
                  { value: "text", label: t.columns.text },
                  { value: "number", label: t.columns.number },
                ]}
                onChange={(next) => {
                  change({ types: { ...settings.types, [index]: next } });
                }}
              />
            </li>
          );
        })}
      </ul>
    </section>
  );
}
