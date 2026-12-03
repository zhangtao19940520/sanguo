export interface BattleCamera { zoom: number; x: number; y: number }
export interface BoardSize { width: number; height: number }
export const BATTLE_DEFAULT_ZOOM = 2.4;
// WheelEvent deltaMode: pixels, lines, pages. Equal travel should yield equal zoom.
export function battleWheelZoom(zoom: number, delta: number, mode: number, pageHeight: number) {
  const pixels = delta * (mode === 1 ? 16 : mode === 2 ? pageHeight : 1);
  return Math.max(1, Math.min(3, zoom * Math.exp(-Math.max(-240, Math.min(240, pixels)) * .0015)));
}
export function battleCamera(camera: BattleCamera, size: BoardSize): BattleCamera {
  const zoom = Math.max(1, Math.min(3, camera.zoom));
  const side = Math.max(1, Math.min(size.width, size.height)) * zoom;
  const clamp = (value: number, viewport: number) => viewport >= 1 ? 0.5 : Math.max(viewport / 2, Math.min(1 - viewport / 2, value));
  return { zoom, x: clamp(camera.x, size.width / side), y: clamp(camera.y, size.height / side) };
}
export function battleFrame(camera: BattleCamera, size: BoardSize) {
  const bounded = battleCamera(camera, size);
  const side = Math.max(1, Math.min(size.width, size.height)) * bounded.zoom;
  const left = size.width / 2 - bounded.x * side;
  const top = size.height / 2 - bounded.y * side;
  return {
    side, left, top,
    x: Math.max(0, -left / side), y: Math.max(0, -top / side),
    width: Math.min(1, size.width / side), height: Math.min(1, size.height / side),
  };
}
export function zoomBattleCamera(camera: BattleCamera, zoom: number, size: BoardSize, anchor = { x: size.width / 2, y: size.height / 2 }): BattleCamera {
  const before = battleFrame(camera, size);
  const nextZoom = Math.max(1, Math.min(3, zoom));
  const nextSide = Math.max(1, Math.min(size.width, size.height)) * nextZoom;
  return battleCamera({
    zoom: nextZoom,
    x: (anchor.x - before.left) / before.side + (size.width / 2 - anchor.x) / nextSide,
    y: (anchor.y - before.top) / before.side + (size.height / 2 - anchor.y) / nextSide,
  }, size);
}

// Screen-space messages live in the visible viewport, independently of map pan/zoom.
export function battleOverlayTransform(frame: ReturnType<typeof battleFrame>, size: BoardSize) {
  const fit = Math.max(.1, Math.min(1, (size.width - 32) / 430, (size.height - 32) / 240));
  return {
    x: (size.width / 2 - frame.left) * 768 / frame.side,
    y: (size.height / 2 - frame.top) * 768 / frame.side,
    scale: fit * 768 / frame.side,
  };
}
