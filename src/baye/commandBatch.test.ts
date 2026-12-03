import { describe, it, expect } from 'vitest';
import { newGame, here } from './data';
import { applyCommands } from './commandBatch';
import { applyCommand } from './strategy';
import { developmentEstimate } from './commandFeedback';
import type { Command, OrderKind } from './types';
function setup(kind: OrderKind = 'assart') {
  const state = newGame('1', 1, 42),
    city = state.cities.find((c) => c.forceId === 1)!,
    people = here(state, city);
  city.money = 135;
  city.farming = 100;
  city.farmingLimit = 10000;
  return {
    state,
    city,
    people,
    commands: people.map((o) => ({
      kind,
      cityId: city.id,
      officerId: o.id,
    })) as Command[],
  };
}
describe('多选武将批量下令', () => {
  it('单次出巡民忠最多提升10，后续武将继续增加人口，预览与回报遵守上限', () => {
    const { state, city } = setup('inspect');
    city.money = 10000;
    city.devotion = 50;
    city.state = 0;
    city.population = 100000;
    city.populationLimit = 200000;
    city.populationMonth = { start: 100000, recruited: 0, inspectGains: 0, arrivals: 0 };
    const officers = state.officers.filter(o => o.status === 'active').slice(0, 8);
    for (const officer of officers) {
      officer.cityId = city.id;
      officer.forceId = state.playerForceId;
      officer.acted = false;
      officer.thew = 100;
    }
    const commands: Command[] = officers.map(o => ({ kind: 'inspect', cityId: city.id, officerId: o.id }));
    const result = applyCommands(state, commands);
    expect(result.executed).toHaveLength(8);
    expect(result.state.cities[city.id].devotion).toBe(60);
    expect(result.state.cities[city.id].populationMonth?.inspectGains).toBe(8);
    expect(result.state.cities[city.id].population).toBeGreaterThan(101000);
    expect(developmentEstimate(state, city.id, 'inspect', result.executed)).toMatchObject({ min: 60, max: 60 });
    expect(city.devotion).toBe(50);
    city.devotion = 96;
    expect(applyCommands(state, commands).state.cities[city.id].devotion).toBe(100);
  });

  it('宴请按每将次数扣费和增加属性，不占行动，金钱不足跳过', () => {
    const { state, city, people, commands } = setup('treat');
    city.money = 2500;
    people[0].thew = 0;
    people[0].devotion = 50;
    people[1].thew = 90;
    people[1].devotion = 99;
    const result = applyCommands(state, commands.map((c) => ({ ...c, amount: 10 })));
    expect(result.executed).toHaveLength(2);
    expect(result.skipped).toHaveLength(commands.length - 2);
    expect(result.state.cities[city.id].money).toBe(500);
    const first = result.state.officers.find((o) => o.id === people[0].id)!;
    const second = result.state.officers.find((o) => o.id === people[1].id)!;
    expect([first.thew, first.devotion, first.acted]).toEqual([100, 60, false]);
    expect([second.thew, second.devotion]).toEqual([100, 100]);
    expect(result.state.orders).toHaveLength(0);
    expect(city.money).toBe(2500);
  });
  it('宴请默认一次，拒绝越界或非整数次数且不扣费', () => {
    const { state, city, people, commands } = setup('treat');
    people[0].thew = 0;
    people[0].devotion = 50;
    const single = applyCommand(state, commands[0]);
    expect(single.error).toBeNull();
    expect(single.state.cities[city.id].money).toBe(35);
    expect(single.state.officers.find((o) => o.id === people[0].id)?.thew).toBe(50);
    for (const amount of [0, -1, 11, 1.5]) {
      const result = applyCommand(state, { ...commands[0], amount });
      expect(result.error).toBeTruthy();
      expect(result.state).toBe(state);
    }
  });
  it('逐将扣费，资源不足跳过后续人员，原状态不变', () => {
    const { state, city, commands } = setup();
    const result = applyCommands(state, commands);
    expect(result.executed).toHaveLength(2);
    expect(result.skipped).toHaveLength(commands.length - 2);
    expect(result.state.cities[city.id].money).toBe(35);
    expect(result.state.orders).toHaveLength(2);
    expect(city.money).toBe(135);
    expect(state.orders).toHaveLength(0);
    expect(result.state.officers.filter((o) => o.acted)).toHaveLength(2);
  });
  it('已下令与体力不足者不能混入批量执行，也不阻断其他人', () => {
    const { state, people, commands } = setup('search');
    people[0].acted = true;
    people[1].thew = 0;
    const result = applyCommands(state, commands);
    expect(result.executed).toHaveLength(commands.length - 2);
    expect(result.skipped).toHaveLength(2);
    expect(result.state.officers.find((o) => o.id === people[1].id)?.thew).toBe(
      0
    );
  });
  it('取消全选后不会下令、扣费或消耗随机数', () => {
    const { state } = setup();
    const result = applyCommands(state, []);
    expect(result.state).toBe(state);
    expect(result.executed).toHaveLength(0);
    expect(result.skipped).toHaveLength(0);
  });
  it('预览和提交使用同一顺序，随机结果一致', () => {
    const { state, commands } = setup();
    const preview = applyCommands(state, commands);
    const actual = applyCommands(state, commands);
    expect(actual).toEqual(preview);
  });
  it('达到治理上限后余下人员不占行动', () => {
    const { state, city, commands } = setup('govern');
    city.avoid = 99;
    city.state = 3;
    const result = applyCommands(state, commands);
    expect(result.executed).toHaveLength(1);
    expect(result.state.cities[city.id].avoid).toBe(100);
    expect(result.state.orders).toHaveLength(1);
    expect(result.state.cities[city.id].money).toBe(135);
  });
  it('征兵只允许单将入口，批量不能绕过限制', () => {
    const { state, city, commands } = setup('recruit');
    city.devotion = 100;
    city.population = 100000;
    city.populationLimit = 200000;
    city.populationMonth = { start: 100000, recruited: 0, inspectGains: 0, arrivals: 0 };
    const result = applyCommands(
      state,
      commands.map((c) => ({ ...c, amount: 500 }))
    );
    expect(result.executed).toHaveLength(0);
    expect(result.skipped).toHaveLength(commands.length);
    expect(result.state).toBe(state);
  });
  it('同一批中的重复武将去重，即时宴请也不重复扣费', () => {
    const { state, city, commands } = setup('treat');
    const result = applyCommands(state, [commands[0], commands[0]]);
    expect(result.executed).toHaveLength(1);
    expect(result.state.cities[city.id].money).toBe(35);
    expect(result.state.orders).toHaveLength(0);
  });
  it('招降多将对同一俘虏批量下令，下令阶段不结算忠诚', () => {
    const { state, city, commands } = setup('surrender');
    const captive = state.officers.find(
      (o) =>
        o.status === 'active' &&
        o.forceId !== null &&
        o.forceId !== state.playerForceId
    )!;
    captive.oldForceId = captive.forceId;
    captive.forceId = null;
    captive.status = 'captive';
    captive.cityId = city.id;
    const devotion = captive.devotion;
    const result = applyCommands(
      state,
      commands.map((c) => ({ ...c, targetId: captive.id }))
    );
    expect(result.executed).toHaveLength(commands.length);
    expect(result.skipped).toHaveLength(0);
    expect(result.state.orders).toHaveLength(commands.length);
    expect(
      result.state.orders.every(
        (o) => o.kind === 'surrender' && o.targetId === captive.id
      )
    ).toBe(true);
    expect(
      result.state.officers.find((o) => o.id === captive.id)!.devotion
    ).toBe(devotion);
    expect(result.state.cities[city.id].money).toBe(135);
    expect(
      result.state.officers.find((o) => o.id === commands[0].officerId)!.thew
    ).toBe(85);
  });
  it('本城无俘虏时招降指令逐条跳过', () => {
    const { state, commands } = setup('surrender');
    const result = applyCommands(state, commands);
    expect(result.executed).toHaveLength(0);
    expect(result.skipped).toHaveLength(commands.length);
    expect(result.skipped[0].error).toBe('请选择目标武将');
    expect(result.state).toBe(state);
  });
  it('出征和道具赏赐不能误用逐将批量通道', () => {
    const { state, commands } = setup();
    const result = applyCommands(state, [
      { ...commands[0], kind: 'battle' },
      { ...commands[1], kind: 'reward' },
    ]);
    expect(result.state).toBe(state);
    expect(result.skipped).toHaveLength(2);
  });
});
