import type { LongAction, ShortAction } from "../core/model";
import { useLocale } from "../i18n/context";
import { fill, visible } from "../i18n/fill";
import type { Doctor } from "../ui/useDoctor";
import { type IrregularItem, irregularPageSize, type Report } from "../workers/protocol";

interface ChoiceProps<T> {
  label: string;
  testId: string;
  value: T;
  onChange: (action: T) => void;
}

function ShortChoice(props: ChoiceProps<ShortAction> & { joinable: boolean }) {
  const { t } = useLocale();
  const { label, testId, value, onChange, joinable } = props;
  const options: [ShortAction, string][] = [
    ["pad", t.irregular.pad],
    ["keep", t.irregular.keepShort],
  ];
  if (joinable) options.splice(1, 0, ["join", t.irregular.join]);
  // A line that cannot be joined is padded when the general choice is to join.
  const shown = value === "join" && !joinable ? "pad" : value;
  return (
    <label>
      {label}
      <select
        data-testid={testId}
        value={shown}
        onChange={(event) => {
          const next = options.find(([action]) => action === event.target.value);
          if (next) onChange(next[0]);
        }}
      >
        {options.map(([action, text]) => (
          <option key={action} value={action}>
            {text}
          </option>
        ))}
      </select>
    </label>
  );
}

function LongChoice(props: ChoiceProps<LongAction> & { names: string[] }) {
  const { t } = useLocale();
  const { label, testId, value, onChange, names } = props;
  return (
    <label>
      {label}
      <select
        data-testid={testId}
        value={typeof value === "object" ? String(value.merge) : value}
        onChange={(event) => {
          const next = event.target.value;
          onChange(next === "keep" || next === "cut" ? next : { merge: Number(next) });
        }}
      >
        <option value="keep">{t.irregular.keepLong}</option>
        {names.map((column, index) => (
          <option key={index} value={index}>
            {fill(t.irregular.merge, { column })}
          </option>
        ))}
        <option value="cut">{t.irregular.cut}</option>
      </select>
    </label>
  );
}

interface RowProps {
  item: IrregularItem;
  doctor: Doctor;
  names: string[];
}

function RowChoice({ item, doctor, names }: RowProps) {
  const { t } = useLocale();
  const { line } = item;
  const { settings, change } = doctor;
  const label = fill(t.irregular.action, { line: String(line) });
  const testId = "row-" + String(line);
  if (item.kind === "short") {
    return (
      <ShortChoice
        label={label}
        testId={testId}
        value={item.action}
        joinable={item.joinable}
        onChange={(action) => {
          change({ shortRows: { ...settings.shortRows, [line]: action } });
        }}
      />
    );
  }
  return (
    <LongChoice
      label={label}
      testId={testId}
      value={item.action}
      names={names}
      onChange={(action) => {
        change({ longRows: { ...settings.longRows, [line]: action } });
      }}
    />
  );
}

function RowItem({ item, doctor, names }: RowProps) {
  const { t } = useLocale();
  const { line } = item;
  return (
    <li>
      <span className="where">
        {t.line} {line}
        <small>{fill(t.irregular.fields, { n: String(item.fields) })}</small>
      </span>
      <span>
        <small>{t.before}</small>
        <del className="code">{visible(item.raw)}</del>
      </span>
      <span data-testid={"row-" + String(line) + "-after"}>
        <small>{t.after}</small>
        <ins className="code">{visible(item.after)}</ins>
      </span>
      <RowChoice item={item} doctor={doctor} names={names} />
    </li>
  );
}

function Pager({ report, turn }: { report: Report; turn: (page: number) => void }) {
  const { t } = useLocale();
  const total = report.short + report.long;
  const { page, items } = report.irregular;
  const start = page * irregularPageSize;
  if (total <= irregularPageSize) return null;
  return (
    <div className="pager">
      <button
        disabled={page === 0}
        onClick={() => {
          turn(page - 1);
        }}
      >
        {t.irregular.previous}
      </button>
      <span role="status">
        {fill(t.irregular.pages, {
          from: String(start + 1),
          to: String(start + items.length),
          total: String(total),
        })}
      </span>
      <button
        data-testid="next-page"
        disabled={start + irregularPageSize >= total}
        onClick={() => {
          turn(page + 1);
        }}
      >
        {t.irregular.next}
      </button>
    </div>
  );
}

export function Irregular({ doctor, report }: { doctor: Doctor; report: Report }) {
  const { t } = useLocale();
  const { short, long, width, joinable } = report;
  const { change, settings } = doctor;
  const state = report.undecided ? "decide" : "fixed";
  const names = Array.from(
    { length: Math.min(width, report.columns.length) },
    (_, index) => report.columns[index]?.name || fill(t.columns.unnamed, { n: String(index + 1) }),
  );
  const values = { width: String(width), short: String(short), long: String(long) };
  return (
    <li className={"rx " + state} data-testid="finding-irregular">
      <h3>
        {t.findings.irregular} <span className="badge">{t.rx[state]}</span>
      </h3>
      <p>{fill(t.irregular.help, values)}</p>
      {joinable > 0 && <p>{fill(t.irregular.joinHelp, { n: String(joinable) })}</p>}
      <div className="fields">
        {short > 0 && (
          <ShortChoice
            label={t.irregular.short}
            testId="short-all"
            value={settings.short}
            joinable={joinable > 0}
            onChange={(action) => {
              change({ short: action, shortRows: {} });
            }}
          />
        )}
        {long > 0 && (
          <LongChoice
            label={t.irregular.long}
            testId="long-all"
            value={settings.long}
            names={names}
            onChange={(action) => {
              change({ long: action, longRows: {} });
            }}
          />
        )}
      </div>
      <ul className="examples rows">
        {report.irregular.items.map((item) => (
          <RowItem key={item.line} item={item} doctor={doctor} names={names} />
        ))}
      </ul>
      <Pager report={report} turn={doctor.turn} />
    </li>
  );
}
