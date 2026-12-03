import { describe, expect, it } from "vitest";
import { newGame } from "./data";
import { endMonth } from "./turn";
import type { DisasterEntry } from "./types";

describe("month disaster collector", () => {
  it("collects famine when food runs out, state identical with/without", () => {
    const s = newGame("1", 1, 42);
    for (const c of s.cities)
      if (c.forceId === s.playerForceId) c.food = 0;
    const control = structuredClone(s);
    const disasters: DisasterEntry[] = [];
    const a = endMonth(s, [], [], disasters);
    const b = endMonth(control);
    expect(JSON.stringify(a)).toEqual(JSON.stringify(b));
    expect(disasters.length).toBeGreaterThan(0);
    for (const d of disasters) {
      expect(d.state).toBe(1);
      expect(d.text).toBe(`${d.cityName}粮草不足，发生饥荒。`);
      expect(a.logs.some((l) => l.text === d.text)).toBe(true);
    }
  });
  it("collects random disasters at zero avoidance, player only", () => {
    for (let seed = 0; seed < 60; seed++) {
      const s = newGame("1", 1, seed);
      for (const c of s.cities)
        if (c.forceId === s.playerForceId) {
          c.avoid = 0;
          c.devotion = 0;
        }
      const disasters: DisasterEntry[] = [];
      const a = endMonth(s, [], [], disasters);
      if (!disasters.length) continue;
      for (const d of disasters) {
        expect([2, 3, 4]).toContain(d.state);
        expect(a.logs.some((l) => l.text === d.text)).toBe(true);
        expect(a.cities[d.cityId].forceId).toBe(a.playerForceId);
      }
      return;
    }
    throw new Error("no seed produced a random disaster");
  });
  it("no disasters on a calm month", () => {
    const s = newGame("1", 1, 42);
    for (const c of s.cities)
      if (c.forceId === s.playerForceId) {
        c.avoid = 100;
        c.devotion = 100;
        c.food = 5000;
      }
    const disasters: DisasterEntry[] = [];
    endMonth(s, [], [], disasters);
    expect(disasters).toEqual([]);
  });
});