/** Replace the `{name}` marks of a message. An unknown mark stays visible. */
export function fill(message: string, values: Record<string, string>) {
  return message.replace(/\{(\w+)\}/g, (mark, name: string) => values[name] ?? mark);
}

/** Line breaks and tabs are part of the problem, so they get a visible sign. */
export function visible(text: string) {
  return text.replace(/\r\n|\r|\n/g, " ↵ ").replaceAll("\t", " ⇥ ");
}
