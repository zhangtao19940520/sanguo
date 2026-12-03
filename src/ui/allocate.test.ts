import { describe, expect, it } from 'vitest';
import { autoAllocate, allocationCommands, officerCap, rowMax } from './allocate';

const o = (id: number, leadership: number, troops = 0) => ({ id, leadership, troops });

describe('兵力分配纯逻辑', () => {
  it('最大兵力 = 统率×150', () => {
    expect(officerCap(o(1, 96))).toBe(14400);
    expect(officerCap(o(2, 70))).toBe(10500);
  });

  it('自动分配：按顺序填满上限，受总兵力约束', () => {
    const r = autoAllocate([o(1, 96), o(2, 70)], 20000);
    expect(r[1]).toBe(14400);
    expect(r[2]).toBe(5600); // 20000 - 14400
  });

  it('自动分配：总兵力不足首将上限时全给首将', () => {
    const r = autoAllocate([o(1, 96), o(2, 70)], 14000);
    expect(r[1]).toBe(14000);
    expect(r[2]).toBe(0);
  });

  it('自动分配：总兵力充裕时全员满额', () => {
    const r = autoAllocate([o(1, 96), o(2, 70)], 99999);
    expect(r[1]).toBe(14400);
    expect(r[2]).toBe(10500);
  });

  it('提交差异：先减后增，跳过无变化', () => {
    const officers = [o(1, 96, 10000), o(2, 70, 4000), o(3, 80, 0)];
    const cmds = allocationCommands(officers, { 1: 6000, 2: 8000, 3: 0 });
    expect(cmds).toEqual([
      { type: 'allocate', officerId: 1, troops: 6000 }, // 减在前
      { type: 'allocate', officerId: 2, troops: 8000 }, // 增在后
    ]);
  });

  it('提交差异：无草稿变化 → 空指令', () => {
    const officers = [o(1, 96, 10000)];
    expect(allocationCommands(officers, { 1: 10000 })).toEqual([]);
    expect(allocationCommands(officers, {})).toEqual([]);
  });

  it('行上限：排除本行草稿，可用池随其他行变化', () => {
    // 总 20000，其他行已占 12000，本行草稿 3000 → 池 = 20000-12000 = 8000
    expect(rowMax(o(1, 96), 20000, 15000, 3000)).toBe(8000);
    // 统御上限更小时取上限
    expect(rowMax(o(2, 70), 20000, 3000, 3000)).toBe(10500);
    // 池为负（非法草稿）时钳制为 0
    expect(rowMax(o(1, 96), 10000, 12000, 0)).toBe(0);
  });
});
