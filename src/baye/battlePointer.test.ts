import { describe, expect, it } from 'vitest';
import { battlePointerCell, battlePointerMoved } from './battlePointer';

describe('战场点击和拖动', () => {
  it('点击时的轻微斜向抖动不触发平移，明确拖动才移动地图', () => {
    expect(battlePointerMoved({ x: 100, y: 100 }, { x: 103, y: 103 }, 'mouse')).toBe(false);
    expect(battlePointerMoved({ x: 100, y: 100 }, { x: 108, y: 100 }, 'mouse')).toBe(false);
    expect(battlePointerMoved({ x: 100, y: 100 }, { x: 109, y: 100 }, 'mouse')).toBe(true);
    expect(battlePointerMoved({ x: 100, y: 100 }, { x: 108, y: 108 }, 'touch')).toBe(false);
    expect(battlePointerMoved({ x: 100, y: 100 }, { x: 113, y: 100 }, 'touch')).toBe(true);
  });

  it('缩放和平移后仍按画面上的格子命中，边界轻微抖动属于点击', () => {
    const rect = { left: -320, top: -420, width: 1440, height: 1440 };
    const down = { x: 129, y: 98 };
    const up = { x: 132, y: 98 };
    expect(battlePointerCell(down, rect)).toEqual({ x: 9, y: 11 });
    expect(battlePointerCell(up, rect)).toEqual({ x: 10, y: 11 });
    expect(battlePointerMoved(down, up, 'mouse')).toBe(false);
  });
});
