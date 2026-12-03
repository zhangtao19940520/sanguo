import { describe, expect, it } from 'vitest';
import { boundCamera, focusCamera, zoomCamera, cameraViewport, DEFAULT_MAP_ZOOM } from './mapCamera';

describe('天下舆图视角', () => {
  it('默认放大视角以指定城市为中心，小地图显示对应世界范围', () => {
    const view = focusCamera({ x: 500, y: 335 }, DEFAULT_MAP_ZOOM);
    const frame = cameraViewport(view);
    expect(frame.x + frame.width / 2).toBeCloseTo(500);
    expect(frame.y + frame.height / 2).toBeCloseTo(335);
    expect(frame.width).toBeCloseTo(625);
    expect(frame.height).toBeCloseTo(418.75);
  });
  it.each([{ x: -200, y: -200 }, { x: 1200, y: 900 }])('小地图边缘定位不露出地图外部：%j', (point) => {
    const frame = cameraViewport(focusCamera(point, 2));
    expect(frame.x).toBeGreaterThanOrEqual(0);
    expect(frame.y).toBeGreaterThanOrEqual(0);
    expect(frame.x + frame.width).toBeLessThanOrEqual(1000);
    expect(frame.y + frame.height).toBeLessThanOrEqual(670);
  });
  it('鼠标锚点缩放后仍指向相同世界位置', () => {
    const before = focusCamera({ x: 500, y: 335 }, 1.6);
    const anchor = { x: 450, y: 300 };
    const after = zoomCamera(before, 2, anchor);
    expect((anchor.x - after.x) / after.scale).toBeCloseTo((anchor.x - before.x) / before.scale);
    expect((anchor.y - after.y) / after.scale).toBeCloseTo((anchor.y - before.y) / before.scale);
  });
  it('全图恢复完整范围，缩放和平移均受边界约束', () => {
    expect(zoomCamera({ scale: 2, x: -500, y: -300 }, 0.5)).toEqual({ scale: 1, x: 0, y: 0 });
    expect(boundCamera({ scale: 9, x: -9999, y: 20 })).toEqual({ scale: 3, x: -2000, y: 0 });
  });
});
