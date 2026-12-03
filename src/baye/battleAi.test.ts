import { describe, it, expect } from "vitest";
import { newGame, here } from "./data";
import { startBattle, applyBattle, aiSide, grid, land, reachable } from "./battle";
import type { Order } from "./types";

/* 与 battleEvents.test.ts 相同的单守将开局：玩家单将攻敌城，敌城仅 1 名守将。 */
function battle() {
  const s = newGame("1", 1, 42),
    city = s.cities.find((c) => c.forceId === 1)!;
  city.money = 20000;
  city.food = 10000;
  const dest = s.cities[city.neighbors[0]];
  dest.forceId = 0;
  const def = s.officers.find((p) => p.forceId === 0)!;
  def.cityId = dest.id;
  const o = here(s, city)[0];
  const order: Order = {
    kind: "battle",
    cityId: city.id,
    targetId: dest.id,
    officerId: o.id,
    officerIds: [o.id],
    food: 500,
    forceId: o.forceId!,
    slot: 170,
  };
  return { s, b: startBattle(s, order) };
}
const cityOf = (b: ReturnType<typeof battle>["b"]) => {
  const idx = grid(b).flat().indexOf(3);
  return { x: idx % 32, y: Math.floor(idx / 32) };
};

describe("守城 AI（原版 ai.c 三规则）", () => {
  it("单守将据城而守：敌远时不出城，敌近时在城内攻击", () => {
    const { b } = battle();
    const def = b.units.find((u) => u.side === 1)!;
    const city = cityOf(b);
    expect({ x: def.x, y: def.y }).toEqual(city);
    /* 敌远在射程外：原地休息，不移动 */
    const r1 = applyBattle(b, { kind: "end" });
    const d1 = r1.battle.units.find((x) => x.officerId === def.officerId)!;
    expect({ x: d1.x, y: d1.y }).toEqual(city);
    expect(r1.events.some((e) => e.kind === "move")).toBe(false);
    /* 敌贴城：守将仍在城格内攻击（步兵相邻） */
    const b2 = battle().b;
    const def2 = b2.units.find((x) => x.side === 1)!,
      u2 = b2.units.find((x) => x.side === 0)!;
    def2.type = 0;
    u2.type = 0;
    def2.state = 2; /* 禁咒：迫使普攻 */
    u2.x = cityOf(b2).x + 1;
    u2.y = cityOf(b2).y;
    const before = u2.arms;
    const r2 = applyBattle(b2, { kind: "end" });
    const d2 = r2.battle.units.find((x) => x.officerId === def2.officerId)!;
    expect({ x: d2.x, y: d2.y }).toEqual(cityOf(b2));
    const at = r2.events.find(
      (e) => e.kind === "attack" && e.actor === def2.officerId
    );
    expect(at).toBeTruthy();
    expect(
      r2.battle.units.find((x) => x.officerId === u2.officerId)!.arms
    ).toBeLessThan(before);
    expect(land(r2.battle, d2)).toBe(5);
  });
  it("弓兵守将停在距离2输出，不再贴脸卡死", () => {
    const { b } = battle();
    const def = b.units.find((u) => u.side === 1)!,
      u = b.units.find((u) => u.side === 0)!;
    /* 找一段横向平原/草地（tile 1/2），保证弓兵移动力可达 */
    const g = grid(b);
    let row = -1,
      col = -1;
    outer: for (let y = 2; y < 28; y++)
      for (let x = 2; x < 24; x++)
        if ([0, 1, 2, 3, 4, 5, 6].every((i) => [1, 2].includes(g[y][x + i]))) {
          row = y;
          col = x;
          break outer;
        }
    expect(row).toBeGreaterThanOrEqual(0);
    def.type = 2; /* 弓兵：射程恰好曼哈顿距离2 */
    def.state = 2; /* 禁咒：迫使普攻 */
    def.x = col;
    def.y = row;
    u.type = 0;
    u.x = col + 4;
    u.y = row;
    const r = applyBattle(b, { kind: "end" });
    const d = r.battle.units.find((x) => x.officerId === def.officerId)!;
    const dist = Math.abs(d.x - u.x) + Math.abs(d.y - u.y);
    expect(dist).toBe(2);
    expect(
      r.events.some((e) => e.kind === "attack" && e.actor === def.officerId)
    ).toBe(true);
    /* 再结束一天：仍保持距离2持续攻击，不会贴到距离1 */
    const r2 = applyBattle(r.battle, { kind: "end" });
    const d2 = r2.battle.units.find((x) => x.officerId === def.officerId)!;
    expect(Math.abs(d2.x - u.x) + Math.abs(d2.y - u.y)).toBe(2);
  });
  it("攻城方城格可达时优先占城", () => {
    const { b } = battle();
    b.playerSide = 1; /* 玩家改守方，AI 为攻方 */
    const atk = b.units.find((u) => u.side === 0)!,
      def = b.units.find((u) => u.side === 1)!;
    const city = cityOf(b);
    /* 守将（玩家）移开城格并待机；攻方放到城旁 */
    def.x = 31;
    def.y = 31;
    atk.type = 0;
    atk.move = 8;
    const spots = [
      [city.x + 1, city.y],
      [city.x - 1, city.y],
      [city.x, city.y + 1],
      [city.x, city.y - 1],
    ];
    const spot = spots.find(([x, y]) => {
      atk.x = x;
      atk.y = y;
      return reachable(b, atk).has(`${city.x},${city.y}`);
    });
    expect(spot).toBeTruthy();
    const r = applyBattle(b, { kind: "end" });
    expect(r.battle.result).toEqual({ winner: 0, reason: "攻方占领城池" });
    const mv = r.events.find(
      (e) => e.kind === "move" && e.unit === atk.officerId
    );
    expect(mv?.kind).toBe("move");
    if (mv?.kind === "move") expect(mv.to).toEqual(city);
  });
  it("AI 评分预览不改坐标、同种子逐位一致", () => {
    const { b } = battle();
    const def = b.units.find((u) => u.side === 1)!;
    def.type = 2;
    const pos = { x: def.x, y: def.y };
    const ev1: import("./types").BattleEvent[] = [],
      ev2: import("./types").BattleEvent[] = [];
    const b1 = structuredClone(b),
      b2 = structuredClone(b);
    aiSide(b1, 1, ev1);
    aiSide(b2, 1, ev2);
    expect(b1).toEqual(b2);
    expect(ev1).toEqual(ev2);
    /* 城格守将未被移动 */
    expect({
      x: b1.units.find((x) => x.officerId === def.officerId)!.x,
      y: b1.units.find((x) => x.officerId === def.officerId)!.y,
    }).toEqual(pos);
  });
});
