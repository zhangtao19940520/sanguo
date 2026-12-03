import { describe, expect, it } from 'vitest';
import { newGame } from './engine';
import { scenario194 } from './data/scenario194';
import { useStore } from './store';

describe('回合战报', () => {
  it('历史日志达到上限时仍显示本回合事件', () => {
    const state = newGame(scenario194, '曹操', 42);
    state.month = 7;
    state.logs = Array.from({ length: 300 }, (_, i) => ({
      year: 193, month: 1, kind: 'system' as const, text: `旧事件 ${i}`,
    }));
    useStore.setState({ state, report: null });

    useStore.getState().nextTurn();

    const result = useStore.getState();
    expect(result.state?.logs).toHaveLength(300);
    expect(result.report?.some((line) => line.includes('七月征税'))).toBe(true);
    expect(result.report?.some((line) => line.includes('旧事件'))).toBe(false);
  });
});
