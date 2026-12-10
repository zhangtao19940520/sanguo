import { afterEach, describe, expect, it, vi } from 'vitest';
import { newGame, here, selectable } from './data';
import {
  newPopulationMonth, naturalGrowth, populationIncomeFactor,
  inspectPopulationGain, recruitMax, recruitQuota, recruitRemaining,
  recruitPopulation, disasterPopulationLoss,
} from './population';
import { applyCommand, domesticLimitReason, make } from './strategy';
import { applyCommands } from './commandBatch';
import { settleMonth, strategyAI } from './turn';
import { load, save, validGame } from './save';

function setup() {
  const state = newGame('1', 1, 42);
  const city = state.cities.find(c => c.forceId === state.playerForceId)!;
  Object.assign(city, {
    population: 100000, populationLimit: 200000,
    populationMonth: newPopulationMonth(100000),
    devotion: 80, avoid: 100, state: 0,
    reserve: 0, money: 20000, food: 10000,
  });
  const officers = here(state, city);
  for (const officer of officers) officer.arms = 0;
  return { state, city, officers };
}
afterEach(() => vi.unstubAllGlobals());

describe('人口增长与城市容量', () => {
  it.each([[0, 300], [80, 780], [100, 900]])('民忠%s时按比例增长%s人', (devotion, growth) => {
    const { city } = setup();
    city.devotion = devotion;
    expect(naturalGrowth(city)).toBe(growth);
  });
  it('容量80%以上放缓，整数增长可到达容量，空城和灾中不增长', () => {
    const { city } = setup();
    city.population = 190000;
    expect(naturalGrowth(city)).toBe(370);
    city.population = 199999;
    expect(naturalGrowth(city)).toBe(1);
    city.population = 200000;
    expect(naturalGrowth(city)).toBe(0);
    city.population = 100000;
    city.forceId = null;
    expect(naturalGrowth(city)).toBe(0);
    city.forceId = 1;
    for (const state of [1, 2, 3, 4]) {
      city.state = state;
      expect(naturalGrowth(city)).toBe(0);
    }
  });
  it('民忠已满时可批量出巡10将增加人口，第11将不消耗行动', () => {
    const { state, city } = setup();
    city.devotion = 100;
    const officers = state.officers.slice(0, 11);
    for (const officer of officers) {
      officer.forceId = state.playerForceId;
      officer.cityId = city.id;
      officer.acted = false;
    }
    const result = applyCommands(state, officers.map(o => ({
      kind: 'inspect', cityId: city.id, officerId: o.id,
    })));
    expect(result.executed).toHaveLength(10);
    expect(result.skipped).toHaveLength(1);
    expect(result.skipped[0].error).toContain('10次');
    const updated = result.state.cities[city.id];
    expect(updated.population).toBeGreaterThanOrEqual(102000);
    expect(updated.populationMonth?.inspectGains).toBe(10);
    expect(updated.populationMonth?.arrivals).toBe(updated.population - 100000);
    expect(updated.devotion).toBe(100);
    expect(inspectPopulationGain(updated)).toBe(0);
    expect(result.state.officers.find(o => o.id === officers[10].id)?.acted).toBe(false);
    updated.devotion = 80;
    expect(domesticLimitReason(updated, 'inspect')).toBeNull();
    expect(city.population).toBe(100000);
  });
  it('出巡迁入有100/500边界，受容量与灾情限制，不浪费灾中次数', () => {
    const { state, city, officers } = setup();
    city.population = 1000;
    expect(inspectPopulationGain(city)).toBe(100);
    city.population = 400000;
    city.populationLimit = 500000;
    expect(inspectPopulationGain(city)).toBe(500);
    city.population = 499980;
    expect(inspectPopulationGain(city)).toBe(20);
    city.state = 3;
    make(state, { kind: 'inspect', cityId: city.id, officerId: officers[0].id }, 1);
    expect(city.population).toBe(499980);
    expect(city.populationMonth?.inspectGains).toBe(0);
    expect(city.devotion).toBeGreaterThanOrEqual(82);
    city.devotion = 100;
    expect(domesticLimitReason(city, 'inspect')).toContain('先治理');
    city.state = 0;
    expect(domesticLimitReason(city, 'inspect')).toBeNull();
  });
});

describe('人口征兵与持久化额度', () => {
  it.each([[1, 1], [5, 1], [6, 2], [10, 2], [105, 21], [501, 101]])(
    '征兵%d人扣%d金，按每5兵1金向上取整', (amount, expectedCost) => {
      const { city } = setup();
      const before = city.money;
      expect(recruitPopulation(city, amount)).toBe(true);
      expect(city.money).toBe(before - expectedCost);
    },
  );
  it('金钱只够5人时，拒绝征6人且不扣资源', () => {
    const { city } = setup();
    city.money = 1;
    const before = structuredClone(city);
    expect(recruitMax(city)).toBe(5);
    expect(recruitPopulation(city, 6)).toBe(false);
    expect(city).toEqual(before);
    expect(recruitPopulation(city, 5)).toBe(true);
    expect(city.money).toBe(0);
  });
  it('月初人口不是100的倍数时，一次用满整数额度仍扣两点民忠', () => {
    const { city } = setup();
    city.population = 64139;
    city.populationMonth = newPopulationMonth(city.population);
    expect(recruitQuota(city)).toBe(641);
    expect(recruitPopulation(city, 641)).toBe(true);
    expect(city.devotion).toBe(78);
    expect(recruitRemaining(city)).toBe(0);
  });
  it('少征也用掉全城当月机会，换将、迁入人口都不能再次征兵', () => {
    const { state, city, officers } = setup();
    const command = { kind: 'recruit' as const, cityId: city.id, officerId: officers[0].id, amount: 500 };
    const result = applyCommand(state, command);
    expect(result.error).toBeNull();
    const updated = result.state.cities[city.id];
    expect(updated.population).toBe(99500);
    expect(updated.reserve).toBe(500);
    expect(updated.money).toBe(19900);
    expect(updated.devotion).toBe(79);
    expect(recruitRemaining(updated)).toBe(0);
    expect(updated.populationMonth?.recruited).toBe(500);
    expect(recruitQuota(updated)).toBe(1000);
    expect(domesticLimitReason(updated, 'recruit')).toContain('本月已征兵');
    const retry = applyCommand(result.state, { ...command, officerId: officers[1].id, amount: 1 });
    expect(retry.error).toContain('本月已征兵');
    expect(retry.state).toBe(result.state);
    // New arrivals do not replenish this month's fixed quota.
    updated.population += 500;
    expect(recruitRemaining(updated)).toBe(0);
    expect(recruitPopulation(updated, 1)).toBe(false);
  });
  it('征兵保留容量10%，同时遵守金钱、民忠和预备役容量限制', () => {
    const { city } = setup();
    city.population = 20500;
    expect(recruitMax(city)).toBe(500);
    expect(recruitPopulation(city, 501)).toBe(false);
    expect(recruitPopulation(city, 500)).toBe(true);
    expect(city.population).toBe(20000);
    expect(recruitMax(city)).toBe(0);
    city.populationMonth = newPopulationMonth(100000);
    city.population = 100000;
    city.reserve = 65534;
    expect(recruitMax(city)).toBe(1);
    city.reserve = 0;
    city.money = 2;
    expect(recruitMax(city)).toBe(10);
    city.money = 20000;
    city.devotion = 10;
    expect(recruitMax(city)).toBe(250);
    city.devotion = 0;
    expect(recruitMax(city)).toBe(0);
  });
  it('高人口和高民忠时每次最多2500兵，超限失败不消耗征兵机会', () => {
    const { city } = setup();
    city.population = 300000;
    city.populationLimit = 500000;
    city.populationMonth = newPopulationMonth(city.population);
    city.devotion = 100;
    expect(recruitMax(city)).toBe(2500);
    expect(recruitPopulation(city, 2501)).toBe(false);
    expect(city.populationMonth.recruited).toBe(0);
    expect(recruitPopulation(city, 2500)).toBe(true);
    expect(city.reserve).toBe(2500);
    expect(recruitMax(city)).toBe(0);
  });
  it('0与非法数量不产生人口或军队变化', () => {
    const { state, city, officers } = setup();
    for (const amount of [0, -1, 0.5, NaN, Infinity, 1001]) {
      const result = applyCommand(state, { kind: 'recruit', cityId: city.id, officerId: officers[0].id, amount });
      expect(result.error).toBeTruthy();
      expect(result.state).toBe(state);
    }
  });
  it('征兵一次只占执行将行动，不影响其他城；下月恢复机会', () => {
    const { state, city, officers } = setup();
    const another = state.cities.find(c => c.forceId === state.playerForceId && c.id !== city.id);
    // 单城势力夹具借用邻城验证限制属于城池，不属于势力。
    const other = another ?? state.cities[city.neighbors[0]];
    const otherMax = recruitMax(other);
    const result = applyCommand(state, { kind: 'recruit', cityId: city.id, officerId: officers[0].id, amount: 1 });
    expect(result.error).toBeNull();
    const updated = result.state;
    expect(updated.officers.find(o => o.id === officers[0].id)!.acted).toBe(true);
    expect(updated.officers.find(o => o.id === officers[1].id)!.acted).toBe(false);
    expect(recruitMax(updated.cities[city.id])).toBe(0);
    expect(recruitMax(updated.cities[other.id])).toBe(otherMax);
    settleMonth(updated);
    expect(recruitMax(updated.cities[city.id])).toBeGreaterThan(0);
    const next = applyCommand(updated, { kind: 'recruit', cityId: city.id, officerId: officers[1].id, amount: 1 });
    expect(next.error).toBeNull();
  });
  it('取消和非法数量不消耗征兵机会，出巡安民不能刷新已用机会', () => {
    const { state, city, officers } = setup();
    const command = { kind: 'recruit' as const, cityId: city.id, officerId: officers[0].id, amount: 1001 };
    expect(applyCommand(state, command).error).toBeTruthy();
    expect(city.populationMonth!.recruited).toBe(0);
    expect(recruitMax(city)).toBe(1000);
    const preview = applyCommand(state, { ...command, amount: 100 });
    expect(preview.error).toBeNull();
    expect(recruitMax(city)).toBe(1000); // 预览不提交，原状态仍可征兵。
    const after = preview.state;
    make(after, { kind: 'inspect', cityId: city.id, officerId: officers[1].id }, state.playerForceId);
    expect(recruitMax(after.cities[city.id])).toBe(0);
    expect(recruitPopulation(after.cities[city.id], 1)).toBe(false);
  });
  it('旧v2存档补齐月初记录，新档读写保留已用额度与出巡次数', () => {
    const storage = new Map<string, string>();
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => storage.get(key) ?? null,
      setItem: (key: string, value: string) => storage.set(key, value),
    });
    const { state, city } = setup();
    for (const c of state.cities) delete c.populationMonth;
    expect(validGame(state)).toBe(true);
    storage.set('sgby.v2.0', JSON.stringify(state));
    const migrated = load(0)!;
    expect(migrated.cities[city.id].populationMonth).toEqual(newPopulationMonth(100000));
    const updated = migrated.cities[city.id];
    expect(recruitPopulation(updated, 500)).toBe(true);
    updated.populationMonth!.inspectGains = 10;
    updated.populationMonth!.arrivals = 5000;
    updated.population += 5000;
    expect(save(migrated)).toBeNull();
    const reloaded = load(0)!;
    expect(recruitRemaining(reloaded.cities[city.id])).toBe(0);
    expect(recruitMax(reloaded.cities[city.id])).toBe(0);
    expect(reloaded.cities[city.id].populationMonth?.inspectGains).toBe(10);
    reloaded.cities[city.id].populationMonth!.recruited = -1;
    expect(validGame(reloaded)).toBe(false);
  });
});

describe('人口收入与灾害结算', () => {
  it.each([[40000, 0.76], [100000, 0.85], [160000, 0.94], [200000, 1]])('人口%s对应收入系数%s', (population, factor) => {
    const { city } = setup();
    city.population = population;
    expect(populationIncomeFactor(city)).toBeCloseTo(factor);
  });
  it('6月税收与收粮按结算前人口打折，平民不额外耗仓粮', () => {
    const { state, city } = setup();
    state.month = 5;
    city.farming = 4000;
    city.commerce = 3000;
    settleMonth(state);
    expect(city.food).toBe(10850);
    expect(city.money).toBe(21275 - here(state, city).length * 5);
    expect(city.population).toBe(100780);
    expect(city.populationMonth).toEqual(newPopulationMonth(100780));
  });
  it.each([[1, 2000], [2, 500], [3, 1000], [4, 500]])('灾情%s损失%s人口，不同时自然增长', (disaster, loss) => {
    const { state, city } = setup();
    city.state = disaster;
    expect(disasterPopulationLoss(city)).toBe(loss);
    settleMonth(state);
    expect(city.population).toBe(100000 - loss);
    expect(state.logs.some(l => l.text.includes(`灾害损失−${loss}`))).toBe(true);
  });
  it('缺粮饥荒当月扣人口，治理后下个月恢复自然增长', () => {
    const { state, city, officers } = setup();
    city.reserve = 1000;
    city.food = 0;
    settleMonth(state);
    expect(city.state).toBe(1);
    expect(city.population).toBe(98000);
    const result = applyCommand(state, { kind: 'govern', cityId: city.id, officerId: officers[0].id });
    expect(result.error).toBeNull();
    const recovered = result.state.cities[city.id];
    recovered.food = 10000;
    const expected = naturalGrowth(recovered);
    settleMonth(result.state);
    expect(recovered.population).toBe(98000 + expected);
  });
  it('随机新灾害当月不追扣人口，保留一个治理窗口', () => {
    let found = false;
    for (let seed = 1; seed <= 100; seed++) {
      const { state, city } = setup();
      state.rngState = seed;
      city.avoid = 0;
      settleMonth(state);
      if (!city.state) continue;
      expect(city.population).toBe(100780);
      found = true;
      break;
    }
    expect(found).toBe(true);
  });
  it('月报分列迁入、征兵、自然增长与灾损，月底重置额度和次数', () => {
    const { state, city, officers } = setup();
    make(state, { kind: 'inspect', cityId: city.id, officerId: officers[0].id }, 1);
    recruitPopulation(city, 500);
    const before = city.population;
    const growth = naturalGrowth(city);
    settleMonth(state);
    expect(city.population).toBe(before + growth);
    expect(state.logs.some(l => l.text.includes('出巡迁入+200，征兵转出−500，灾害损失−0'))).toBe(true);
    expect(city.populationMonth).toEqual(newPopulationMonth(city.population));
    expect(recruitRemaining(city)).toBe(Math.floor(city.population / 100));
  });
  it('空城不增长、不扣灾损，跨月更新人口记录', () => {
    const { state, city } = setup();
    city.forceId = null;
    city.state = 3;
    settleMonth(state);
    expect(city.population).toBe(100000);
    expect(city.populationMonth).toEqual(newPopulationMonth(100000));
  });
  it('四剧本电脑增兵遵守人口守恒与城市月额度', () => {
    let recruited = 0;
    for (const period of ['1', '2', '3', '4']) {
      for (let seed = 1; seed <= 15; seed++) {
        const state = newGame(period, selectable(period)[0].id, seed);
        const troopsBefore = state.cities.reduce((sum, c) => sum + c.reserve, 0) + state.officers.reduce((sum, o) => sum + o.arms, 0);
        const bonus = state.cities.reduce((sum, c) => sum + (c.forceId === null ? 0 : Math.min(200, 65535 - c.reserve)), 0);
        strategyAI(state, true);
        const troopsAfter = state.cities.reduce((sum, c) => sum + c.reserve, 0) + state.officers.reduce((sum, o) => sum + o.arms, 0);
        const total = state.cities.reduce((sum, c) => sum + c.populationMonth!.recruited, 0);
        expect(troopsAfter - troopsBefore).toBe(total + bonus);
        for (const c of state.cities) {
          expect(c.populationMonth!.recruited).toBeLessThanOrEqual(recruitQuota(c));
          expect(c.population).toBe(c.populationMonth!.start + c.populationMonth!.arrivals - c.populationMonth!.recruited);
          expect(c.populationMonth!.inspectGains).toBeLessThanOrEqual(10);
        }
        recruited += total;
      }
    }
    expect(recruited).toBeGreaterThan(0);
  });
});
