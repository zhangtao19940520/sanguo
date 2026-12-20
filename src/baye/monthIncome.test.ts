import { describe, expect, it } from "vitest";
import { newGame } from "./data";
import { incomeRows, rulerCityId } from "./corps";
import { endMonth } from "./turn";
import type { IncomeEntry } from "./types";

describe("month income collector", () => {
  it("同一军团合并税粮，不同军团和直辖城市各自列出", () => {
    const s = newGame("1", 1, 42);
    const capital = s.cities[rulerCityId(s)!];
    const [a, b, c, direct] = s.cities.filter(city => city !== capital);
    for (const city of [a, b, c, direct]) city.forceId = s.playerForceId;
    s.corps = [[a, b], [c]].map((cities, i) => ({
      id: i + 1, commanderId: null, policy: "balanced", defense: "manual",
      cities: cities.map(({ id }) => ({ id })),
    }));
    const entries = [capital, a, c, b, direct].map((city, i) => ({
      cityId: city.id, cityName: city.name, tax: i * 10, grain: 4 - i,
    }));
    const original = structuredClone(entries);
    expect(incomeRows(s, entries).map(({ kind, name, tax, grain }) => [kind, name, tax, grain])).toEqual([
      ["corps", "第一军团", 40, 4],
      ["corps", "第二军团", 20, 2],
      ["city", capital.name, 0, 4],
      ["city", direct.name, 40, 0],
    ]);
    expect(entries).toEqual(original);
  });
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
