import { describe, it, expect } from "vitest";
import { newGame, here } from "./data";
import { startBattle, applyBattle, reachable, grid } from "./battle";
import { skillFixture } from "../../tests/audit-skills";
import type { Game, Order } from "./types";

const setup = () => {
  const s = newGame("1", 1, 42),
    city = s.cities.find((c) => c.forceId === 1)!;
  city.money = 20000;
  city.food = 10000;
  city.devotion = 80;
  return { s, city };
};
const order = (s: Game, from: number, to: number): Order => {
  const o = here(s, s.cities[from])[0];
  return {
    kind: "battle",
    cityId: from,
    targetId: to,
    officerId: o.id,
    officerIds: [o.id],
    food: 500,
    forceId: o.forceId!,
    slot: 170,
  };
};
function battle() {
  const { s, city } = setup(),
    dest = s.cities[city.neighbors[0]];
  dest.forceId = 0;
  const def = s.officers.find((p) => p.forceId === 0)!;
  def.cityId = dest.id;
  return { s, b: startBattle(s, order(s, city.id, dest.id)) };
}
const player = (b: ReturnType<typeof battle>["b"]) =>
  b.units.find((u) => u.side === b.playerSide)!;
const enemy = (b: ReturnType<typeof battle>["b"]) =>
  b.units.find((u) => u.side !== b.playerSide)!;
const melee = (b: ReturnType<typeof battle>["b"]) => {
  const u = player(b),
    t = enemy(b);
  u.type = 1;
  t.type = 1;
  u.x = 10;
  u.y = 10;
  t.x = 11;
  t.y = 10;
  return { u, t };
};

describe("战斗演出事件层", () => {
  it("普攻事件损兵与结算一致，未击溃无退场事件", () => {
    const { b } = battle(),
      { u, t } = melee(b),
      before = t.arms;
    const r = applyBattle(b, {
      kind: "attack",
      id: u.officerId,
      target: t.officerId,
    });
    expect(r.error).toBeNull();
    const ev = r.events.find((e) => e.kind === "attack");
    expect(ev).toBeTruthy();
    if (ev?.kind !== "attack") return;
    const after = r.battle.units.find((x) => x.officerId === t.officerId)!.arms;
    expect(ev.damage).toBe(before - after);
    expect(ev.killed).toBe(false);
    expect(ev.actorType).toBe(1);
    expect(ev.targetType).toBe(1);
    expect(r.events.some((e) => e.kind === "defeat")).toBe(false);
  });
  it("击溃按 attack→defeat 顺序产出事件", () => {
    const { b } = battle(),
      { u, t } = melee(b);
    t.arms = 1;
    const r = applyBattle(b, {
      kind: "attack",
      id: u.officerId,
      target: t.officerId,
    });
    const ai = r.events.findIndex((e) => e.kind === "attack"),
      di = r.events.findIndex((e) => e.kind === "defeat");
    expect(ai).toBeGreaterThanOrEqual(0);
    expect(di).toBeGreaterThan(ai);
    if (r.events[ai].kind === "attack")
      expect(r.events[ai].killed).toBe(true);
    expect(
      r.battle.units.find((x) => x.officerId === t.officerId)!.state
    ).toBe(8);
  });
  it("经验跨100产出升级事件，20级上限不再升级", () => {
    const { b } = battle(),
      { u, t } = melee(b);
    u.experience = 99;
    const from = u.level;
    const r = applyBattle(b, {
      kind: "attack",
      id: u.officerId,
      target: t.officerId,
    });
    const ev = r.events.find((e) => e.kind === "levelup");
    expect(ev).toEqual({
      kind: "levelup",
      unit: u.officerId,
      from,
      to: from + 1,
    });
    const after = r.battle.units.find((x) => x.officerId === u.officerId)!;
    expect(after.level).toBe(from + 1);
    expect(after.experience).toBeLessThan(100);
    const b2 = battle().b,
      m2 = melee(b2);
    m2.u.level = 20;
    m2.u.experience = 99;
    const r2 = applyBattle(b2, {
      kind: "attack",
      id: m2.u.officerId,
      target: m2.t.officerId,
    });
    expect(r2.events.some((e) => e.kind === "levelup")).toBe(false);
    expect(
      r2.battle.units.find((x) => x.officerId === m2.u.officerId)!.level
    ).toBe(20);
  });
  it("移动/撤销/待机/撤退不产出演出事件", () => {
    const { b } = battle(),
      u = player(b);
    const key = [...reachable(b, u).keys()].find(
      (k) => k !== `${u.x},${u.y}`
    )!;
    const [x, y] = key.split(",").map(Number);
    const m = applyBattle(b, { kind: "move", id: u.officerId, x, y });
    expect(m.events).toEqual([]);
    expect(
      applyBattle(m.battle, { kind: "undo", id: u.officerId }).events
    ).toEqual([]);
    expect(
      applyBattle(b, { kind: "wait", id: u.officerId }).events
    ).toEqual([]);
    const r = applyBattle(b, { kind: "retreat" });
    expect(r.events).toEqual([]);
    expect(r.battle.result?.reason).toBe("全军撤退");
  });
  it("错误路径返回空事件", () => {
    const { b } = battle(),
      u = player(b),
      t = enemy(b);
    t.x = 30;
    t.y = 30;
    const r = applyBattle(b, {
      kind: "attack",
      id: u.officerId,
      target: t.officerId,
    });
    expect(r.error).toBeTruthy();
    expect(r.events).toEqual([]);
  });
  it("结束回合同种子结算逐位一致，单守将据城不移动", () => {
    const { b } = battle();
    const def = b.units.find((u) => u.side !== b.playerSide)!;
    const cityIdx = grid(b).flat().indexOf(3);
    /* 守城阵型首将偏移(2,2)恰落在城格上 */
    expect({ x: def.x, y: def.y }).toEqual({
      x: cityIdx % 32,
      y: Math.floor(cityIdx / 32),
    });
    const r1 = applyBattle(b, { kind: "end" }),
      r2 = applyBattle(b, { kind: "end" });
    expect(r1.battle).toEqual(r2.battle);
    expect(r1.events).toEqual(r2.events);
    /* 原版规则：城格上的将不移动（据城而守） */
    expect(r1.events.some((e) => e.kind === "move")).toBe(false);
    const after = r1.battle.units.find((x) => x.officerId === def.officerId)!;
    expect({ x: after.x, y: after.y }).toEqual({ x: def.x, y: def.y });
  });
  it("城外敌将结束回合仍会移动，移动事件与终位一致", () => {
    const { b } = battle();
    const def = b.units.find((u) => u.side !== b.playerSide)!;
    const key = [...reachable(b, def).keys()].find(
      (k) => k !== `${def.x},${def.y}`
    )!;
    const [x, y] = key.split(",").map(Number);
    def.x = x;
    def.y = y;
    const r1 = applyBattle(b, { kind: "end" }),
      r2 = applyBattle(b, { kind: "end" });
    expect(r1.battle).toEqual(r2.battle);
    expect(r1.events).toEqual(r2.events);
    expect(r1.events.some((e) => e.kind === "move")).toBe(true);
    for (const ev of r1.events)
      if (ev.kind === "move") {
        const un = r1.battle.units.find((x) => x.officerId === ev.unit)!;
        expect({ x: un.x, y: un.y }).toEqual(ev.to);
      }
    for (const ev of r1.events)
      if (ev.kind === "defeat")
        expect(
          r1.battle.units.find((x) => x.officerId === ev.unit)!.state
        ).toBe(8);
  });
  it("围攻事件合并总损兵", () => {
    const b = skillFixture(27).battle!,
      before = b.units[1].arms;
    const r = applyBattle(b, {
      kind: "skill",
      id: b.units[0].officerId,
      target: b.units[1].officerId,
      skill: 27,
    });
    expect(r.error).toBeNull();
    const ev = r.events.find((e) => e.kind === "skill");
    expect(ev?.kind).toBe("skill");
    if (ev?.kind !== "skill") return;
    expect(ev.failed).toBe(false);
    expect(ev.deltas).toHaveLength(1);
    expect(ev.deltas[0].amount).toBe(
      before - r.battle.units[1].arms
    );
  });
  it("计谋失败事件与日志一致", () => {
    const b = skillFixture(15).battle!;
    const r = applyBattle(b, {
      kind: "skill",
      id: b.units[0].officerId,
      target: b.units[1].officerId,
      skill: 15,
    });
    expect(r.error).toBeNull();
    const ev = r.events.find((e) => e.kind === "skill");
    expect(ev?.kind).toBe("skill");
    if (ev?.kind !== "skill") return;
    expect(ev.failed).toBe(r.battle.logs.at(-1)!.includes("失败"));
  });
});

describe("经验提示事件（原版仅玩家方弹「获得经验：N」）", () => {
  const expOf = (events: ReturnType<typeof applyBattle>["events"]) =>
    events.find((e) => e.kind === "exp");
  const attackExp = (d: number, ul: number, tl: number, kill: boolean) => {
    let v = Math.max(0, Math.floor(Math.sqrt(d) / 4) - (ul - tl)) + 2;
    if (kill) v += ul < tl ? 24 : ul === tl ? 16 : 8;
    return v;
  };
  it("普攻产出 exp 事件，增量与公式一致且顺序在 attack 之后", () => {
    const { b } = battle(),
      { u, t } = melee(b),
      before = u.experience;
    const r = applyBattle(b, {
      kind: "attack",
      id: u.officerId,
      target: t.officerId,
    });
    const at = r.events.find((e) => e.kind === "attack");
    expect(at?.kind).toBe("attack");
    if (at?.kind !== "attack") return;
    const amount = attackExp(at.damage, u.level, t.level, false);
    expect(expOf(r.events)).toEqual({
      kind: "exp",
      unit: u.officerId,
      amount,
    });
    expect(r.events.findIndex((e) => e.kind === "exp")).toBeGreaterThan(
      r.events.findIndex((e) => e.kind === "attack")
    );
    expect(
      r.battle.units.find((x) => x.officerId === u.officerId)!.experience
    ).toBe((before + amount) % 256);
  });
  it("击溃奖励计入增量，顺序 attack→exp→defeat→levelup", () => {
    const { b } = battle(),
      { u, t } = melee(b);
    t.arms = 1;
    u.experience = 99;
    const r = applyBattle(b, {
      kind: "attack",
      id: u.officerId,
      target: t.officerId,
    });
    const at = r.events.find((e) => e.kind === "attack");
    expect(at?.kind).toBe("attack");
    if (at?.kind !== "attack") return;
    expect(at.killed).toBe(true);
    const amount = attackExp(at.damage, u.level, t.level, true);
    expect(expOf(r.events)).toEqual({
      kind: "exp",
      unit: u.officerId,
      amount,
    });
    const idx = (k: string) => r.events.findIndex((e) => e.kind === k);
    expect(idx("attack")).toBeLessThan(idx("exp"));
    expect(idx("exp")).toBeLessThan(idx("defeat"));
    expect(idx("defeat")).toBeLessThan(idx("levelup"));
  });
  it("敌方行动不产出 exp 事件", () => {
    const { b } = battle(),
      u = player(b),
      t = enemy(b);
    u.type = 1;
    t.type = 1;
    u.x = 10;
    u.y = 10;
    t.x = 11;
    t.y = 10;
    t.state = 2; /* 禁咒：迫使 AI 走普攻而非计谋 */
    const r = applyBattle(b, { kind: "end" });
    expect(
      r.events.some((e) => e.kind === "attack" && e.actor === t.officerId)
    ).toBe(true);
    expect(expOf(r.events)).toBeUndefined();
  });
  it("计谋成功才有 exp，失败无 exp", () => {
    const b = skillFixture(15).battle!;
    const r = applyBattle(b, {
      kind: "skill",
      id: b.units[0].officerId,
      target: b.units[1].officerId,
      skill: 15,
    });
    const sk = r.events.find((e) => e.kind === "skill");
    expect(sk?.kind).toBe("skill");
    if (sk?.kind !== "skill") return;
    expect(!!expOf(r.events)).toBe(!sk.failed);
  });
  it("天变/侦察固定经验 8", () => {
    for (const id of [22, 30]) {
      const b = skillFixture(id).battle!;
      const r = applyBattle(b, {
        kind: "skill",
        id: b.units[0].officerId,
        skill: id,
      });
      expect(r.error).toBeNull();
      expect(expOf(r.events)).toEqual({
        kind: "exp",
        unit: b.units[0].officerId,
        amount: 8,
      });
    }
  });
  it("围攻经验减半且 %256 回绕（U8）", () => {
    const b = skillFixture(27).battle!;
    const caster = b.units[0],
      target = b.units[1];
    caster.experience = 255;
    const r = applyBattle(b, {
      kind: "skill",
      id: caster.officerId,
      target: target.officerId,
      skill: 27,
    });
    expect(r.error).toBeNull();
    const sk = r.events.find((e) => e.kind === "skill");
    expect(sk?.kind).toBe("skill");
    if (sk?.kind !== "skill") return;
    const d = sk.deltas[0].amount,
      killed = r.battle.units[1].arms === 0;
    const half = Math.floor(
      attackExp(d, caster.level, target.level, killed) / 2
    );
    expect(half).toBeGreaterThanOrEqual(1);
    expect(expOf(r.events)).toEqual({
      kind: "exp",
      unit: caster.officerId,
      amount: half,
    });
    expect(r.battle.units[0].experience).toBe((255 + half) % 256);
  });
});