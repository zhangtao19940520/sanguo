import { it, expect } from "vitest";
import { skillFixture } from "../../tests/audit-skills";
import { applyBattle } from "./battle";
it("围攻显示参战部队数量和总损兵，不再静默扣技力", () => {
  const b = skillFixture(27).battle!;
  const result = applyBattle(b, {
    kind: "skill",
    id: b.units[0].officerId,
    target: b.units[1].officerId,
    skill: 27,
  });
  expect(result.error).toBeNull();
  expect(result.battle.logs.at(-1)).toContain("施展围攻");
  expect(result.battle.logs.at(-1)).toContain("损兵");
});
it("零伤害的定身也明确反馈状态改变", () => {
  const b = skillFixture(15).battle!;
  const result = applyBattle(b, {
    kind: "skill",
    id: b.units[0].officerId,
    target: b.units[1].officerId,
    skill: 15,
  });
  expect(result.error).toBeNull();
  expect(result.battle.units[1].state).toBe(3);
  expect(result.battle.logs.at(-1)).toContain("状态：定身");
});
