import { DoctorError, type Encoding } from "../model";
import { decodeTable } from "./tables";

export interface Decoded {
  text: string;
  encoding: Encoding;
  bom: boolean;
  /** True when the bytes are not valid UTF-8 and Windows-1252 was assumed. */
  fallback: boolean;
  /** First physical line that is not valid UTF-8, for a fallback only. */
  invalidLine?: number;
}

function bomEncoding([first, second, third]: Uint8Array): Encoding | undefined {
  if (first === 0xff && second === 0xfe) return "utf-16le";
  if (first === 0xfe && second === 0xff) return "utf-16be";
  if (first === 0xef && second === 0xbb && third === 0xbf) return "utf-8";
  return undefined;
}

/** Western text in UTF-16 holds one zero byte per character, always on the same side. */
function guessUtf16(bytes: Uint8Array): Encoding | undefined {
  let even = 0;
  let odd = 0;
  for (let i = 0; i < bytes.length; i++) {
    if (bytes[i] !== 0) continue;
    if (i % 2) odd++;
    else even++;
  }
  const dominant = Math.max(odd, even);
  if (dominant < 2 || dominant <= bytes.length / 8 || dominant < 4 * Math.min(odd, even)) {
    return undefined;
  }
  return odd > even ? "utf-16le" : "utf-16be";
}

function invalidUtf8Line(bytes: Uint8Array) {
  const decoder = new TextDecoder("utf-8", { fatal: true });
  let line = 1;
  let start = 0;
  for (let i = 0; i <= bytes.length; i++) {
    if (i < bytes.length && bytes[i] !== 10 && bytes[i] !== 13) continue;
    try {
      decoder.decode(bytes.subarray(start, i));
    } catch (error) {
      if (!(error instanceof TypeError)) throw error;
      return line;
    }
    if (bytes[i] === 13 && bytes[i + 1] === 10) i++;
    start = i + 1;
    line++;
  }
  return undefined;
}

function ansi(bytes: Uint8Array, fallback: boolean): Decoded {
  const text = new TextDecoder("windows-1252").decode(bytes);
  const invalidLine = fallback ? invalidUtf8Line(bytes) : undefined;
  return {
    text,
    encoding: "windows-1252",
    bom: false,
    fallback,
    ...(invalidLine ? { invalidLine } : {}),
  };
}

function refuseBinary(text: string) {
  const nul = text.indexOf("\0");
  if (nul < 0) return;
  const line = text.slice(0, nul).split(/\r\n|\r|\n/).length;
  throw new DoctorError("binary", [String(line)]);
}

export function decode(bytes: Uint8Array, forced: Encoding | null = null): Decoded {
  if (!bytes.length) throw new DoctorError("empty");
  // "PK" 3 4 opens a ZIP container (XLSX), D0 CF 11 E0 an older Office file.
  const [a, b, c, d] = bytes;
  if (a === 0x50 && b === 0x4b && c === 3 && d === 4) throw new DoctorError("workbook");
  if (a === 0xd0 && b === 0xcf && c === 0x11 && d === 0xe0) throw new DoctorError("workbook");
  const signature = bomEncoding(bytes);
  const encoding = forced ?? signature ?? guessUtf16(bytes) ?? "utf-8";
  let decoded: Decoded;
  if (encoding === "windows-1252") decoded = ansi(bytes, false);
  else if (encoding === "cp850" || encoding === "macintosh") {
    const text = decodeTable(bytes, encoding);
    decoded = { text, encoding, bom: false, fallback: false };
  } else {
    try {
      const text = new TextDecoder(encoding, { fatal: true }).decode(bytes);
      decoded = { text, encoding, bom: signature === encoding, fallback: false };
    } catch (error) {
      if (!(error instanceof TypeError)) throw error;
      if (forced || encoding !== "utf-8") throw new DoctorError("encoding", [encoding]);
      decoded = ansi(bytes, true);
    }
  }
  refuseBinary(decoded.text);
  return decoded;
}
