import { describe, expect, it } from 'vitest';
import { newGame } from './data';
import { induceStrength, induceChance, recordInduceAttempt } from './diplomacy';
import { applyCommand, execute } from './strategy';
import { inherit, strategyAI } from './turn';
import { parseSave, serializeSave, validGame } from './save';
import { randInt } from '../engine/rng';

function fixture() {
  const s = newGame('1', 1, 1);
  const force = s.playerForceId;
  const enemy = s.forces.find(f => f.id !== force)!;
  const actor = s.officers.find(o => o.forceId === force && o.status === 'active')!;
  const target = s.officers.find(o => o.id === enemy.rulerId)!;
  for (const c of s.cities) c.forceId = null;
  for (const o of s.officers) o.arms = 0;
  for (const c of s.cities) c.reserve = 0;
  for (const c of s.cities.slice(0, 3)) c.forceId = force;
  s.cities[3].forceId = enemy.id;
  s.cities[3].neighbors = [0];
  Object.assign(actor, { cityId: 0, arms: 2000, iq: 100 });
  Object.assign(target, { cityId: 3, arms: 1000, iq: 60 });
  return { s, force, enemy, actor, target };
}

describe('势力易主节奏', () => {
  it('远隔的势力即使兵多城多也不能劝降；接壤须直接威胁君主所在城', () => {
    const { s, force, enemy, target } = fixture();
    s.cities[3].neighbors = [4];
    expect(induceStrength(s, force, enemy.id).reason).toContain('接壤');
    s.cities[4].forceId = enemy.id;
    s.cities[4].neighbors = [0];
    expect(induceStrength(s, force, enemy.id).reason).toContain('接壤');
    target.cityId = 4;
    expect(induceStrength(s, force, enemy.id).reason).toContain('3倍');
    for (const c of s.cities.slice(5, 8)) c.forceId = force;
    expect(induceStrength(s, force, enemy.id).eligible).toBe(true);
    s.cities[8].forceId = enemy.id;
    expect(induceStrength(s, force, enemy.id).reason).toContain('1至2城');
  });

  it('双方预备役计入实力，预备役可以阻止或满足两倍兵力条件', () => {
    const { s, force, enemy } = fixture();
    s.cities[3].reserve = 1;
    expect(induceStrength(s, force, enemy.id).eligible).toBe(false);
    s.cities[0].reserve = 2;
    expect(induceStrength(s, force, enemy.id)).toMatchObject({ ownTroops: 2002, enemyTroops: 1001, eligible: true });
  });

  it('概率不超过5%，保留智力和性格影响，智力门负数不会回绕', () => {
    const { s, enemy, actor, target } = fixture();
    for (let character = 0; character < 5; character++) {
      enemy.character = character;
      for (let iq = 0; iq <= 255; iq++) {
        actor.iq = iq;
        expect(induceChance(s, actor, target)).toBeLessThanOrEqual(5);
        expect(induceChance(s, actor, target)).toBeGreaterThanOrEqual(0);
      }
    }
    actor.iq = 60;
    target.iq = 200;
    expect(induceChance(s, actor, target)).toBe(0);
    target.iq = 60;
    enemy.character = 1;
    expect(induceChance(s, actor, target)).toBeCloseTo(1.02);
    actor.iq = 80;
    expect(induceChance(s, actor, target)).toBeCloseTo(1.42);
    enemy.character = 4;
    expect(induceChance(s, actor, target)).toBe(5);
  });

  it('玩家每月只可安排一次劝降，不可换将叠加', () => {
    const { s, actor, target } = fixture();
    const other = s.officers.find(o => o.id !== actor.id && o.id !== target.id)!;
    Object.assign(other, { cityId: 0, forceId: s.playerForceId, status: 'active', iq: 100, thew: 100, acted: false });
    const order = { kind: 'induce' as const, cityId: 0, officerId: actor.id, targetId: target.id };
    const first = applyCommand(s, order);
    expect(first.error).toBeNull();
    const second = applyCommand(first.state, { ...order, officerId: other.id });
    expect(second.error).toContain('每月限一次');
    expect(second.state).toBe(first.state);
  });

  it('执行时重新检查接壤条件，失效指令取消而不触发冷却或随机判定', () => {
    const { s, force, actor, target } = fixture();
    s.cities[3].neighbors = [];
    const rng = s.rngState;
    execute(s, { kind: 'induce', cityId: 0, officerId: actor.id, targetId: target.id, forceId: force, slot: 0 });
    expect(s.induceAttempts).toBeUndefined();
    expect(s.rngState).toBe(rng);
    expect(s.logs.at(-1)?.text).toContain('接壤');
  });

  it('失败后执行层也阻止重复尝试，跨年完整冷却三个月', () => {
    const { s, force, enemy, actor, target } = fixture();
    s.month = 12;
    s.rngState = Array.from({ length: 100 }, (_, i) => i + 1).find(seed =>
      randInt({ rngState: seed }, 0, 9999) >= induceChance(s, actor, target) * 100)!;
    const order = { kind: 'induce' as const, cityId: 0, officerId: actor.id, targetId: target.id, forceId: force, slot: 0 };
    execute(s, order);
    expect(s.induceAttempts).toEqual([{ forceId: force, targetForceId: enemy.id, month: s.year * 12 + 12, failed: true }]);
    const rng = s.rngState;
    execute(s, order);
    expect(s.rngState).toBe(rng);
    s.year++;
    for (const month of [1, 2, 3]) {
      s.month = month;
      expect(induceStrength(s, force, enemy.id).reason).toContain('冷却');
    }
    s.month = 4;
    expect(induceStrength(s, force, enemy.id).eligible).toBe(true);
  });

  it('冷却按劝降方与目标势力分别记录，同月仍不能换目标多次尝试', () => {
    const { s, force, enemy } = fixture();
    const third = s.forces.find(f => f.id !== force && f.id !== enemy.id)!;
    recordInduceAttempt(s, force, third.id, true);
    expect(induceStrength(s, force, enemy.id).reason).toContain('每月限一次');
    s.month++;
    expect(induceStrength(s, force, enemy.id).eligible).toBe(true);
    recordInduceAttempt(s, third.id, enemy.id, true);
    expect(induceStrength(s, force, enemy.id).eligible).toBe(true);
  });

  it('劝降记录随存档保留，旧存档兼容，非法记录拒绝导入', () => {
    const s = newGame('1', 1, 42);
    const enemy = s.forces.find(f => f.id !== s.playerForceId)!;
    expect(validGame(s)).toBe(true);
    recordInduceAttempt(s, s.playerForceId, enemy.id, true);
    expect(parseSave(serializeSave(s)).induceAttempts).toEqual(s.induceAttempts);
    const attempt = s.induceAttempts![0];
    attempt.month++;
    expect(validGame(s)).toBe(false);
    attempt.month--;
    s.induceAttempts!.push({ ...attempt });
    expect(validGame(s)).toBe(false);
    delete s.induceAttempts;
    expect(validGame(s)).toBe(true);
  });

  it('君主继位后冷却仍跟随原势力，存档不失效', () => {
    const s = newGame('1', 1, 42);
    const old = s.playerForceId;
    const enemy = s.forces.find(f => f.id !== old)!;
    const successor = s.officers.find(o => o.forceId === old && o.status === 'active' && o.id !== old)!;
    recordInduceAttempt(s, old, enemy.id, true);
    recordInduceAttempt(s, enemy.id, old, true);
    inherit(s, successor.id);
    expect(s.induceAttempts).toMatchObject([
      { forceId: s.playerForceId, targetForceId: enemy.id },
      { forceId: enemy.id, targetForceId: s.playerForceId },
    ]);
    expect(validGame(s)).toBe(true);
    expect(parseSave(serializeSave(s)).induceAttempts).toEqual(s.induceAttempts);
  });

  it('AI 不会绕过地理条件或失败冷却', () => {
    for (let seed = 1; seed <= 100; seed++) {
      const { s, force, enemy } = fixture();
      s.rngState = seed;
      recordInduceAttempt(s, force, enemy.id, true);
      s.month++;
      strategyAI(s, true);
      expect(s.orders.some(o => o.kind === 'induce' && o.forceId === force)).toBe(false);
      const remote = fixture().s;
      remote.rngState = seed;
      for (const city of remote.cities) city.neighbors = [];
      strategyAI(remote, true);
      expect(remote.orders.some(o => o.kind === 'induce')).toBe(false);
    }
  });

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
