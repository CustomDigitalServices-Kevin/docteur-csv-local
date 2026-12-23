import type { Separator } from "../core/model";
import { useLocale } from "../i18n/context";

const options = [
  [";", "semicolon"],
  [",", "comma"],
  ["\t", "tab"],
  ["|", "pipe"],
] as const satisfies readonly (readonly [Separator, string])[];

interface Props {
  label: string;
  testId: string;
  value: Separator;
  onChange: (separator: Separator) => void;
}

export function SeparatorSelect({ label, testId, value, onChange }: Props) {
  const { t } = useLocale();
  return (
    <label>
      {label}
      <select
        data-testid={testId}
        value={value}
        onChange={(event) => {
          const next = options.find(([separator]) => separator === event.target.value);
          if (next) onChange(next[0]);
        }}
      >
        {options.map(([separator, name]) => (
          <option key={separator} value={separator}>
            {t.separators[name]}
          </option>
        ))}
      </select>
    </label>
  );
}
