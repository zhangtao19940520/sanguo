import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useStore } from './store';
import { loadGame, loadSlot, saveGame } from './engine/save';
import { warFixture } from '../tests/war-fixture';

const march = { type: 'march' as const, fromCityId: 0, toCityId: 1, officerIds: [0] };
let storage: Map<string, string>;
beforeEach(() => {
  storage = new Map();
  vi.stubGlobal('localStorage', { getItem: (k: string) => storage.get(k) ?? null, setItem: (k: string, v: string) => storage.set(k, v), removeItem: (k: string) => storage.delete(k) });
  useStore.setState({ state: warFixture(), screen: 'game', war: null, turnProgress: null, report: null, incomeReport: null, toast: null });
});
afterEach(() => vi.unstubAllGlobals());

describe('战争会话与存档原子性', () => {
  it('七月多场守城结束后才发放征税报告', () => {
    const initial = warFixture(1); initial.rngState = 1; initial.month = 7;
    initial.cities[1].troops = initial.cities[3].troops = 7000;
    useStore.setState({ state: initial });
    useStore.getState().nextTurn();
    expect(useStore.getState().incomeReport).toBeNull();
    useStore.getState().chooseBattle(false);
    expect(useStore.getState().incomeReport).toBeNull();
    useStore.getState().chooseBattle(false);
    expect(useStore.getState().incomeReport?.kind).toBe('tax');
    expect(useStore.getState().incomeReport?.month).toBe(7);
    expect(useStore.getState().state?.month).toBe(8);
  });
  it('取消出征恢复兵粮、行动标记与 RNG', () => {
    const initial = useStore.getState().state!;
    useStore.getState().cmd(march);
    expect(useStore.getState().war).not.toBeNull();
    expect(useStore.getState().state?.cities[0].food).toBe(initial.cities[0].food - 1800);
    useStore.getState().cancelBattle();
    expect(useStore.getState().state).toEqual(initial);
    expect(useStore.getState().war).toBeNull();
  });
  it('战斗中不能战略操作、存档、读档、返回菜单或取消，刷新仍为完整存档', () => {
    const initial = useStore.getState().state!;
    saveGame(initial);
    useStore.getState().saveSlot(1);
    useStore.getState().cmd(march);
    useStore.getState().chooseBattle(true);
    const prepared = useStore.getState().state;
    useStore.getState().cmd({ type: 'allocateAll', cityId: 0 });
    useStore.getState().cmdMany([{ type: 'allocateAll', cityId: 0 }]);
    useStore.getState().nextTurn();
    useStore.getState().saveSlot(0);
    useStore.getState().saveSlot(1);
    useStore.getState().loadSlot(1);
    useStore.getState().toMenu();
    useStore.getState().startGame('曹操');
    useStore.getState().continueGame();
    useStore.getState().cancelBattle();
    expect(useStore.getState().state).toEqual(prepared);
    expect(useStore.getState().screen).toBe('game');
    expect(useStore.getState().war?.battle).not.toBeNull();
    expect(loadGame()).toEqual(initial);
    expect(loadSlot(1)).toEqual(initial);
  });
  it('手操撤退后确认只返还一次，不写入月内自动存档', () => {
    const initial = useStore.getState().state!;
    saveGame(initial);
    useStore.getState().cmd(march);
    useStore.getState().chooseBattle(true);
    useStore.getState().battleAction({ type: 'start' });
    useStore.getState().battleAction({ type: 'retreat' });
    expect(useStore.getState().war?.battle?.result?.reason).toBe('retreat');
    useStore.getState().finishBattle();
    const settled = structuredClone(useStore.getState().state!);
    expect(settled.cities[0].troops).toBe(10200);
    expect(settled.cities[0].food).toBe(98200);
    useStore.getState().finishBattle();
    expect(useStore.getState().state).toEqual(settled);
    expect(useStore.getState().war).toBeNull();
    expect(loadGame()).toEqual(initial);
    expect(useStore.getState().report?.some((s) => s.includes('撤退'))).toBe(true);
  });
  it('空城直接占领，无模式弹窗', () => {
    const initial = warFixture(); initial.cities[1].forceId = null; initial.cities[1].troops = 0;
    initial.officers[1].status = 'free'; initial.officers[1].forceId = null;
    useStore.setState({ state: initial });
    useStore.getState().cmd(march);
    expect(useStore.getState().war).toBeNull();
    expect(useStore.getState().state?.cities[1].forceId).toBe(0);
  });
  it('自动选项正常结束战斗并生成战报', () => {
    useStore.getState().cmd(march);
    useStore.getState().chooseBattle(false);
    expect(useStore.getState().war).toBeNull();
    expect(useStore.getState().report?.some((s) => s.includes('攻打'))).toBe(true);
  });
  it('两次守城中断按顺序完成，直到下月才更新自动存档', () => {
    const initial = warFixture(1); initial.rngState = 1;
    initial.cities[1].troops = initial.cities[3].troops = 7000;
    useStore.setState({ state: initial }); saveGame(initial);
    useStore.getState().nextTurn();
    expect(useStore.getState().war?.encounter.targetCityId).toBe(1);
    expect(useStore.getState().state?.month).toBe(1);
    expect(loadGame()).toEqual(initial);
    useStore.getState().cancelBattle();
    expect(useStore.getState().war).not.toBeNull();
    useStore.getState().chooseBattle(false);
    expect(useStore.getState().war?.encounter.targetCityId).toBe(3);
    expect(loadGame()).toEqual(initial);
    useStore.getState().chooseBattle(false);
    expect(useStore.getState().war).toBeNull();
    expect(useStore.getState().turnProgress).toBeNull();
    expect(useStore.getState().state?.month).toBe(2);
    expect(loadGame()).toEqual(useStore.getState().state);
    expect(useStore.getState().report?.some((s) => s.includes('守城前线'))).toBe(true);
    expect(useStore.getState().report?.some((s) => s.includes('守城后方'))).toBe(true);
  });
  it('玩家最后一城失守即失败，不继续月度或允许战略命令', () => {
    const state = warFixture(1); state.cities[3].forceId = 2; state.officers[3].forceId = 2;
    state.cities[1].troops = 500; state.officers[1].troops = 500;
    useStore.setState({ state });
    useStore.getState().nextTurn();
    useStore.getState().chooseBattle(true);
    useStore.getState().battleAction({ type: 'start' });
    // Deliberate passive defense exercises the public stage loop to completion.
    for (let i = 0; i < 15 && !useStore.getState().war?.battle?.result; i++) useStore.getState().battleAction({ type: 'endPhase' });
    expect(useStore.getState().war?.battle?.result?.winner).toBe('attacker');
    useStore.getState().finishBattle();
    expect(useStore.getState().state?.over).toBe('lose');
    const over = useStore.getState().state;
    useStore.getState().nextTurn();
    useStore.getState().cmd({ type: 'allocateAll', cityId: 1 });
    expect(useStore.getState().state).toEqual(over);
  });
});
