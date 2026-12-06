import { describe, expect, it } from 'vitest';
import { here, newGame, ruler, selectable } from './data';
import { updateSatraps } from './satrap';
import { parseSave, serializeSave } from './save';
import { settleMonth } from './turn';

function fixture() {
  const s = newGame('1', 1, 42);
  const city = s.cities.find(c => c.name === '南皮')!;
  for (const o of s.officers) if (o.cityId === city.id) o.cityId = 0;
  city.forceId = s.playerForceId;
  const people = s.officers.filter(o => o.status === 'active' &&
    !s.forces.some(f => f.rulerId === o.id)).slice(0, 3);
  for (const o of people) Object.assign(o, {
    cityId: city.id, forceId: s.playerForceId, devotion: 90, iq: 80, war: 80,
  });
  return { s, city, people };
}

describe('太守选择优先级', () => {
  it.each([
    { name: '忠诚优先于智力和武力', first: [100, 40, 40], second: [99, 100, 100] },
    { name: '忠诚相同则智力优先于武力', first: [90, 90, 40], second: [90, 80, 100] },
    { name: '忠诚和智力相同则比较武力', first: [90, 80, 90], second: [90, 80, 80] },
  ])('$name', ({ first, second }) => {
    const { s, city, people } = fixture();
    people[2].devotion = 0;
    Object.assign(people[0], { devotion: first[0], iq: first[1], war: first[2] });
    Object.assign(people[1], { devotion: second[0], iq: second[1], war: second[2] });
    city.satrapId = people[1].id;
    updateSatraps(s);
    expect(city.satrapId).toBe(people[0].id);
  });

  it('君主在城时优先担任太守，即使三项数值都更低且已行动', () => {
    const { s, city } = fixture();
    const chief = s.officers.find(o => o.id === ruler(s, s.playerForceId)!.rulerId)!;
    Object.assign(chief, { cityId: city.id, devotion: 0, iq: 1, war: 1, acted: true });
    updateSatraps(s);
    expect(city.satrapId).toBe(chief.id);
  });

  it('排除俘虏、在野、敌将和不在城中的武将；空城没有太守', () => {
    const { s, city, people } = fixture();
    people[0].status = 'captive';
    people[1].status = 'free';
    people[2].forceId = s.forces.find(f => f.id !== s.playerForceId)!.id;
    updateSatraps(s);
    expect(city.satrapId).toBeNull();
    people[0].status = 'active';
    people[0].cityId = null;
    updateSatraps(s);
    expect(city.satrapId).toBeNull();
    people[0].cityId = city.id;
    city.forceId = null;
    updateSatraps(s);
    expect(city.satrapId).toBeNull();
  });

  it('三项相同保持名册顺序，刷新不改变武将名册和随机状态', () => {
    const { s, city, people } = fixture();
    const before = structuredClone(s.officers);
    const seed = s.rngState;
    updateSatraps(s);
    expect(city.satrapId).toBe(people[0].id);
    expect(s.officers).toEqual(before);
    expect(s.rngState).toBe(seed);
  });

  it('所有剧本开局均按统一规则选择', () => {
    for (const period of ['1', '2', '3', '4']) {
      const s = newGame(period, selectable(period)[0].id, 42);
      for (const city of s.cities) {
        const people = here(s, city);
        const chief = people.find(o => o.id === ruler(s, city.forceId)?.rulerId);
        const best = [...people].sort((a, b) => b.devotion - a.devotion || b.iq - a.iq || b.war - a.war)[0];
        expect(city.satrapId).toBe((chief ?? best)?.id ?? null);
      }
    }
  });

  it('旧存档读入及月末刷新会应用新规则', () => {
    const { s, city, people } = fixture();
    people[0].devotion = 100;
    people[0].iq = 40;
    people[1].iq = 100;
    city.satrapId = people[1].id;
    const loaded = parseSave(serializeSave(s));
    expect(loaded.cities[city.id].satrapId).toBe(people[0].id);
    expect(loaded.rngState).toBe(s.rngState);
    settleMonth(s);
    expect(city.satrapId).toBe(people[0].id);
  });
});
