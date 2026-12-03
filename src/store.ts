import { create } from 'zustand';
import {
  newGame,
  advanceInteractiveTurn,
  createBattle,
  applyBattleAction,
  settleEncounter,
  checkEnd,
  type TurnProgress,
  type Encounter,
  type BattleState,
  type BattleAction,
  applyCommand,
  saveGame,
  loadGame,
  saveToSlot,
  loadSlot,
  clearSlotSave,
  type GameState,
  type Command,
  type IncomeReport,
} from './engine';
import { scenario194 } from './data/scenario194';
import { scenarioData } from './data/scenarios';

export type Screen = 'menu' | 'scenario' | 'select' | 'game';

export interface WarSession {
  encounter: Encounter;
  battle: BattleState | null;
  backup: GameState | null;
  logStart: number;
}

interface Store {
  war: WarSession | null;
  turnProgress: TurnProgress | null;
  chooseBattle: (manual: boolean) => void;
  cancelBattle: () => void;
  battleAction: (action: BattleAction) => void;
  finishBattle: () => void;
  screen: Screen;
  scenarioId: string;
  state: GameState | null;
  report: string[] | null;
  incomeReport: IncomeReport | null;
  toast: string | null;
  hasSave: boolean;
  toScenario: () => void;
  pickScenario: (id: string) => void;
  toMenu: () => void;
  startGame: (forceName: string) => void;
  continueGame: () => void;
  cmd: (c: Command) => void;
  cmdMany: (cmds: Command[]) => void;
  nextTurn: () => void;
  dismissReport: () => void;
  dismissIncomeReport: () => void;
  dismissToast: () => void;
  /* 多档位存档 */
  saveSlot: (slot: number) => void;
  loadSlot: (slot: number) => void;
  clearSlot: (slot: number) => void;
}

const format = (s: GameState, from: number): string[] =>
  s.logs.slice(from).map((l) => `${l.year}年${l.month}月 ${l.text}`);

export const useStore = create<Store>((set, get) => ({
  war: null,
  turnProgress: null,
  screen: 'menu',
  scenarioId: '194',
  state: null,
  report: null,
  incomeReport: null,
  toast: null,
  hasSave: loadGame() !== null,

  toScenario: () => { if (!get().war) set({ screen: 'scenario' }); },
  pickScenario: (id) => {
    if (!get().war && scenarioData(id)) set({ scenarioId: id, screen: 'select' });
  },
  toMenu: () => { if (!get().war) set({ screen: 'menu', incomeReport: null, hasSave: loadGame() !== null }); },

  startGame: (forceName) => {
    if (get().war) return;
    const seed = Math.floor(Math.random() * 1_000_000_000);
    const sc = scenarioData(get().scenarioId) ?? scenario194;
    const state = newGame(sc, forceName, seed);
    saveGame(state);
    set({ state, screen: 'game', report: null, incomeReport: null, hasSave: true, war: null, turnProgress: null });
  },

  continueGame: () => {
    if (get().war) return;
    const state = loadGame();
    if (state) set({ state, screen: 'game', report: null, incomeReport: null });
  },

  cmd: (c) => {
    const { state } = get();
    if (!state || get().war || state.over !== 'playing') return;
    const from = state.logs.length;
    let encounter: Encounter | null = null;
    const { state: next, error } = applyCommand(state, c, (request) => { encounter = request; });
    if (error) {
      set({ toast: error });
      return;
    }
    if (encounter) {
      set({ state: next, war: { encounter, battle: null, backup: state, logStart: from }, report: null });
      return;
    }
    checkEnd(next);
    const report = format(next, from);
    set({ state: next, report: report.length > 0 ? report : null });
  },

  /* 批量指令：单事务顺序执行，累计全部结果到一次战报；部分失败不中断，最终统一 toast */
  cmdMany: (cmds) => {
    const { state } = get();
    if (!state || get().war || state.over !== 'playing') return;
    if (cmds.some((c) => c.type === 'march')) { set({ toast: '出征请单独下达指令' }); return; }
    let current = state;
    const from = current.logs.length;
    const errors: string[] = [];
    for (const c of cmds) {
      const { state: next, error } = applyCommand(current, c);
      if (error) {
        errors.push(error);
        continue;
      }
      current = next;
    }
    const report = format(current, from);
    set({
      state: current,
      report: report.length > 0 ? report : null,
      toast:
        errors.length === 0
          ? get().toast
          : errors.length === 1
            ? errors[0]
            : `${errors.length} 条指令未执行（${errors[errors.length - 1]}）`,
    });
  },

  nextTurn: () => {
    const { state, war } = get();
    if (!state || war || get().incomeReport || state.over !== 'playing') return;
    const result = advanceInteractiveTurn(state);
    if (result.encounter) {
      set({ state: result.state, turnProgress: result.progress, report: null,
        war: { encounter: result.encounter, battle: null, backup: null, logStart: result.progress!.logStart } });
      return;
    }
    saveGame(result.state);
    const report = result.events.map((l) => `${l.year}年${l.month}月 ${l.text}`);
    set({ state: result.state, incomeReport: result.income, turnProgress: null, report: report.length ? report : ['本回合没有新的战报或事件。'] });
  },

  chooseBattle: (manual) => {
    const { state, war } = get();
    if (!state || !war || war.battle) return;
    if (manual) set({ war: { ...war, battle: createBattle(state, war.encounter) }, toast: null });
    else get().finishBattle();
  },

  cancelBattle: () => {
    const { war } = get();
    if (!war?.backup || war.battle) return;
    set({ state: war.backup, war: null, turnProgress: null, report: null });
  },

  battleAction: (action) => {
    const { war } = get();
    if (!war?.battle) return;
    const { battle, error } = applyBattleAction(war.battle, action);
    if (error) set({ toast: error });
    else set({ war: { ...war, battle }, toast: null });
  },

  finishBattle: () => {
    const { state, war, turnProgress } = get();
    if (!state || !war || (war.battle && !war.battle.result)) return;
    const next = structuredClone(state);
    settleEncounter(next, war.encounter, war.battle ?? undefined);
    if (turnProgress && next.over === 'playing') {
      const result = advanceInteractiveTurn(next, turnProgress);
      if (result.encounter) {
        set({ state: result.state, turnProgress: result.progress, toast: null,
          war: { encounter: result.encounter, battle: null, backup: null, logStart: turnProgress.logStart } });
        return;
      }
      saveGame(result.state);
      set({ state: result.state, incomeReport: result.income, war: null, turnProgress: null, toast: null,
        report: result.events.map((l) => `${l.year}年${l.month}月 ${l.text}`) });
      return;
    }
    if (turnProgress) saveGame(next);
    set({ state: next, war: null, turnProgress: null, report: format(next, war.logStart), toast: null });
  },

  dismissReport: () => set({ report: null }),
  dismissIncomeReport: () => set({ incomeReport: null }),
  dismissToast: () => set({ toast: null }),

  saveSlot: (slot) => {
    const { state } = get();
    if (!state || get().war) return;
    saveToSlot(slot, state);
    set({ toast: slot === 0 ? '已保存' : `已保存到档位 ${slot}` });
  },
  loadSlot: (slot) => {
    if (get().war) return;
    const s = loadSlot(slot);
    if (!s) {
      set({ toast: '该档位没有存档' });
      return;
    }
    set({ state: s, screen: 'game', report: null, incomeReport: null, toast: null, war: null, turnProgress: null });
  },
  clearSlot: (slot) => {
    if (get().war) return;
    clearSlotSave(slot);
  },
}));
