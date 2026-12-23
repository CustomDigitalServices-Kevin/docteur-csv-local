import type { Example, Settings } from "../core/model";
import { useLocale } from "../i18n/context";
import { fill, visible } from "../i18n/fill";
import type { Report } from "../workers/protocol";
import type { Doctor } from "../ui/useDoctor";
import { type Entry, healthyChecks, listEntries } from "./findings";
import { Irregular } from "./Irregular";

function Examples({ examples, headings }: { examples: Example[]; headings: [string, string] }) {
  const { t } = useLocale();
  return (
    <ul className="examples">
      {examples.map(({ line, before, after }) => (
        <li key={String(line) + before}>
          <span className="where">
            {t.line} {line}
          </span>
          <span>
            <small>{headings[0]}</small>
            <del className="code">{visible(before)}</del>
          </span>
          <span>
            <small>{headings[1]}</small>
            <ins className="code">{visible(after)}</ins>
          </span>
        </li>
      ))}
    </ul>
  );
}

function DecimalChoice({ doctor }: { doctor: Doctor }) {
  const { t } = useLocale();
  const choices: Settings["decimal"][] = ["keep", "comma", "point"];
  return (
    <label className="narrow">
      {t.findings.decimalsSelect}
      <select
        data-testid="decimal"
        value={doctor.settings.decimal}
        onChange={(event) => {
          const { value } = event.target;
          doctor.change({ decimal: choices.find((choice) => choice === value) ?? "keep" });
        }}
      >
        {choices.map((choice) => (
          <option key={choice} value={choice}>
            {t.findings[choice]}
          </option>
        ))}
      </select>
    </label>
  );
}

function Item({ entry, doctor }: { entry: Entry; doctor: Doctor }) {
  const { t } = useLocale();
  const { id, state, title, help, count, examples = [], total = 0, toggle } = entry;
  return (
    <li className={"rx " + state} data-testid={"finding-" + id}>
      <h3>
        {title} <span className="badge">{t.rx[state]}</span>
      </h3>
      {help.map((text) => (
        <p key={text}>{text}</p>
      ))}
      {count && <p>{count}</p>}
      {examples.length > 0 && (
        <Examples examples={examples} headings={entry.headings ?? [t.before, t.after]} />
      )}
      {total > examples.length && examples.length > 0 && (
        <p>{fill(entry.cells ? t.moreCells : t.more, { n: String(total - examples.length) })}</p>
      )}
      {toggle && (
        <label className="check">
          <input
            type="checkbox"
            data-testid={"fix-" + id}
            checked={doctor.settings[toggle.key]}
            onChange={(event) => {
              doctor.change({ [toggle.key]: event.target.checked });
            }}
          />
          {toggle.label}
        </label>
      )}
      {entry.decimal && <DecimalChoice doctor={doctor} />}
    </li>
  );
}

export function Prescription({ doctor, report }: { doctor: Doctor; report: Report }) {
  const { t, language } = useLocale();
  const input = { report, t, language };
  const entries = listEntries(input);
  const healthy = healthyChecks(input);
  const irregular = report.short + report.long > 0;
  const states = entries.map(({ state }) => state);
  if (irregular) states.push(report.undecided ? "decide" : "fixed");
  const count = (wanted: Entry["state"]) => states.filter((state) => state === wanted).length;
  return (
    <section data-testid="prescription">
      <h2>{t.rx.title}</h2>
      <p role="status" data-testid="summary">
        {fill(t.rx.summary, {
          fixed: String(count("fixed")),
          decide: String(count("decide")),
          check: String(count("check")),
        })}
      </p>
      <ul className="prescription">
        {irregular && <Irregular doctor={doctor} report={report} />}
        {entries.map((entry) => (
          <Item key={entry.id} entry={entry} doctor={doctor} />
        ))}
      </ul>
      {healthy.length > 0 && (
        <p className="healthy" data-testid="healthy">
          <strong>{t.rx.healthy}</strong> {healthy.join(", ")}.
        </p>
      )}
    </section>
  );
}
