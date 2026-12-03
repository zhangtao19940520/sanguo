import { useLayoutEffect, useRef } from 'react';
import { drawAtlasUnit } from './battleArtwork';

// Use the battlefield renderer for legends and unit details as well, including
// the distinctive mark on 玄兵. No separate set of troop silhouettes to drift.
export function BattleTroopIcon({ type, image, size = 24 }: {
  type: number; image?: HTMLImageElement; size?: number;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useLayoutEffect(() => {
    const context = canvas.current?.getContext('2d');
    if (!context) return;
    context.clearRect(0, 0, 96, 96);
    if (!image) return;
    context.save();
    context.scale(4, 4);
    drawAtlasUnit(context, image, 12, 11, type, {});
    context.restore();
  }, [image, type]);
  return <canvas ref={canvas} className="baye-battle-troop-icon" width={96} height={96}
    style={{ width: size, height: size }} aria-hidden="true" />;
}
