import { describe, expect, it } from 'vitest';
import { unitAtlasCell } from './battleArtwork';
import cells from './unitIconCells.json';

describe('写实单兵图标映射', () => {
  it('六种岸上兵种各有独立图标，水兵在岸上不显示船', () => {
    const land = Array.from({ length: 6 }, (_, type) => unitAtlasCell(type, false));
    expect(new Set(land.map(cell => `${cell.x}:${cell.y}`)).size).toBe(6);
    expect(unitAtlasCell(3, false)).not.toEqual(unitAtlasCell(3, false, true));
  });

  it('各兵种入水显示对应乘船图标，回到岸上恢复本兵种', () => {
    for (let type = 0; type < 6; type++) {
      expect(unitAtlasCell(type, false, true)).toEqual(cells.cells[type + 6]);
      expect(unitAtlasCell(type, true, true)).toEqual(cells.cells[type + 6]);
      expect(unitAtlasCell(type, false, false)).toEqual(cells.cells[type]);
    }
    expect(new Set(Array.from({ length: 6 }, (_, type) => unitAtlasCell(type, false, true)).map(cell => `${cell.x}:${cell.y}`)).size).toBe(6);
    expect(unitAtlasCell(-1, false, true)).toEqual(cells.cells[7]);
  });

  it('人物裁剪保持在各自图集格内，不带入相邻兵种或文字', () => {
    cells.cells.forEach((cell, index) => {
      expect(cell.width).toBeGreaterThan(0);
      expect(cell.height).toBeGreaterThan(0);
      const gridIndex = index < 6 ? index : index + 2;
      expect(cell.x).toBeGreaterThanOrEqual(Math.floor(gridIndex % 4 * cells.width / 4));
      expect(cell.y).toBeGreaterThanOrEqual(Math.floor(Math.floor(gridIndex / 4) * cells.height / 4));
      expect(cell.x + cell.width).toBeLessThanOrEqual(Math.floor((gridIndex % 4 + 1) * cells.width / 4));
      expect(cell.y + cell.height).toBeLessThanOrEqual(Math.ceil((Math.floor(gridIndex / 4) + 1) * cells.height / 4));
    });
  });
});
