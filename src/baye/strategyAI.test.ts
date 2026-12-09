import { describe, expect, it } from 'vitest';
import { here, newGame } from './data';
import { endMonth, finishBattle, resume, strategyAI } from './turn';
import type { OrderReport } from './types';

// 固定种子真实触发军备出征，而不是手工伪造 AI 战斗结果。
function attackFixture() {
  const s = newGame('1', 1, 10);
  const from = s.cities.find((c) =>
    c.forceId !== null && c.forceId !== s.playerForceId &&
    here(s, c).length >= 4 && c.neighbors.some((id) =>
      s.cities[id].forceId !== null && s.cities[id].forceId !== c.forceId))!;
  for (const o of s.officers) o.acted = o.cityId !== from.id;
  for (const o of here(s, from)) o.arms = 1800;
  return { s, from };
}

describe('战略 AI 出征与战报', () => {
  it('实际生成邻城出征令，留守一将，最强将领领军', () => {
    const { s, from } = attackFixture();
    const people = here(s, from);
    strategyAI(s);
    const order = s.orders.find((o) => o.kind === 'battle')!;
    expect(order).toBeDefined();
    expect(order.forceId).toBe(from.forceId);
    expect(from.neighbors).toContain(order.targetId);
    expect(s.cities[order.targetId!].forceId).not.toBe(from.forceId);
    expect(order.officerIds).toHaveLength(people.length - 1);
    expect(people.find((o) => o.id === order.officerId)!.arms)
      .toBe(Math.max(...people.map((o) => o.arms)));
    expect(here(s, from, true)).toHaveLength(1);
  });

  it('AI 可以主动选择相邻空城并进驻', () => {
    const { s, from } = attackFixture();
    const target = s.cities[from.neighbors[0]];
    for (const id of from.neighbors) s.cities[id].forceId = from.forceId;
    target.forceId = null;
    strategyAI(s);
    const order = s.orders.find((o) => o.kind === 'battle');
    expect(order?.targetId).toBe(target.id);
    s.phase = 'execution';
    const reports: OrderReport[] = [];
    const result = resume(s, reports);
    expect(result.cities[target.id].forceId).toBe(from.forceId);
    expect(order!.officerIds!.every(id => result.officers.find(o => o.id === id)!.cityId === target.id)).toBe(true);
    expect(reports.some(r => r.text.includes(`进驻空城${target.name}`))).toBe(true);
    expect(result.battle).toBeNull();
  });

  it('AI 互战真实占城，弹出进攻与胜负战报；收集战报不改状态或 RNG', () => {
    const { s } = attackFixture();
    // 襄平守军无兵力，保证 AI 攻方获胜以验证归属与进驻。
    strategyAI(s);
    const order = s.orders.find((o) => o.kind === 'battle')!;
    const target = s.cities[order.targetId!];
    for (const o of here(s, target)) o.arms = 0;
    s.phase = 'execution';
    s.orders.sort((a, b) => a.slot - b.slot);
    const control = structuredClone(s);
    const reports: OrderReport[] = [];
    const result = resume(s, reports);
    expect(result).toEqual(resume(control));
    expect(result.phase).toBe('orders');
    expect(target.forceId).toBe(order.forceId);
    for (const id of order.officerIds!)
      expect(result.officers.find((o) => o.id === id)!.cityId).toBe(target.id);
    const war = reports.filter((r) => r.kind === 'battle');
    expect(war.filter((r) => !r.event)).toHaveLength(2);
    expect(war.filter((r) => r.event === 'forceEliminated')).toHaveLength(1);
    expect(war[0].text).toContain(`进攻${target.name}`);
    expect(war[1].text).toContain(`攻占${target.name}`);
    expect(result.logs.some((l) => l.text === war[0].text)).toBe(true);
  });

  it('AI 来袭先报部署守城，停在玩家战斗；结束后补守城结果并续执行', () => {
    const { s } = attackFixture();
    strategyAI(s);
    const order = s.orders.find((o) => o.kind === 'battle')!;
    const city = s.cities[order.targetId!];
    for (const o of here(s, city)) o.forceId = s.playerForceId;
    city.forceId = s.playerForceId;
    s.phase = 'execution';
    s.orders.sort((a, b) => a.slot - b.slot);
    const reports: OrderReport[] = [];
    const result = resume(s, reports);
    expect(result.phase).toBe('battle');
    expect(result.battle!.playerSide).toBe(1);
    expect(result.battle!.attackerForceId).toBe(order.forceId);
    expect(reports.filter((r) => r.kind === 'battle')).toHaveLength(1);
    expect(reports.at(-1)!.text).toContain('请部署守城武将');
    expect(reports.at(-1)!.tone).toBe('bad');
    expect(city.forceId).toBe(s.playerForceId);
    result.battle!.result = { winner: 1, reason: '守住城池' };
    const after: OrderReport[] = [];
    const control = structuredClone(result);
    const finished = finishBattle(result, after);
    expect(finished).toEqual(finishBattle(control));
    expect(finished.phase).toBe('orders');
    expect(finished.cities[city.id].forceId).toBe(s.playerForceId);
    expect(after.find((r) => r.kind === 'battle')!.text).toContain(`守住${city.name}`);
    expect(after.find((r) => r.kind === 'battle')!.tone).toBe('good');
  });

  it('同月目标变空城时进驻并报告；命令不会凭空消失', () => {
    const { s } = attackFixture();
    strategyAI(s);
    const order = s.orders.find((o) => o.kind === 'battle')!;
    s.cities[order.targetId!].forceId = null;
    s.phase = 'execution';
    s.orders.sort((a, b) => a.slot - b.slot);
    const reports: OrderReport[] = [];
    const n = resume(s, reports);
    expect(n.cities[order.targetId!].forceId).toBe(order.forceId);
    expect(reports.find((r) => r.kind === 'battle')!.text).toContain('进驻空城');
    expect(n.battle).toBeNull();
  });

  it('月末入口也会传递 AI 战报，且不改变结算', () => {
    const { s } = attackFixture();
    const control = structuredClone(s);
    const reports: OrderReport[] = [];
    expect(endMonth(s, reports)).toEqual(endMonth(control));
    expect(reports.filter((r) => r.kind === 'battle' && !r.event)).toHaveLength(2);
    expect(reports.filter((r) => r.event === 'forceEliminated')).toHaveLength(1);
  });
});

describe('原版 AI 等级节奏', () => {
  it('仅季度军备策略随机一将直升一级，玩家不变，经验不变，最高20级', () => {
    let upgrades = 0;
    for (let month = 1; month <= 12; month++) {
      for (const seed of [1, 7, 10, 42, 100]) {
        const s = newGame('1', 1, seed);
        s.month = month;
        const before = structuredClone(s.officers);
        strategyAI(s);
        const byCity = new Map<number, number>();
        for (const o of s.officers) {
          const old = before.find((p) => p.id === o.id)!;
          expect(o.experience).toBe(old.experience);
          expect(o.level).toBeLessThanOrEqual(20);
          const delta = o.level - old.level;
          if (old.forceId === s.playerForceId || month % 3 !== 0)
            expect(delta).toBe(0);
          if (delta) {
            expect(delta).toBe(1);
            expect(old.status).toBe('active');
            expect(old.forceId).not.toBeNull();
            byCity.set(old.cityId!, (byCity.get(old.cityId!) ?? 0) + 1);
            upgrades++;
          }
        }
        expect([...byCity.values()].every((count) => count === 1)).toBe(true);
      }
    }
    expect(upgrades).toBeGreaterThan(0);
  });
});
