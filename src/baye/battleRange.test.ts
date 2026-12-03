import { describe, expect, it } from 'vitest';
import { attackRangeCells, canAttack } from './battle';
import type { Unit } from './types';

describe('普攻范围预览', () => {
  it('六个兵种的范围与所有格子的实际可攻击判定一致', () => {
    for (let type = 0; type < 6; type++) {
      const attacker = { x: 15, y: 15, type, side: 0 } as Unit;
      const cells = new Set(attackRangeCells(attacker).map(c => `${c.x},${c.y}`));
      for (let y = 0; y < 32; y++) for (let x = 0; x < 32; x++) {
        const target = { x, y, side: 1, state: 0 } as Unit;
        expect(cells.has(`${x},${y}`)).toBe(canAttack(attacker, target));
      }
    }
  });
  it('弓兵显示两格射程并保留相邻格盲区', () => {
    const cells = attackRangeCells({ x: 10, y: 10, type: 2 });
    expect(cells).toContainEqual({ x: 12, y: 10 });
    expect(cells).not.toContainEqual({ x: 11, y: 10 });
    expect(cells).not.toContainEqual({ x: 10, y: 10 });
  });
  it('地图角落的射程不越界、不重复', () => {
    for (const x of [0, 31]) for (const y of [0, 31]) {
      const cells = attackRangeCells({ x, y, type: 2 });
      expect(cells.every(c => c.x >= 0 && c.x < 32 && c.y >= 0 && c.y < 32)).toBe(true);
      expect(new Set(cells.map(c => `${c.x},${c.y}`)).size).toBe(cells.length);
    }
  });
});
