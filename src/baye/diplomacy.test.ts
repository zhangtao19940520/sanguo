import { describe, expect, it } from 'vitest';
import { newGame } from './data';
import { induceStrength } from './diplomacy';
import { execute } from './strategy';
import { strategyAI } from './turn';

function fixture() {
  const s = newGame('1', 1, 1);
  const force = s.playerForceId;
  const enemy = s.forces.find(f => f.id !== force)!;
  const actor = s.officers.find(o => o.forceId === force && o.status === 'active')!;
  const target = s.officers.find(o => o.id === enemy.rulerId)!;
  for (const c of s.cities) c.forceId = null;
  for (const o of s.officers) o.arms = 0;
  for (const c of s.cities.slice(0, 3)) c.forceId = force;
  s.cities[3].forceId = enemy.id;
  Object.assign(actor, { cityId: 0, arms: 2000, iq: 100 });
  Object.assign(target, { cityId: 3, arms: 1000, iq: 60 });
  return { s, force, enemy, actor, target };
}

describe('势力易主节奏', () => {
  it('举国劝降同时要求三倍城数与两倍兵力，无城目标不可归附', () => {
    const { s, force, enemy, actor } = fixture();
    expect(induceStrength(s, force, enemy.id).eligible).toBe(true);
    actor.arms--;
    expect(induceStrength(s, force, enemy.id).eligible).toBe(false);
    actor.arms++;
    s.cities[2].forceId = null;
    expect(induceStrength(s, force, enemy.id).eligible).toBe(false);
    s.cities[3].forceId = null;
    expect(induceStrength(s, force, enemy.id).eligible).toBe(false);
    expect(induceStrength(s, force, null).eligible).toBe(false);
  });

  it('目标已经归属执行势力或不再是君主时，旧劝降令不会吞并其他势力', () => {
    const { s, force, enemy, actor, target } = fixture();
    const order = { kind: 'induce' as const, cityId: 0, officerId: actor.id,
      targetId: target.id, forceId: force, slot: 0 };
    target.forceId = force;
    const before = structuredClone(s);
    execute(s, order);
    expect(s.cities.map(c => c.forceId)).toEqual(before.cities.map(c => c.forceId));
    target.forceId = enemy.id;
    enemy.rulerId = -1;
    execute(s, order);
    expect(s.cities[3].forceId).toBe(enemy.id);
  });

  it('正常忠诚的太守不能被连续尝试策反', () => {
    const { s, force, enemy, actor, target } = fixture();
    enemy.rulerId = -1;
    s.cities[3].satrapId = target.id;
    target.devotion = 41;
    for (let i = 1; i <= 100; i++) {
      s.rngState = i;
      execute(s, { kind: 'subvert', cityId: 0, officerId: actor.id,
        targetId: target.id, forceId: force, slot: 0 });
      expect(s.cities[3].forceId).toBe(enemy.id);
    }
  });

  it('AI 携城策反、举国劝降每势力每月合计最多一次，且执行者须达到外交智力门槛', () => {
    let attempts = 0;
    for (let seed = 1; seed <= 100; seed++) {
      const s = newGame('1', 1, seed);
      for (const o of s.officers) {
        o.iq = o.id % 2 ? 100 : 20;
        o.devotion = 0;
      }
      strategyAI(s);
      const orders = s.orders.filter(o => o.kind === 'subvert' || o.kind === 'induce');
      attempts += orders.length;
      const forces = orders.map(o => o.forceId);
      expect(new Set(forces).size).toBe(forces.length);
      for (const order of orders)
        expect(s.officers.find(o => o.id === order.officerId)!.iq).toBeGreaterThanOrEqual(60);
    }
    expect(attempts).toBeGreaterThan(0);
  });
});
