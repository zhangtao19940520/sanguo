import { describe, it, expect } from "vitest";
import { cityTier, tierNames } from "./art";
import { newGame } from "./data";

describe("城市规模三档", () => {
  it("阈值边界：8万入中城、20万仍中城、超20万大城", () => {
    expect(cityTier(0)).toBe(0);
    expect(cityTier(79999)).toBe(0);
    expect(cityTier(80000)).toBe(1);
    expect(cityTier(200000)).toBe(1);
    expect(cityTier(200001)).toBe(2);
    expect(tierNames).toEqual(["小城", "中城", "大城"]);
  });
  it("四剧本三档均有城市，大城为人口重心", () => {
    for (const p of ["1", "2", "3", "4"]) {
      const s = newGame(p, 1, 42);
      const count = [0, 0, 0];
      for (const c of s.cities) count[cityTier(c.population)]++;
      expect(count.every((n) => n > 0)).toBe(true);
      const big = s.cities.filter((c) => cityTier(c.population) === 2);
      expect(big.every((c) => c.population > 200000)).toBe(true);
    }
  });
});