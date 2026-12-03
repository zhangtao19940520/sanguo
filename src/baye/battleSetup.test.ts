import { describe, it, expect } from "vitest";
import { newGame, here } from "./data";
import { validateDefenders } from "./battleSetup";
describe("防守入口校验", () => {
  const setup = () => {
    const s = newGame("1", 1, 42);
    const c = s.cities.find((c) => c.forceId === 1)!;
    return { s, c, people: here(s, c) };
  };
  it("阻止零选将直接进入自动战斗", () => {
    const { s, c } = setup();
    expect(validateDefenders(s, c.id, [])).toBe("请至少选择一名守将");
  });
  it("守将已下战略指令仍可守城，体力或兵力耗尽者不可出战", () => {
    const { s, c, people } = setup();
    people[0].acted = true;
    expect(validateDefenders(s, c.id, [people[0].id])).toBeNull();
    people[0].arms = 0;
    expect(validateDefenders(s, c.id, [people[0].id])).not.toBeNull();
    people[0].arms = 100;
    people[0].thew = 0;
    expect(validateDefenders(s, c.id, [people[0].id])).not.toBeNull();
  });
  it("排除外城、重复武将及超过十将", () => {
    const { s, c, people } = setup();
    expect(
      validateDefenders(s, c.id, [people[0].id, people[0].id])
    ).not.toBeNull();
    expect(
      validateDefenders(
        s,
        c.id,
        s.officers.slice(0, 11).map((o) => o.id)
      )
    ).not.toBeNull();
    expect(
      validateDefenders(s, c.id, [s.officers.find((o) => o.forceId !== 1)!.id])
    ).not.toBeNull();
  });
});
