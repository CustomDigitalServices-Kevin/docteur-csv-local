import type { Example } from "../core/model";
import { useLocale } from "../i18n/context";
import { visible } from "../i18n/fill";

/** `where` replaces the line number when the example is about the whole file. */
export interface ShownExample extends Example {
  where?: string;
}

interface Props {
  examples: ShownExample[];
  headings: [string, string];
}

export function Examples({ examples, headings }: Props) {
  const { t } = useLocale();
  return (
    <ul className="examples">
      {examples.map(({ line, before, after, where }, index) => (
        <li key={index}>
          <span className="where">{where ?? t.line + " " + String(line)}</span>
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
