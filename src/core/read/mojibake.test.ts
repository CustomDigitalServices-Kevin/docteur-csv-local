import { expect, it } from "vitest";
import { repairMojibake } from "./mojibake";

/** Reproduce the damage: UTF-8 bytes read as Windows-1252. */
function damage(text: string) {
  return new TextDecoder("windows-1252").decode(new TextEncoder().encode(text));
}

it("restores accents, typographic signs and emoji encoded twice", () => {
  // Written by hand from the byte values: é is C3 A9, ’ is E2 80 99, € is E2 82 AC.
  expect(repairMojibake("SociÃ©tÃ©")).toBe("Société");
  expect(repairMojibake("lâ€™Ã©tÃ©")).toBe("l’été");
  expect(repairMojibake("12 â‚¬")).toBe("12 €");
  for (const text of ["à Â É œ Œ ÿ ç", "« Noël »", "50 °C", "ok 👍"]) {
    expect(repairMojibake(damage(text))).toBe(text);
  }
});

it("restores a text encoded three times", () => {
  expect(repairMojibake("Ã\u0192Â©")).toBe("é");
  expect(repairMojibake(damage(damage("Société")))).toBe("Société");
});

it("turns a misread signature into the real one", () => {
  expect(repairMojibake("ï»¿Nom")).toBe("\ufeffNom");
});

it("leaves correct text alone, even next to damaged text", () => {
  for (const text of ["Société", "SÃO PAULO", "«ÉTÉ»", "ÂGE", "£ 12", "Ã", "â€"]) {
    expect(repairMojibake(text)).toBe(text);
  }
  expect(repairMojibake("été ; Ã©tÃ©")).toBe("été ; été");
  // C2 followed by a byte outside 80 to BF is no UTF-8 sequence, E0 is outside the covered leads.
  expect(repairMojibake("Âé à¤…")).toBe("Âé à¤…");
});

it("keeps a sequence whose bytes are not valid UTF-8", () => {
  // F0 80 80 80 is an overlong form, refused by the decoder.
  expect(repairMojibake("ð€€€")).toBe("ð€€€");
});
