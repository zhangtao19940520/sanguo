import { describe, it, expect } from "vitest";
import { newGame, here } from "./data";
import { battleFoodRecommendation, validateDefenders } from "./battleSetup";
describe("出征粮草推荐", () => {
  it.each([1, 8, 9, 1000, 10000, 100000])("%i兵按实际日耗粮准备30天及余量", troops => {
    const dailyFood = Math.floor(Math.sqrt(troops) / 3);
    expect(battleFoodRecommendation(troops, 100000)).toEqual({
      dailyFood, requiredFood: dailyFood * 30 + 1,
      food: dailyFood * 30 + 1, shortfall: 0,
    });
  });
  it("兵力增减会相应调整推荐，不再固定为500粮", () => {
    expect(battleFoodRecommendation(1000, 5000).food).toBe(301);
    expect(battleFoodRecommendation(10000, 5000).food).toBe(991);
    expect(battleFoodRecommendation(0, 5000).food).toBe(0);
  });
  it("库存不足时取全部存粮并报告缺口，零库存不推荐负数或超额", () => {
    expect(battleFoodRecommendation(10000, 500)).toEqual({ dailyFood: 33, requiredFood: 991, food: 500, shortfall: 491 });
    expect(battleFoodRecommendation(10000, 0).food).toBe(0);
    expect(battleFoodRecommendation(0, 0).shortfall).toBe(0);
  });
});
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
