// UTF-8 text that was once read as Windows-1252 shows each accent as two or three characters.
// The table is built by the decoder itself, so it follows the WHATWG index exactly.
const bytes = new Map<string, number>();
const high = new TextDecoder("windows-1252").decode(
  Uint8Array.from({ length: 128 }, (_, index) => index + 128),
);
Array.from(high).forEach((character, index) => bytes.set(character, index + 128));

function range(from: number, to: number) {
  return "[" + high.slice(from - 128, to - 127).replace(/[\]\\^-]/g, "\\$&") + "]";
}

// Lead bytes C2 to C5 cover the Latin letters, E2 the typographic signs and the euro, EF BB BF the
// signature, F0 the emoji. Other leads are left out: "É»" is valid French punctuation.
const tail = range(0x80, 0xbf);
const sequence = new RegExp(
  `${range(0xc2, 0xc5)}${tail}|${range(0xe2, 0xe2)}${tail}{2}|ï»¿|${range(0xf0, 0xf0)}${tail}{3}`,
  "g",
);
const utf8 = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true });

function decodeSequence(match: string) {
  const encoded = Uint8Array.from(Array.from(match, (character) => bytes.get(character) ?? 0));
  try {
    return utf8.decode(encoded);
  } catch (error) {
    if (!(error instanceof TypeError)) throw error;
    return match;
  }
}

/** Some exports went through the wrong decoder several times, so repeat until it is stable. */
export function repairMojibake(text: string) {
  let current = text;
  for (let pass = 0; pass < 3; pass++) {
    const next = current.replace(sequence, decodeSequence);
    if (next === current) break;
    current = next;
  }
  return current;
}
