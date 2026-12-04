interface Point { x: number; y: number }

// Measure in screen pixels, independently of map zoom. Small click jitter must
// neither pan the battlefield nor change the cell picked on pointer-down.
export function battlePointerMoved(start: Point, current: Point, pointerType: string) {
  const threshold = pointerType === 'touch' ? 12 : 8;
  return Math.hypot(current.x - start.x, current.y - start.y) > threshold;
}

export function battlePointerCell(point: Point, rect: { left: number; top: number; width: number; height: number }) {
  const axis = (offset: number, size: number) => Math.max(0, Math.min(31, Math.floor(offset / size * 32)));
  return { x: axis(point.x - rect.left, rect.width), y: axis(point.y - rect.top, rect.height) };
}
