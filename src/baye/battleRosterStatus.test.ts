import { describe, expect, it } from 'vitest';
import { battleRosterStatus } from './battleRosterStatus';
import type { Unit } from './types';

const unit = (state: number, acted = false, origin: Unit['origin'] = null) =>
  ({ state, acted, origin } as Unit);

describe('我军列表行动状态', () => {
  it('战败优先于已行动，避免击溃武将误标为已行动', () => {
    expect(battleRosterStatus(unit(8, true))).toBe('defeated');
    expect(battleRosterStatus(unit(8))).toBe('defeated');
  });

  it('仅移动未提交仍属待行动，提交后显示已行动', () => {
    expect(battleRosterStatus(unit(0, false, { x: 1, y: 2 }))).toBe('ready');
    expect(battleRosterStatus(unit(0, true))).toBe('acted');
    expect(battleRosterStatus(unit(0))).toBe('ready');
  });

  it('混乱和石阵不能计入可行动，其他状态仍可下令', () => {
    for (const state of [1, 6]) expect(battleRosterStatus(unit(state))).toBe('blocked');
    for (const state of [2, 3, 4, 5, 7]) expect(battleRosterStatus(unit(state))).toBe('ready');
  });
});
