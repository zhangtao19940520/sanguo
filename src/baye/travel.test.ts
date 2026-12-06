import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { here, newGame } from './data';
import { applyCommand } from './strategy';
import { resume } from './turn';
import { parseSave, serializeSave } from './save';
import { cityTravelMonths } from './travel';
import { CommandPanel } from './CommandPanel';
import type { Game, OrderReport } from './types';

function fixture() {
  const state = newGame('1', 1, 42);
  const city = state.cities.find(c => c.forceId === state.playerForceId)!;
  const officer = here(state, city, true)[0];
  const [near, far, isolated] = state.cities.filter(c => c.id !== city.id);
  for (const c of state.cities) c.neighbors = [];
  city.neighbors = [near.id];
  near.neighbors = [city.id, far.id];
  far.neighbors = [near.id];
  near.forceId = state.playerForceId;
  far.forceId = null;
  isolated.forceId = state.playerForceId;
  city.money = 1000;
  near.food = 10000;
  far.food = 10000;
  far.state = 0;
  far.avoid = 100;
  return { state, city, officer, near, far, isolated };
}
function nextMonth(state: Game, reports: OrderReport[] = []) {
  state.phase = 'execution';
  return resume(state, reports);
}

describe('跨城移动', () => {
  it('按最短相邻连接计月，排除本城和不可达城池', () => {
    const { state, city, near, far, isolated } = fixture();
    expect(cityTravelMonths(state, city.id, near.id)).toBe(1);
    expect(cityTravelMonths(state, city.id, far.id)).toBe(2);
    expect(cityTravelMonths(state, city.id, isolated.id)).toBeNull();
    expect(cityTravelMonths(state, city.id, city.id)).toBeNull();
    city.neighbors.push(far.id);
    expect(cityTravelMonths(state, city.id, far.id)).toBe(1);
  });

  it.each([1, null])('两段路程在第二个月抵达，存读档保留行军和兵力（归属%s）', forceId => {
    const { state, city, officer, far } = fixture();
    far.forceId = forceId;
    const result = applyCommand(state, { kind: 'move', cityId: city.id, officerId: officer.id, targetId: far.id });
    expect(result.error).toBeNull();
    expect(result.state.orders[0].remainingMonths).toBe(2);
    const reports: OrderReport[] = [];
    const first = nextMonth(result.state, reports);
    expect(first.orders).toHaveLength(1);
    expect(first.orders[0].remainingMonths).toBe(1);
    expect(first.officers.find(o => o.id === officer.id)?.cityId).toBeNull();
    expect(first.cities[far.id].forceId).toBe(forceId);
    expect(reports.some(r => r.text.includes('还需1个月'))).toBe(true);
    const second = nextMonth(parseSave(serializeSave(first)), reports);
    expect(second.orders).toHaveLength(0);
    const arrived = second.officers.find(o => o.id === officer.id)!;
    expect(arrived.cityId).toBe(far.id);
    expect(arrived.arms).toBe(officer.arms);
    expect(second.cities[far.id].forceId).toBe(state.playerForceId);
    expect(reports.some(r => r.text.includes('已抵达'))).toBe(true);
  });

  it('邻城一个月抵达；途中目的地被敌军占领则抵达时返回', () => {
    const { state, city, officer, near, far } = fixture();
    const command = { kind: 'move' as const, cityId: city.id, officerId: officer.id, targetId: near.id };
    const adjacent = nextMonth(applyCommand(state, command).state);
    expect(adjacent.officers.find(o => o.id === officer.id)?.cityId).toBe(near.id);
    expect(adjacent.orders).toHaveLength(0);
    const travelling = nextMonth(applyCommand(state, { ...command, targetId: far.id }).state);
    travelling.cities[far.id].forceId = 2;
    const reports: OrderReport[] = [];
    const returned = nextMonth(travelling, reports);
    expect(returned.officers.find(o => o.id === officer.id)?.cityId).toBe(city.id);
    expect(returned.cities[far.id].forceId).toBe(2);
    expect(returned.orders).toHaveLength(0);
    expect(reports.some(r => r.text.includes('移动失败'))).toBe(true);
  });

  it('敌城与不可达城池拒绝下令，列表显示远城及耗时', () => {
    const { state, city, officer, near, far, isolated } = fixture();
    near.forceId = 2;
    const command = { kind: 'move' as const, cityId: city.id, officerId: officer.id, targetId: near.id };
    expect(applyCommand(state, command).state).toBe(state);
    expect(applyCommand(state, { ...command, targetId: isolated.id }).error).toBe('目标城池没有可达路线');
    const html = renderToStaticMarkup(createElement(CommandPanel, {
      state, cityId: city.id, kind: 'move', onClose: () => {}, onSubmit: () => {}, onSubmitMany: () => {},
    }));
    const options = [...html.matchAll(/<input\b[^>]*name="move-target"[^>]*>/g)]
      .map(([input]) => Number(input.match(/value="(\d+)"/)![1]));
    expect(options).toEqual([far.id]);
    expect(html).toContain('2个月');
  });
});
