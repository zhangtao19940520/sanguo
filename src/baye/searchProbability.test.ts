import { afterEach, describe, expect, it, vi } from 'vitest';
import * as rng from '../engine/rng';
import { data, here, newGame } from './data';
import { execute } from './strategy';
import { searchRefuseLines } from './officerLines';
import type { OrderReport } from './types';

afterEach(() => vi.restoreAllMocks());

function fixture(iq: number) {
  const s = newGame('1', 1, 42);
  const city = s.cities.find(c => c.forceId === s.playerForceId)!;
  const actor = here(s, city, true)[0];
  actor.iq = iq;
  const target = s.officers.find(o => o.status === 'free')!;
  for (const o of s.officers) {
    if (o.status === 'free') o.cityId = (city.id + 1) % s.cities.length;
  }
  target.cityId = city.id;
  target.bole = actor.id;
  const search = (reports?: OrderReport[]) => execute(s, {
    kind: 'search', cityId: city.id, officerId: actor.id,
    forceId: s.playerForceId, slot: 0,
  }, reports);
  return { s, city, actor, target, search };
}

describe('搜索武将概率调整', () => {
  it.each(['1', '2', '3', '4'])('剧本 %s 每件道具只出现一次，城市道具可由任意武将搜索', period => {
    const periodData = data.periods[period as keyof typeof data.periods];
    const forceId = periodData.persons.find(p => p.is_king && data.cities.some(c => c.periods[period as keyof typeof c.periods].belong_king_id1 === p.id + 1))!.id;
    const s = newGame(period, forceId, 42);
    const actor = s.officers.find(o => o.forceId === forceId && o.name !== '曹操' && o.name !== '赵云')!;
    actor.iq = 150;
    const random = vi.spyOn(rng, 'randInt');
    const pickItem = vi.spyOn(rng, 'pick');
    for (const item of data.goods) {
      const equipped = s.officers.filter(o => o.equip.includes(item.id));
      const locations = s.cities.flatMap(city => city.goods.filter(g => g.id === item.id).map(g => ({ city, g })));
      expect(equipped.length + locations.length, `${period}/${item.name}`).toBe(1);
      if (!locations.length) continue;
      const { city, g } = locations[0];
      city.forceId = forceId;
      actor.cityId = city.id;
      const index = city.goods.filter(entry => !entry.found).indexOf(g);
      random.mockReset().mockImplementation((_s, min) => min).mockReturnValueOnce(507).mockReturnValueOnce(0);
      pickItem.mockImplementation((_state, list) => list[index]);
      execute(s, { kind: 'search', cityId: city.id, officerId: actor.id, forceId, slot: 0 });
      expect(g.found, `${period}/${item.name}`).toBe(true);
    }
  });

  it.each([['2', '夏侯恩'], ['4', '赵云']])('剧本 %s 保留%s装备的青虹剑', (period, name) => {
    const periodData = data.periods[period as keyof typeof data.periods];
    const forceId = periodData.persons.find(p => p.is_king && data.cities.some(c => c.periods[period as keyof typeof c.periods].belong_king_id1 === p.id + 1))!.id;
    const s = newGame(period, forceId, 42);
    const sword = data.goods.find(g => g.name === '青虹剑')!;
    expect(s.officers.find(o => o.name === name)!.equip).toContain(sword.id);
    expect(s.cities.some(c => c.goods.some(g => g.id === sword.id))).toBe(false);
  });

  it.each([55, 80, 150])('智力 %i 的得将率精确为最初的 2.028 倍，保留智力取整', iq => {
    const { s, target, search } = fixture(iq);
    const random = vi.spyOn(rng, 'randInt');
    let joined = 0;
    // 穷举结果分支及智力骰，避免统计抽样误差。
    for (let outcome = 0; outcome < 2000; outcome++) {
      for (let discovery = 0; discovery < 75; discovery++) {
        target.status = 'free';
        target.forceId = null;
        s.logs = [];
        random.mockReset().mockImplementation((_s, min) => min)
          .mockReturnValueOnce(outcome).mockReturnValueOnce(discovery);
        search();
        if (s.officers.find(o => o.id === target.id)!.status === 'active') joined++;
      }
    }
    const oldProbability = Math.ceil(iq / 2) / (4 * 150);
    expect(joined / (2000 * 75)).toBeCloseTo(oldProbability * 1.3 * 1.3 * 1.2, 12);
  });

  it('非伯乐也会报告访到武将及拒仕，武将仍留在当地在野', () => {
    const { s, city, actor, target, search } = fixture(80);
    target.bole = actor.id + 1;
    vi.spyOn(rng, 'randInt').mockReturnValueOnce(0).mockReturnValueOnce(0);
    const reports: OrderReport[] = [];
    search(reports);
    expect(target.status).toBe('free');
    expect(target.forceId).toBeNull();
    expect(target.cityId).toBe(city.id);
    expect(reports).toHaveLength(2);
    expect(reports[0].text).toBe(`${actor.name}访到${target.name}，但因伯乐不符，未能招揽。`);
    expect(s.logs.at(-1)?.text).toBe(reports[0].text);
    expect(reports[1].officerId).toBe(target.id);
    expect(searchRefuseLines).toContain(reports[1].text);
  });

  it('普通武将仍按 IQ/110 加入，指定伯乐仍须匹配', () => {
    const { actor, target, search } = fixture(80);
    const random = vi.spyOn(rng, 'randInt');
    target.bole = null;
    random.mockReturnValueOnce(0).mockReturnValueOnce(0).mockReturnValueOnce(80);
    search();
    expect(target.status).toBe('free');
    random.mockReturnValueOnce(0).mockReturnValueOnce(0).mockReturnValueOnce(79)
      .mockReturnValueOnce(70);
    search();
    expect(target.status).toBe('active');
    target.status = 'free';
    target.forceId = null;
    target.bole = actor.id + 1;
    random.mockReturnValueOnce(0).mockReturnValueOnce(0);
    search();
    expect(target.status).toBe('free');
  });

  it('道具、金钱、粮食分支概率保持 12.5%、25%、25%', () => {
    const { s, city, search } = fixture(150);
    const item = data.goods.find(g => !g.appear_condition[s.period as keyof typeof g.appear_condition].bole_person_id1)!;
    const random = vi.spyOn(rng, 'randInt');
    let goods = 0, money = 0, food = 0;
    for (let outcome = 0; outcome < 2000; outcome++) {
      city.goods = [{ id: item.id, found: false }];
      city.money = 0;
      city.food = 0;
      s.logs = [];
      random.mockReset().mockImplementation((_s, min) => min)
        .mockReturnValueOnce(outcome);
      search();
      if (city.goods[0].found) goods++;
      if (city.money > 0) money++;
      if (city.food > 0) food++;
    }
    expect([goods / 2000, money / 2000, food / 2000]).toEqual([0.125, 0.25, 0.25]);
  });
});
