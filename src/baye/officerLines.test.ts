import { describe, expect, it } from "vitest";
import {
  surrenderJoinLine,
  searchJoinLines,
  searchRefuseLines,
  battleLevelUpLines,
  battleDefeatLines,
  pickLine,
} from "./officerLines";

/* 台词逐字锁定原版：9588 strings.json（STRING_CONST 95/134–141、bank1 39–44）
   ≡ iBaye strcnt.c / pstring.c。改动文案须先核对原版出处。 */
describe("officer lines (verbatim from the original)", () => {
  it("surrender success uses the fixed STR_WONP line", () => {
    expect(surrenderJoinLine).toBe("我愿加入，为主公效力！");
  });
  it("search join lines are P_SAY_STR13–16", () => {
    expect(searchJoinLines).toEqual([
      "某愿效死忠。",
      "在下不才，蒙明公不弃，愿效犬马之劳。",
      "某虽不才，愿为主公效劳。",
      "请主公期待我的表现吧。",
    ]);
  });
  it("search refusal lines are P_SAY_STR17–20", () => {
    expect(searchRefuseLines).toEqual([
      "只凭你我交情，不足以讨论天下大事，请回吧。",
      "什么鸡鸣狗盗之徒，也想让我为你效力？",
      "某的能力还不足以担当重任，足下另请高明吧。",
      "比在下高明之士众多，明公何必舍良才择朽木？",
    ]);
  });
  it("battle level-up lines are bank1 39–41 (dFgtLevUp0–2)", () => {
    expect(battleLevelUpLines).toEqual([
      "随着能力的提升，我也应该有更好的表现吧！",
      "哈哈……，知道我的厉害了吧！哟哟哟……",
      "早就说过，我是无敌的嘛！怎么就没人肯信呢？",
    ]);
  });
  it("battle defeat lines are bank1 42–44 (dFgtDead0–2)", () => {
    expect(battleDefeatLines).toEqual([
      "就这点兵力，实在无法再战下去，只好先撤退了。",
      "谋事在人，成事在天。我已尽力。时也？命也？",
      "为什么受伤的总是我？我不甘心，我不甘心！",
    ]);
  });
  it("pickLine always returns a member of the pool", () => {
    for (const pool of [
      searchJoinLines,
      searchRefuseLines,
      battleLevelUpLines,
      battleDefeatLines,
    ]) {
      for (let i = 0; i < 50; i++) expect(pool).toContain(pickLine(pool));
    }
  });
});