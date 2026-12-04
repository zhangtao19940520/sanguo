import { describe, expect, it } from 'vitest';
import { layoutUnitLabels } from './battleUnitLabels';

describe('部队悬浮情报卡', () => {
  it.each([.3, .5, 1])('缩放比例 %s 下卡片位于居中人物上方且不越出本格', pixel => {
    const [card] = layoutUnitLabels([{ id: 1, x: 300, y: 300, priority: 1 }], pixel);
    expect(card.width).toBeLessThanOrEqual(20);
    expect(card.height).toBeLessThanOrEqual(10);
    expect(card.x + card.width / 2).toBe(300);
    expect(card.y).toBeGreaterThanOrEqual(288);
    expect(card.y + card.height).toBeLessThan(300 - 7.55);
  });
  it('相邻部队、城市和视野边缘不改变卡片相对部队的位置', () => {
    const anchors = [{ id: 1, x: 12, y: 12, priority: 1 }, { id: 2, x: 36, y: 12, priority: 3 }];
    const cards = layoutUnitLabels(anchors, .5);
    expect(cards).toHaveLength(2);
    for (const anchor of anchors) {
      const card = cards.find(c => c.id === anchor.id)!;
      const [alone] = layoutUnitLabels([anchor], .5);
      expect(card).toEqual(alone);
      expect(card.x + card.width / 2).toBe(anchor.x);
    }
  });
  it('悬浮和选中部队后绘制，避免被普通卡片覆盖', () => {
    const cards = layoutUnitLabels([{ id: 1, x: 36, y: 36, priority: 3 }, { id: 2, x: 60, y: 36, priority: 1 }, { id: 3, x: 84, y: 36, priority: 2 }], .5);
    expect(cards.map(card => card.id)).toEqual([2, 3, 1]);
  });
});
