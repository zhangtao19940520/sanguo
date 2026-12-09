import { describe, expect, it } from 'vitest';
import { layoutUnitLabels } from './battleUnitLabels';

describe('部队悬浮情报卡', () => {
  it('卡片以固定战场尺寸位于人物上方，随战场缩放', () => {
    const [card] = layoutUnitLabels([{ id: 1, x: 300, y: 300, priority: 1 }]);
    expect(card.width).toBe(20);
    expect(card.height).toBeLessThanOrEqual(10);
    expect(card.x + card.width / 2).toBe(300);
    expect(card.y).toBeGreaterThanOrEqual(288);
    expect(card.y + card.height).toBeLessThan(300 - 7.55);
  });
  it('相邻部队、城市和视野边缘不改变卡片相对部队的位置', () => {
    const anchors = [{ id: 1, x: 12, y: 12, priority: 1 }, { id: 2, x: 36, y: 12, priority: 3 }];
    const cards = layoutUnitLabels(anchors);
    expect(cards).toHaveLength(2);
    for (const anchor of anchors) {
      const card = cards.find(c => c.id === anchor.id)!;
      const [alone] = layoutUnitLabels([anchor]);
      expect(card).toEqual(alone);
      expect(card.x + card.width / 2).toBe(anchor.x);
    }
  });
  it('悬浮和选中部队后绘制，避免被普通卡片覆盖', () => {
    const cards = layoutUnitLabels([{ id: 1, x: 36, y: 36, priority: 3 }, { id: 2, x: 60, y: 36, priority: 1 }, { id: 3, x: 84, y: 36, priority: 2 }]);
    expect(cards.map(card => card.id)).toEqual([2, 3, 1]);
  });
});
