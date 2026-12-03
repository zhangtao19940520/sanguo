import { describe, expect, it } from "vitest";
import { T, data, armsNames, terrainNames } from "./data";
import { terrainCombatModifiers, formatTerrainBonus } from "./terrain";

describe("地形攻防提示与结算系数", () => {
  it("覆盖所有兵种与地形，保留原版分步取整结果", () => {
    armsNames.forEach((_, type) => terrainNames.forEach((_, terrain) => {
      const m = terrainCombatModifiers(type, terrain);
      const divisor = 2 ** T.dFgtLandF[type * 8 + terrain];
      expect(m.attack).toBe(1 / divisor);
      expect(m.defence).toBe(data.constants.terrainDefence[terrain] / divisor);
      for (const base of [0, 1, 37, 599, 65535]) {
        expect(Math.floor(Math.floor(base * m.attack) * m.terrainDefence))
          .toBe(Math.floor(Math.floor(base / divisor) * data.constants.terrainDefence[terrain]));
      }
    }));
  });
  it("同时显示城防增益与兵种适应性减益，保留小数精度", () => {
    expect(formatTerrainBonus(terrainCombatModifiers(0, 5).defence)).toBe("+50%");
    expect(formatTerrainBonus(terrainCombatModifiers(0, 2).attack)).toBe("-75%");
    expect(formatTerrainBonus(terrainCombatModifiers(0, 2).defence)).toBe("-67.5%");
    expect(formatTerrainBonus(terrainCombatModifiers(3, 2).defence)).toBe("-83.75%");
    expect(formatTerrainBonus(1)).toBe("0%");
  });
});
