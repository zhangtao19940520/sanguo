export const MAP_WIDTH = 1000;
export const MAP_HEIGHT = 670;
export const DEFAULT_MAP_ZOOM = 1.6;
export interface MapCamera { scale: number; x: number; y: number }
export const cityPoint = (x: number, y: number) => ({ x: 55 + x * 80, y: 65 + y * 74 });
export function boundCamera(camera: MapCamera): MapCamera {
  const scale = Math.max(1, Math.min(3, camera.scale));
  return {
    scale,
    x: Math.max(MAP_WIDTH * (1 - scale), Math.min(0, camera.x)),
    y: Math.max(MAP_HEIGHT * (1 - scale), Math.min(0, camera.y)),
  };
}
export function focusCamera(point: { x: number; y: number }, scale: number): MapCamera {
  return boundCamera({ scale, x: MAP_WIDTH / 2 - point.x * scale, y: MAP_HEIGHT / 2 - point.y * scale });
}
export function zoomCamera(camera: MapCamera, scale: number, anchor = { x: MAP_WIDTH / 2, y: MAP_HEIGHT / 2 }): MapCamera {
  const nextScale = Math.max(1, Math.min(3, scale));
  const ratio = nextScale / camera.scale;
  return boundCamera({ scale: nextScale, x: anchor.x - (anchor.x - camera.x) * ratio, y: anchor.y - (anchor.y - camera.y) * ratio });
}
export const cameraViewport = (camera: MapCamera) => ({
  x: -camera.x / camera.scale, y: -camera.y / camera.scale,
  width: MAP_WIDTH / camera.scale, height: MAP_HEIGHT / camera.scale,
});
