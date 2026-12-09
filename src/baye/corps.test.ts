import { describe, expect, it } from 'vitest';
import { capacity, here, newGame, ruler } from './data';
import { automaticDefense, corpsForCity, corpsName, delegateCorps, refreshCorps, rulerCityId } from './corps';
import { endMonth, inherit, resume } from './turn';
import { parseSave, validGame } from './save';
import { newPopulationMonth } from './population';
import { recentMilitaryLogs } from './militaryMessages';
import { applyCommand, cost } from './strategy';
import type { Corps } from './types';

function setup() {
  const s = newGame('1', 1, 42);
  const city = s.cities.find(c => c.forceId === s.playerForceId)!;
  // 委任测试使用非君主城；君主城单独验证直辖规则。
  const capital = s.cities.find(c => c.forceId === null)!;
  capital.forceId = s.playerForceId;
  s.officers.find(o => o.id === ruler(s, s.playerForceId)!.rulerId)!.cityId = capital.id;
  Object.assign(city, { state: 0, population: 100000, populationLimit: 200000, devotion: 80,
    money: 10000, reserve: 0, populationMonth: newPopulationMonth(100000) });
  const officers = here(s, city);
  for (const o of officers) { o.arms = capacity(o); o.thew = 100; }
  const group: Corps = { id: 1, cities: [{ id: city.id }], policy: 'farming', defense: 'auto', commanderId: null };
  s.corps = [group];
  return { s, city, officers, group };
}

describe('军团委任', () => {
  it('君主城不可委任或自动守城，其他辖城保留军团编号', () => {
    const { s, city, group } = setup();
    const capital = s.cities[rulerCityId(s)!];
    group.cities.push({ id: capital.id });
    expect(corpsForCity(s, capital)).toBeUndefined();
    expect(automaticDefense(s, capital)).toBe(false);
    refreshCorps(s);
    expect(group.cities).toEqual([{ id: city.id }]);
    expect(corpsForCity(s, city)?.id).toBe(1);
    const before = structuredClone(capital);
    delegateCorps(s);
    expect(capital).toEqual(before);
    expect(s.orders.every(order => order.cityId !== capital.id)).toBe(true);
  });
  it('旧存档的君主城自动移回直辖，空军团自动移除', () => {
    const { s, group } = setup();
    group.cities = [{ id: rulerCityId(s)! }];
    expect(validGame(s)).toBe(true);
    expect(parseSave(JSON.stringify(s)).corps).toEqual([]);
  });
  it('君主迁入军团辖城后该城回归直辖，迁出后不会自动编回', () => {
    const { s, city } = setup();
    const chief = s.officers.find(o => o.id === ruler(s, s.playerForceId)!.rulerId)!;
    const origin = chief.cityId;
    chief.cityId = city.id;
    refreshCorps(s);
    expect(s.corps).toEqual([]);
    chief.cityId = origin;
    refreshCorps(s);
    expect(corpsForCity(s, city)).toBeUndefined();
  });
  it('君主在途时保留出发城直辖，抵达后以新驻城为准', () => {
    const { s, city, group } = setup();
    const chief = s.officers.find(o => o.id === ruler(s, s.playerForceId)!.rulerId)!;
    const origin = chief.cityId!;
    chief.cityId = null;
    s.orders.push({ kind: 'move', cityId: origin, officerId: chief.id, forceId: s.playerForceId, targetId: city.id, slot: 0 });
    group.cities.push({ id: origin });
    refreshCorps(s);
    expect(rulerCityId(s)).toBe(origin);
    expect(group.cities).toEqual([{ id: city.id }]);
    chief.cityId = city.id;
    refreshCorps(s);
    expect(rulerCityId(s)).toBe(city.id);
    expect(s.corps).toEqual([]);
  });
  it('继位后以新君主所在城为直辖城', () => {
    const { s, city, officers } = setup();
    inherit(s, officers[0].id);
    refreshCorps(s);
    expect(rulerCityId(s)).toBe(city.id);
    expect(s.corps).toEqual([]);
    expect(automaticDefense(s, city)).toBe(false);
  });
  it('先分配预备役，只征所缺，已行动武将可以受兵', () => {
    const { s, city, officers } = setup();
    const o = officers[0];
    o.arms -= 800; o.acted = true; city.reserve = 500;
    delegateCorps(s);
    expect(city.populationMonth?.recruited).toBe(300);
    expect(o.arms).toBe(capacity(o));
    expect(city.reserve).toBe(0);
    expect(s.orders.every(order => order.officerId !== o.id)).toBe(true);
    expect(s.logs.at(-1)?.details?.join('\n')).toContain('征兵300');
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
    const { s, city } = setup();
    city.farming = 0; city.food = 30000; city.avoid = 100;
    const next = endMonth(s);
    expect(next.logs.filter(l => l.details)).toHaveLength(1);
    expect(s.logs.some(l => l.details)).toBe(false);
    expect(next.cities[city.id].farming).toBeGreaterThan(0);
    expect(next.logs.find(l => l.details)?.details?.[0]).toContain('农业+');
    expect(endMonth({ ...next, phase: 'execution' })).toEqual({ ...next, phase: 'execution' });
  });
  it.each(['farming', 'commerce', 'devotion', 'prevention'] as const)('%s方针实际改变对应数值并记录收益', policy => {
    const { s, city, officers, group } = setup();
    group.policy = policy;
    city.farming = 0; city.commerce = 0; city.devotion = 80; city.avoid = 0;
    officers.slice(1).forEach(o => o.acted = true);
    const expected = { farming: ['farming', '农业'], commerce: ['commerce', '商业'],
      devotion: ['devotion', '民忠'], prevention: ['avoid', '防灾'] } as const;
    const [field, label] = expected[policy];
    const before = city[field];
    const money = city.money;
    delegateCorps(s);
    expect(city[field]).toBeGreaterThan(before);
    expect(s.orders).toHaveLength(1);
    expect(city.money).toBe(money - cost(s.orders[0].kind).money);
    expect(s.logs.at(-1)?.details?.[0]).toContain(label + '+' + (city[field] - before));
    expect(s.logs.at(-1)?.text).toContain('执行1项内政');
  });
  it('手动行动不会被军团重复使用，无钱宴请的原因逐将写入月报', () => {
    const { s, city, officers } = setup();
    city.farming = 0;
    city.avoid = 100; city.devotion = 100; city.populationLimit = city.population;
    const manual = applyCommand(s, { cityId: city.id, officerId: officers[0].id, kind: 'assart' }).state;
    manual.cities[city.id].money = 0;
    here(manual, manual.cities[city.id]).filter(o => o.id !== officers[0].id).forEach(o => o.thew = 0);
    const farming = manual.cities[city.id].farming;
    delegateCorps(manual);
    expect(manual.orders).toHaveLength(1);
    expect(manual.cities[city.id].farming).toBe(farming);
    const details = manual.logs.at(-1)!.details!.join('\n');
    expect(details).toContain(officers[0].name + ' · 已手动下令');
    expect(details).toContain('自动宴请失败：金钱不足');
    expect(manual.logs.at(-1)?.text).toContain('执行0项内政');
  });
  it('没有驻将与全部已行动分别报告，直辖城池保持不变', () => {
    const { s, city, officers } = setup();
    const direct = s.cities.find(c => c.forceId === s.playerForceId && c.id !== city.id)!;
    const before = structuredClone(direct);
    officers.forEach(o => o.acted = true);
    delegateCorps(s);
    expect(s.logs.at(-1)?.details?.join('\n')).toContain('已手动下令');
    expect(s.logs.at(-1)?.details?.join('\n')).not.toContain('无驻城武将');
    officers.forEach(o => o.cityId = null);
    delegateCorps(s);
    expect(s.logs.at(-1)?.details?.join('\n')).toContain('无驻城武将');
    expect(direct).toEqual(before);
  });
  it('每名武将单独记录开垦收益与花费，收益合计等于实际增量', () => {
    const { s, city, officers } = setup();
    city.farming = 0;
    const money = city.money;
    delegateCorps(s);
    const lines = s.logs.at(-1)!.details!;
    let farming = 0;
    for (const o of officers) {
      const line = lines.find(line => line.includes(o.name + ' · 开垦：'))!;
      expect(line).toBeDefined();
      farming += Number(line.match(/农业\+(\d+)/)![1]);
      expect(line).toContain('金钱-' + cost('assart').money);
      expect(line).toContain('体力-' + cost('assart').thew);
    }
    expect(farming).toBe(city.farming);
    expect(city.money).toBe(money - officers.length * cost('assart').money);
  });
  it('低体力先宴请再施政，宴请不占行动并分别记录两次结果', () => {
    const { s, city, officers } = setup();
    const o = officers[0];
    officers.slice(1).forEach(person => person.acted = true);
    o.thew = 0; city.farming = 0;
    city.money = cost('treat').money + cost('assart').money;
    delegateCorps(s);
    expect(s.orders.map(order => order.kind)).toEqual(['assart']);
    expect(o.thew).toBe(50 - cost('assart').thew);
    expect(city.money).toBe(0);
    expect(city.farming).toBeGreaterThan(0);
    const lines = s.logs.at(-1)!.details!;
    const banquet = lines.findIndex(line => line.includes(o.name + ' · 宴请1次：'));
    expect(banquet).toBeGreaterThan(0);
    expect(lines[banquet]).toContain('体力+50');
    expect(lines[banquet]).toContain('金钱-' + cost('treat').money);
    expect(lines[banquet + 1]).toContain(o.name + ' · 开垦：农业+' + city.farming);
    expect(lines.filter(line => line.includes(' · 宴请'))).toHaveLength(1);
  });
  it('体力足够时不宴请，收益被上限截断时报告实际收益', () => {
    const { s, city, officers } = setup();
    officers.slice(1).forEach(o => o.acted = true);
    city.farming = city.farmingLimit - 1;
    delegateCorps(s);
    const lines = s.logs.at(-1)!.details!;
    expect(lines.join('\n')).not.toContain(' · 宴请');
    expect(lines.find(line => line.includes(' · 开垦：'))).toContain('农业+1');
    expect(city.farming).toBe(city.farmingLimit);
  });
  it('宴请后无钱执行任何内政时，不提前花费宴请费', () => {
    const { s, city, officers } = setup();
    const o = officers[0];
    officers.slice(1).forEach(person => person.acted = true);
    o.thew = 0; city.avoid = 100; city.devotion = 100; city.populationLimit = city.population;
    city.farming = 0; city.commerce = 0;
    city.money = cost('treat').money;
    const money = city.money;
    delegateCorps(s);
    expect(s.orders).toEqual([]);
    expect(city.money).toBe(money);
    expect(o.thew).toBe(0);
    expect(s.logs.at(-1)!.details!.join('\n')).not.toContain(' · 宴请');
  });
  it('无可发展项目时自动宴请并派遣搜索', () => {
    const { s, city, officers } = setup();
    city.farming = city.farmingLimit; city.commerce = city.commerceLimit;
    city.avoid = 100; city.devotion = 100; city.populationLimit = city.population;
    officers.forEach(o => o.thew = 0);
    delegateCorps(s);
    expect(s.orders.map(order => order.kind)).toEqual(officers.map(() => 'search'));
    for (const o of officers) {
      expect(s.logs.at(-1)!.details!.join('\n')).toContain(o.name + ' · 宴请');
      expect(s.logs.at(-1)!.details!.join('\n')).toContain(o.name + ' · 搜索');
    }
  });
  it('命令队列已满时不宴请、不改变体力或金钱', () => {
    const { s, city, officers } = setup();
    const o = officers[0];
    officers.forEach(person => person.thew = 0);
    s.orders = Array.from({ length: 200 }, (_, slot) => ({ kind: 'assart' as const,
      cityId: city.id, officerId: o.id, forceId: s.playerForceId, slot }));
    const money = city.money;
    delegateCorps(s);
    expect(s.orders).toHaveLength(200);
    expect(city.money).toBe(money);
    expect(officers.every(person => person.thew === 0)).toBe(true);
    expect(s.logs.at(-1)!.details!.join('\n')).toContain('命令队列已满');
  });
  it('自动宴请后按剩余金钱征兵，实际征兵和补兵结果逐将可查', () => {
    const { s, city, officers } = setup();
    const o = officers[0];
    officers.slice(1).forEach(person => person.acted = true);
    o.arms -= 800; o.thew = 0;
    city.money = cost('treat').money + 20;
    delegateCorps(s);
    expect(s.orders.map(order => order.kind)).toEqual(['recruit']);
    expect(city.populationMonth!.recruited).toBe(100);
    expect(city.money).toBe(0);
    expect(o.arms).toBe(capacity(o) - 700);
    const lines = s.logs.at(-1)!.details!;
    expect(lines.find(line => line.includes(o.name + ' · 征兵100人'))).toContain('人口-100');
    expect(lines.find(line => line.includes(o.name + ' · 补兵100'))).toContain('兵力+100');
  });
  it('月末宴请和内政各执行一次，逐将明细随存档保留', () => {
    const { s, city, officers } = setup();
    city.farming = 0; city.food = 30000; city.avoid = 100;
    officers.forEach(o => o.thew = 0);
    const money = city.money;
    const next = endMonth(s);
    expect(next.cities[city.id].money).toBe(money - officers.length * (cost('treat').money + cost('assart').money) - here(next, next.cities[city.id]).length * 5);
    const report = next.logs.find(log => log.details)!;
    expect(report.details!.filter(line => line.includes(' · 宴请1次：'))).toHaveLength(officers.length);
    expect(report.details!.filter(line => line.includes(' · 开垦：'))).toHaveLength(officers.length);
    for (const o of officers) expect(next.officers.find(person => person.id === o.id)!.thew).toBe(50 - cost('assart').thew + 4);
    expect(parseSave(JSON.stringify(next)).logs.find(log => log.details)).toEqual(report);
    expect(s.officers.filter(o => officers.some(person => person.id === o.id)).every(o => o.thew === 0)).toBe(true);
  });
  it('换年后月报仍在右下角，过期月报不继续置顶', () => {
    const { s } = setup();
    s.month = 12;
    delegateCorps(s);
    const report = s.logs.at(-1)!;
    for (let i = 0; i < 12; i++) s.logs.push({ year: s.year + 1, month: 1, text: '人口消息' + i });
    s.year++; s.month = 1;
    expect(recentMilitaryLogs(s)).toHaveLength(6);
    expect(recentMilitaryLogs(s)[0]).toBe(report);
    s.month = 2;
    expect(recentMilitaryLogs(s)).not.toContain(report);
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
