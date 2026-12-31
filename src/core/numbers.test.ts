import { expect, it } from "vitest";
import { canonical, excelReading, readNumber, significantDigits } from "./numbers";

it.each([
  ["12,5", "comma"],
  ["1 234,56", "comma"],
  ["1.234,56", "comma"],
  ["1\u202f234\u202f567,8", "comma"],
  ["0,123", "comma"],
  ["12.5", "point"],
  ["1,234.56", "point"],
  ["1,234,567", "point"],
  ["-1'234.5", "point"],
  ["1.234.567", "comma"],
  ["42", "integer"],
  ["1 234", "integer"],
  ["1,234", "ambiguous"],
  ["-1.234", "ambiguous"],
  ["1 234.567,8", null],
  ["12,5 €", "comma"],
  ["$1,234.50", "point"],
  ["12 %", "integer"],
  [" 1,5 ", "comma"],
  ["1.234,56-", "comma"],
  ["+5,2", "comma"],
  ["12-", null],
  ["-5,2-", null],
  ["€5€", null],
  ["12,5 EUR", null],
  ["1,23,456", null],
  ["06 12 34 56 78", null],
  ["+33", null],
  ["", null],
] as const)("reads %j as %s", (text, expected) => {
  expect(readNumber(text)).toBe(expected);
});

it("writes canonical digits for each convention", () => {
  expect(canonical("1 234,50", "comma")).toBe("1234.50");
  expect(canonical("1,234.50", "point")).toBe("1234.50");
  expect(canonical("1,234", "comma")).toBe("1.234");
  expect(canonical("1,234", "point")).toBe("1234");
  expect(canonical("abc", "point")).toBeNull();
});

it("counts the digits that a number must keep", () => {
  expect(significantDigits("0.00120")).toBe(2);
  expect(significantDigits("-1234567890.12345")).toBe(15);
  expect(significantDigits("1200000000000000000")).toBe(2);
});

it("shows what Excel makes of a code", () => {
  expect(excelReading("00127")).toBe("127");
  expect(excelReading("000")).toBe("0");
  expect(excelReading("-007")).toBe("-7");
  expect(excelReading("01.11")).toBe("1.11");
  expect(excelReading("00,5")).toBe("0,5");
  expect(excelReading("+33639980001")).toBe("33639980001");
  // 13 digits: the General format switches to an exponent from 12 digits.
  expect(excelReading("3760123456789")).toBe("3.76E+12");
});

it("reads the sign after an amount and leaves the unit out", () => {
  expect(canonical("1.234,56-", "comma")).toBe("-1234.56");
  expect(canonical("-1 234,50 €", "comma")).toBe("-1234.50");
});

it("shows a code with an exponent as Excel does", () => {
  expect(excelReading("12E3")).toBe("1.20E+04");
  expect(excelReading("123456789012")).toBe("1.23E+11");
  expect(excelReading(" 007")).toBe("7");
});
