import { afterEach, describe, expect, it } from 'vitest';
import { endTurnWithReport, newGame } from './engine';
import { scenario194 } from './data/scenario194';
import { useStore } from './store';

afterEach(() => useStore.setState({ state: null, incomeReport: null, report: null, war: null, turnProgress: null }));

describe('征税与秋收提醒', () => {
  it.each([7, 10])('%i 月记录实际入库额及结算日期，不混入月度消耗', (month) => {
    const state = newGame(scenario194, '曹操', 42);
    state.month = month;
    const result = endTurnWithReport(state);
    const income = result.income!;
    expect(income.kind).toBe(month === 7 ? 'tax' : 'harvest');
    expect(income.year).toBe(state.year);
    expect(income.month).toBe(month);
    expect(result.state.month).toBe(month + 1);
    const cities = result.state.cities.filter((city) => city.forceId === state.playerForceId);
    expect(income.cities).toEqual(cities.map((city) => ({
      cityId: city.id, name: city.name,
      amount: Math.round(month === 7 ? city.commerce * 2 : city.agriculture * 6),
    })));
    expect(income.total).toBe(income.cities.reduce((total, city) => total + city.amount, 0));
    expect(result.events.some((event) => event.text.includes(`入库 +${income.total.toLocaleString('zh-CN')}`))).toBe(true);
  });

  it('普通月份不生成收入弹窗', () => {
    const state = newGame(scenario194, '曹操', 42);
    state.month = 6;
    expect(endTurnWithReport(state).income).toBeNull();
  });

  it('每次结算都提醒，关闭提醒后保留战报，避免重复推进回合', () => {
    const state = newGame(scenario194, '曹操', 42);
    state.month = 7;
    useStore.setState({ state, incomeReport: null, war: null, turnProgress: null });
    useStore.getState().nextTurn();
    expect(useStore.getState().incomeReport?.kind).toBe('tax');
    const settled = useStore.getState().state;
    useStore.getState().nextTurn();
    expect(useStore.getState().state).toBe(settled);
    useStore.getState().dismissIncomeReport();
    expect(useStore.getState().incomeReport).toBeNull();
    expect(useStore.getState().report?.some((line) => line.includes('七月征税'))).toBe(true);
    const autumn = structuredClone(settled!);
    autumn.month = 10;
    useStore.setState({ state: autumn });
    useStore.getState().nextTurn();
    while (useStore.getState().war) useStore.getState().chooseBattle(false);
    expect(useStore.getState().incomeReport?.kind).toBe('harvest');
    useStore.getState().toMenu();
    expect(useStore.getState().incomeReport).toBeNull();
  });
});
