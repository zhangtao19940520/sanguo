import { describe, expect, it } from 'vitest';
import { data, newGame, selectable } from './data';
import { parseSave, serializeSave, validGame } from './save';
import { settleMonth } from './turn';

const entries = [
  ['貂蝉', 26, 81, 2, '洛阳', 176],
  ['大乔', 11, 72, 3, '庐江', 177],
  ['小乔', 12, 73, 3, '庐江', 178],
  ['黄月英', 31, 88, 2, '襄阳', 186],
  ['甄氏', 4, 71, 3, '邺', 182],
  ['马云禄', 88, 53, 0, '西凉', 183],
  ['张霸天', 99, 99, 2, null, 193],
] as const;

describe('新游戏新增武将', () => {
  it.each(['1', '2', '3', '4'])('剧本%s的武将能力、开局状态与存档一致', period => {
    const s = newGame(period, selectable(period)[0].id, 42);
    expect(validGame(s)).toBe(true);
    for (const [name, war, iq, armsType, cityName, birthYear] of entries) {
      const matches = s.officers.filter(o => o.name === name);
      expect(matches).toHaveLength(1);
      const o = matches[0];
      expect(o).toMatchObject({ war, iq, armsType, birthYear, forceId: null, level: 1 });
      expect(o.status).toBe(birthYear + 16 <= s.year ? 'free' : 'hidden');
      expect(o.cityId).toBe(o.status === 'free' ? o.appearCity : null);
      if (cityName) expect(s.cities[o.appearCity!].name).toBe(cityName);
    }
    expect(parseSave(serializeSave(s)).officers).toEqual(s.officers);
    expect(s.officers.filter(o => o.id >= 207).every(o => s.year - o.birthYear <= 70)).toBe(true);
    if (period === '1' || period === '2') {
      const originalNames = Object.values(data.periods).flatMap(p =>
        p.persons.filter(o => !o.empty_slot).map(o => o.name),
      );
      expect(new Set(s.officers.map(o => o.name))).toEqual(new Set([...originalNames, ...entries.map(([name]) => name)]));
    }
    const sun = s.officers.find(o => o.name === '孙尚香')!;
    expect(sun).toMatchObject({
      war: 72, iq: 47, birthYear: 193,
      status: period === '3' ? 'active' : period === '4' ? 'free' : 'hidden',
    });
    expect(s.cities[(sun.cityId ?? sun.appearCity)!].name).toBe('建业');
  });

  it('晚期剧本只补登场年龄不超过70岁的武将，保留原剧本已登场的高龄武将', () => {
    const s = newGame('4', selectable('4')[0].id, 42);
    expect(s.officers.some(o => o.name === '董卓')).toBe(false);
    expect(s.officers.find(o => o.name === '曹操')).toMatchObject({ age: 70, status: 'free' });
    expect(s.officers.find(o => o.name === '程昱')).toMatchObject({ age: 84, status: 'active' });
  });

  it('未登场武将在指定年份进入各自城市，包括随机城市的张霸天', () => {
    const s = newGame('1', selectable('1')[0].id, 42);
    for (const [name, , , , , birthYear] of entries) {
      const o = s.officers.find(officer => officer.name === name)!;
      s.year = birthYear + 15;
      s.month = 12;
      settleMonth(s);
      expect(o.status).toBe('free');
      expect(o.cityId).toBe(o.appearCity);
      expect(o.age).toBe(16);
    }
  });

  it('张霸天的随机城市随种子变化且可复现', () => {
    const city = (seed: number) => newGame('4', selectable('4')[0].id, seed)
      .officers.find(o => o.name === '张霸天')!.cityId;
    expect(city(42)).toBe(city(42));
    expect(new Set(Array.from({ length: 100 }, (_, seed) => city(seed))).size).toBeGreaterThan(20);
  });
});
