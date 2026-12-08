import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { CityInfo } from './App';
import { here, newGame } from './data';
import { settleMonth } from './turn';
import { cityMonthlyUpkeep } from './upkeep';

function fixture() {
  const state = newGame('1', 1, 42);
  state.month = 3; // 下月无税收和收粮。
  const city = state.cities.find(c => c.forceId === state.playerForceId)!;
  const template = here(state, city)[0];
  state.officers = [
    { ...template, id: 0, arms: 100, acted: false },
    { ...template, id: 1, arms: 200, acted: true },
    { ...template, id: 2, arms: 999, status: 'free' },
    { ...template, id: 3, arms: 999, status: 'captive' },
    { ...template, id: 4, arms: 999, status: 'hidden' },
    { ...template, id: 5, arms: 999, cityId: null },
    { ...template, id: 6, arms: 999, forceId: 2 },
  ];
  city.satrapId = 0;
  Object.assign(city, { money: 100, food: 1000, reserve: 249, state: 0, avoid: 100 });
  return { state, city };
}

describe('城市每月工资与军粮', () => {
  it.each([1, 2])('势力%d每名在任武将扣5钱，已行动仍领薪，在野俘虏未登场和出城者不计', forceId => {
    const { state, city } = fixture();
    city.forceId = forceId;
    for (const o of state.officers) o.forceId = o.id === 6 ? 3 : forceId;
    expect(cityMonthlyUpkeep(state, city)).toEqual({ money: 10, food: 10 });
    settleMonth(state);
    expect(city.money).toBe(90);
    expect(city.food).toBe(990);
  });

  it('余额不足扣至零；空城无工资和军粮开销', () => {
    const { state, city } = fixture();
    city.money = 3;
    settleMonth(state);
    expect(city.money).toBe(0);
    city.forceId = null;
    expect(cityMonthlyUpkeep(state, city)).toEqual({ money: 0, food: 0 });
    settleMonth(state);
    expect(city.money).toBe(0);
  });

  it('状态弹窗在钱粮余额旁显示与结算一致的每月消耗', () => {
    const { state, city } = fixture();
    const html = renderToStaticMarkup(createElement(CityInfo, {
      state, cityId: city.id, onClose: () => {}, onCommand: () => {},
    }));
    expect(html).toMatch(/baye-resource-balance"><span>100<\/span><small[^>]*>−10 \/ 月<\/small>/);
    expect(html).toMatch(/baye-resource-balance"><span>1000<\/span><small[^>]*>−10 \/ 月<\/small>/);
  });
});
