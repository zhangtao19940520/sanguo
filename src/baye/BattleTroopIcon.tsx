import { useLayoutEffect, useRef } from 'react';
import { unitAtlasCell } from './battleArtwork';

// Use the same approved single-unit asset as the battlefield, fitted tightly
// to the small icon instead of retaining the map label margins.
export function BattleTroopIcon({ type, image, size = 24, embarked = false }: {
  type: number; image?: HTMLImageElement; size?: number; embarked?: boolean;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useLayoutEffect(() => {
    const context = canvas.current?.getContext('2d');
    if (!context) return;
    context.clearRect(0, 0, 96, 96);
    if (!image) return;
    const cell = unitAtlasCell(type, false, embarked);
    const scale = Math.min(90 / cell.width, 90 / cell.height);
    const width = cell.width * scale, height = cell.height * scale;
    context.imageSmoothingEnabled = true;
    context.imageSmoothingQuality = 'high';
    context.drawImage(image, cell.x, cell.y, cell.width, cell.height, (96 - width) / 2, (96 - height) / 2, width, height);
  }, [image, type, embarked]);
  return <canvas ref={canvas} className="baye-battle-troop-icon" width={96} height={96}
    style={{ width: size, height: size }} aria-hidden="true" />;
}
