import { describe, expect, it } from 'vitest';
import { capacity, here, newGame } from './data';
import { automaticDefense, corpsName, delegateCorps, refreshCorps } from './corps';
import { endMonth, resume } from './turn';
import { validGame } from './save';
import { newPopulationMonth } from './population';
import type { Corps } from './types';

function setup() {
  const s = newGame('1', 1, 42);
  const city = s.cities.find(c => c.forceId === s.playerForceId)!;
  Object.assign(city, { state: 0, population: 100000, populationLimit: 200000, devotion: 80,
    money: 10000, reserve: 0, populationMonth: newPopulationMonth(100000) });
  const officers = here(s, city);
  for (const o of officers) { o.arms = capacity(o); o.thew = 100; }
  const group: Corps = { id: 1, cities: [{ id: city.id }], policy: 'farming', defense: 'auto', commanderId: null };
  s.corps = [group];
  return { s, city, officers, group };
}

describe('军团委任', () => {
  it('先分配预备役，只征所缺，已行动武将可以受兵', () => {
    const { s, city, officers } = setup();
    const o = officers[0];
    o.arms -= 800; o.acted = true; city.reserve = 500;
    delegateCorps(s);
    expect(city.populationMonth?.recruited).toBe(300);
    expect(o.arms).toBe(capacity(o));
    expect(city.reserve).toBe(0);
    expect(s.orders.every(order => order.officerId !== o.id)).toBe(true);
    expect(s.logs.at(-1)?.details?.[0]).toContain('征兵300');
  });
  it('休养生息只分现有兵，人口不足时出巡', () => {
    const { s, city, officers, group } = setup();
    group.policy = 'population'; officers[0].arms -= 100; city.reserve = 40;
    delegateCorps(s);
    expect(city.populationMonth?.recruited).toBe(0);
    expect(city.populationMonth?.arrivals).toBeGreaterThan(0);
    expect(officers[0].arms).toBe(capacity(officers[0]) - 60);
  });
  it('独将遇灾先治理，次月满兵时直接开垦', () => {
    const { s, city, officers } = setup();
    officers.slice(1).forEach(o => o.acted = true);
    city.state = 2; officers[0].arms -= 100;
    delegateCorps(s);
    expect(s.orders.map(o => o.kind)).toEqual(['govern']);
    officers[0].acted = false; city.reserve = 100; city.farming = 0;
    delegateCorps(s);
    expect(s.orders.map(o => o.kind)).toEqual(['govern', 'assart']);
  });
  it('编制随存档保留，旧档兼容，同智保留现任，失城后移出', () => {
    const { s, city, officers, group } = setup();
    officers.forEach(o => o.iq = 80);
    group.commanderId = officers.at(-1)!.id;
    refreshCorps(s);
    expect(group.commanderId).toBe(officers.at(-1)!.id);
    expect(validGame(JSON.parse(JSON.stringify(s)))).toBe(true);
    expect(validGame({ ...s, corps: undefined })).toBe(true);
    expect(validGame({ ...s, corps: [group, group] })).toBe(false);
    city.forceId = null; refreshCorps(s);
    expect(s.corps).toEqual([]);
    expect(corpsName(12)).toBe('第十二军团');
  });
  it('结束月份自动执行一次并留一份月报', () => {
    const { s } = setup();
    const next = endMonth(s);
    expect(next.logs.filter(l => l.details)).toHaveLength(1);
    expect(s.logs.some(l => l.details)).toBe(false);
  });
  it('军团自动守城直接结算，单城亲自指挥时进入部署', () => {
    const { s, city, group } = setup();
    const from = s.cities.find(c => c.forceId !== null && c.forceId !== s.playerForceId && here(s,c).length)!;
    const enemy = here(s, from)[0];
    s.orders = [{ kind: 'battle', cityId: from.id, targetId: city.id, officerId: enemy.id, forceId: from.forceId!, slot: 170, food: 500 }];
    s.phase = 'execution';
    const automatic = structuredClone(s);
    group.cities[0].defense = 'manual';
    expect(automaticDefense(s, city)).toBe(false);
    expect(resume(s).phase).toBe('battle');
    expect(resume(automatic).battle).toBeNull();
    expect(automatic.logs.some(l => l.text.includes('自动守城结束'))).toBe(true);
  });
});
