interface Props<T extends string> {
  label: string;
  /** The label is already on screen in another form. */
  hideLabel?: boolean;
  testId: string;
  value: T;
  options: readonly { value: T; label: string }[];
  onChange: (value: T) => void;
}

/** Two or three options read faster as buttons, a longer list stays a menu. */
export function Choice<T extends string>(props: Props<T>) {
  const { label, hideLabel, testId, value, options, onChange } = props;
  if (options.length > 3) {
    return (
      <label>
        <span className={hideLabel ? "sr" : undefined}>{label}</span>
        <select
          data-testid={testId}
          value={value}
          onChange={(event) => {
            const next = options.find((option) => option.value === event.target.value);
            if (next) onChange(next.value);
          }}
        >
          {options.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      </label>
    );
  }
  return (
    <div className="choice" data-testid={testId}>
      {!hideLabel && <span className="choice-label">{label}</span>}
      <div role="group" aria-label={label}>
        {options.map((option) => (
          <button
            key={option.value}
            type="button"
            data-testid={testId + "-" + option.value}
            aria-pressed={option.value === value}
            onClick={() => {
              onChange(option.value);
            }}
          >
            {option.label}
          </button>
        ))}
      </div>
    </div>
  );
}
