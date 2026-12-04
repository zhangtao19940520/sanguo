import { describe, expect, it } from 'vitest';
import { BATTLE_DEFAULT_ZOOM, battleCamera, battleFrame, battleOverlayTransform, battleWheelZoom, zoomBattleCamera } from './battleCamera';

describe('战场视角', () => {
  it('滚轮按实际位移缩放，兼容行和页单位，小幅触控板输入不跳变', () => {
    expect(battleWheelZoom(2, 1, 0, 600)).toBeGreaterThan(1.99);
    expect(battleWheelZoom(2, 3, 1, 600)).toBeCloseTo(battleWheelZoom(2, 48, 0, 600));
    expect(battleWheelZoom(2, .1, 2, 600)).toBeCloseTo(battleWheelZoom(2, 60, 0, 600));
    expect(battleWheelZoom(battleWheelZoom(2, 60, 0, 600), -60, 0, 600)).toBeCloseTo(2);
    expect(battleWheelZoom(1, 120, 0, 600)).toBe(1);
    expect(battleWheelZoom(5, -120, 0, 600)).toBe(5);
  });
  it('攻击演出随可见区域居中，缩放和平移不改变屏幕上的演出尺寸', () => {
    const size = { width: 1100, height: 700 };
    for (const zoom of [1, 3.6, 5]) for (const x of [0, .5, 1]) {
      const frame = battleFrame({ zoom, x, y: 1 - x }, size);
      const overlay = battleOverlayTransform(frame, size);
      expect(frame.left + overlay.x * frame.side / 768).toBeCloseTo(size.width / 2);
      expect(frame.top + overlay.y * frame.side / 768).toBeCloseTo(size.height / 2);
      expect(390 * overlay.scale * frame.side / 768).toBeCloseTo(390);
    }
  });
  it('默认放大以武将为中心，生成小地图可见范围', () => {
    const frame = battleFrame({ zoom: BATTLE_DEFAULT_ZOOM, x: 0.5, y: 0.5 }, { width: 800, height: 600 });
    expect(frame.side).toBe(1200);
    expect(frame.side / 32).toBe(37.5);
    expect(frame.left).toBe(-200);
    expect(frame.top).toBe(-300);
    expect(frame.x + frame.width / 2).toBeCloseTo(0.5);
    expect(frame.y + frame.height / 2).toBeCloseTo(0.5);
  });
  it.each([{ width: 1000, height: 600 }, { width: 400, height: 700 }])('边缘定位和拖动保持在地图内：%j', (size) => {
    for (const zoom of [1, 1.6, 5]) {
      for (const x of [-2, 0.5, 4]) {
        const frame = battleFrame({ zoom, x, y: x }, size);
        expect(frame.x).toBeGreaterThanOrEqual(0);
        expect(frame.y).toBeGreaterThanOrEqual(0);
        expect(frame.x + frame.width).toBeLessThanOrEqual(1.0000001);
        expect(frame.y + frame.height).toBeLessThanOrEqual(1.0000001);
      }
    }
  });
  it('滚轮围绕鼠标所在的格子缩放，命中坐标不漂移', () => {
    const size = { width: 800, height: 600 };
    const camera = { zoom: 1.6, x: 0.5, y: 0.5 };
    const anchor = { x: 440, y: 330 };
    const before = battleFrame(camera, size);
    const after = battleFrame(zoomBattleCamera(camera, 2, size, anchor), size);
    expect((anchor.x - before.left) / before.side).toBeCloseTo((anchor.x - after.left) / after.side);
    expect((anchor.y - before.top) / before.side).toBeCloseTo((anchor.y - after.top) / after.side);
  });
  it('全图保持正方形，缩放上下限为100%到500%', () => {
    const size = { width: 800, height: 600 };
    const frame = battleFrame({ zoom: 1, x: 0.1, y: 0.9 }, size);
    expect(frame).toMatchObject({ side: 600, left: 100, top: 0, x: 0, y: 0, width: 1, height: 1 });
    expect(battleCamera({ zoom: 10, x: 0.5, y: 0.5 }, size).zoom).toBe(5);
    expect(battleCamera({ zoom: 0.1, x: 0.5, y: 0.5 }, size).zoom).toBe(1);
  });
});
