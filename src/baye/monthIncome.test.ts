import { describe, expect, it } from "vitest";
import { newGame } from "./data";
import { endMonth } from "./turn";
import type { IncomeEntry } from "./types";

describe("month income collector", () => {
  it("collects player tax at quarter months, identical state with/without", () => {
    const s = newGame("1", 1, 42);
    s.month = 2; // settle -> 3, tax month
    const control = structuredClone(s);
    const income: IncomeEntry[] = [];
    const a = endMonth(s, [], income);
    const b = endMonth(control);
    expect(JSON.stringify(a)).toEqual(JSON.stringify(b));
    expect(income.length).toBeGreaterThan(0);
    for (const e of income) {
      expect(e.tax).toBeGreaterThan(0);
      expect(
        a.logs.some(
          (l) => l.text === `${e.cityName}：收税${e.tax}，收粮${e.grain}。`
        )
      ).toBe(true);
    }
  });
  it("collects grain at 6/10 months", () => {
    const s = newGame("1", 1, 42);
    s.month = 5; // settle -> 6, grain month
    const income: IncomeEntry[] = [];
    endMonth(s, [], income);
    expect(income.some((e) => e.grain > 0)).toBe(true);
  });
  it("no income popup entries on plain months", () => {
    const s = newGame("1", 1, 42); // settle -> 2
    const income: IncomeEntry[] = [];
    endMonth(s, [], income);
    expect(income).toEqual([]);
  });
});