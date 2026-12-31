import type { Settings } from "../core/model";
import { useLocale } from "../i18n/context";
import { fill } from "../i18n/fill";
import type { Report } from "../workers/protocol";
import type { Doctor } from "../ui/useDoctor";
import { type Entry, listEntries } from "./findings";
import { healthyChecks } from "./healthy";
import { Choice } from "./Choice";
import { Examples } from "./Examples";
import { Irregular } from "./Irregular";

function DecimalChoice({ doctor }: { doctor: Doctor }) {
  const { t } = useLocale();
  const choices: Settings["decimal"][] = ["keep", "comma", "point"];
  return (
    <Choice
      label={t.findings.decimalsSelect}
      testId="decimal"
      value={doctor.settings.decimal}
      options={choices.map((value) => ({ value, label: t.findings[value] }))}
      onChange={(decimal) => {
        doctor.change({ decimal });
      }}
    />
  );
}

function UncertainChoice({ doctor }: { doctor: Doctor }) {
  const { t } = useLocale();
  const choices: Settings["uncertain"][] = ["keep", "thousands", "fraction"];
  return (
    <Choice
      label={t.findings.uncertainSelect}
      testId="uncertain"
      value={doctor.settings.uncertain}
      options={choices.map((value) => ({ value, label: t.findings.uncertain[value] }))}
      onChange={(uncertain) => {
        doctor.change({ uncertain });
      }}
    />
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
            checked={doctor.settings[toggle.key] ?? toggle.preset ?? false}
            onChange={(event) => {
              doctor.change({ [toggle.key]: event.target.checked });
            }}
          />
          {toggle.label}
        </label>
      )}
      {entry.uncertain && <UncertainChoice doctor={doctor} />}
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
