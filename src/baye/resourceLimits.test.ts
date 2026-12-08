import { describe, expect, it } from 'vitest';
import { here, newGame } from './data';
import { applyCommand, execute } from './strategy';
import { settleMonth } from './turn';
import { parseSave, serializeSave, validGame } from './save';
import type { IncomeEntry } from './types';

function fixture() {
  const s = newGame('1', 1, 42);
  const city = s.cities.find(c => c.forceId === s.playerForceId)!;
  const officer = here(s, city, true)[0];
  city.money = 99999;
  city.food = 99999;
  city.avoid = 100;
  city.population = city.populationLimit;
  city.reserve = 0;
  for (const o of here(s, city)) o.arms = 0;
  return { s, city, officer };
}

describe('城市钱粮十万上限', () => {
  it('旧门槛之上仍有税收和收粮，到十万停止且月末不再截回三万', () => {
    const { s, city } = fixture();
    s.month = 5;
    city.farming = 4000;
    city.commerce = 3000;
    const income: IncomeEntry[] = [];
    settleMonth(s, income);
    expect(city.money).toBe(100000 - here(s, city).length * 5);
    expect(city.food).toBe(100000);
    expect(income.find(i => i.cityId === city.id)).toMatchObject({ tax: 1, grain: 1 });
    s.month = 5;
    city.money = 100000;
    const next: IncomeEntry[] = [];
    settleMonth(s, next);
    expect(city.money).toBe(100000 - here(s, city).length * 5);
    expect(city.food).toBe(100000);
    expect(next.some(i => i.cityId === city.id)).toBe(false);
  });

  it.each([true, false])('买卖粮食均可超过旧上限并封顶十万：卖粮=%s', sell => {
    const { s, city, officer } = fixture();
    const result = applyCommand(s, { kind: 'trade', cityId: city.id, officerId: officer.id, amount: 1000, sell });
    expect(result.error).toBeNull();
    expect(result.state.cities[city.id][sell ? 'money' : 'food']).toBe(100000);
  });

  it('输送和掠夺所得均使用十万上限', () => {
    const { s, city, officer } = fixture();
    const dest = s.cities[city.neighbors[0]];
    dest.forceId = s.playerForceId;
    dest.food = dest.money = 99999;
    let success = false;
    for (let seed = 1; seed <= 20 && !success; seed++) {
      s.rngState = seed;
      execute(s, { kind: 'transport', cityId: city.id, officerId: officer.id,
        targetId: dest.id, forceId: s.playerForceId, slot: 0, food: 1000, money: 1000, arms: 0 });
      success = dest.food === 100000;
    }
    expect(success).toBe(true);
    expect(dest.money).toBe(100000);
    execute(s, { kind: 'plunder', cityId: city.id, officerId: officer.id, forceId: s.playerForceId, slot: 0 });
    expect(city.food).toBe(100000);
    expect(city.money).toBe(100000);
  });

  it('十万钱粮可存档往返，超上限仍拒绝，预备役保持原容量', () => {
    const { s, city } = fixture();
    city.food = city.money = 100000;
    expect(parseSave(serializeSave(s))).toEqual(s);
    city.food++;
    expect(validGame(s)).toBe(false);
    city.food--;
    city.money++;
    expect(validGame(s)).toBe(false);
    city.money--;
    city.reserve = 65536;
    expect(validGame(s)).toBe(false);
  });
});
