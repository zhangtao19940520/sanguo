import groundUrl from './assets/battle-ink-ground-v1.png';
import forestUrl from './assets/battle-ink-forest-v1.png';
import sceneryUrl from './assets/battle-ink-scenery-v1.png';
// Purpose-made ink textures and transparent scenery. The engine owns every terrain cell.
export interface BattleArtwork {
  grass: HTMLCanvasElement;
  earth: HTMLCanvasElement;
  water: HTMLCanvasElement;
  forest: HTMLCanvasElement;
  scenery: Record<number, HTMLCanvasElement>;
  units: HTMLImageElement;
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = reject;
    image.src = src;
  });
}

function crop(image: HTMLImageElement, rect: readonly number[]) {
  const [x, y, width, height] = rect;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const c = canvas.getContext('2d')!;
  c.drawImage(image, x, y, width, height, 0, 0, width, height);
  return canvas;
}

function texture(image: HTMLImageElement, rect: readonly number[]) {
  const patch = crop(image, rect);
  const canvas = document.createElement('canvas');
  // Keep source detail for high-DPI displays and 300% zoom. The pattern's
  // logical footprint remains 96px, so terrain density does not change.
  canvas.width = canvas.height = 384;
  const c = canvas.getContext('2d')!;
  // Mirrored edges remove hard seams when this texture repeats across the map.
  for (let y = 0; y < 2; y++) for (let x = 0; x < 2; x++) {
    c.save();
    c.translate(x ? 384 : 0, y ? 384 : 0);
    c.scale(x ? -1 : 1, y ? -1 : 1);
    c.imageSmoothingQuality = 'high';
    c.drawImage(patch, 0, 0, 192, 192);
    c.restore();
  }
  return canvas;
}

export function battleTexturePattern(c: CanvasRenderingContext2D, texture: HTMLCanvasElement, footprint = 96) {
  const pattern = c.createPattern(texture, 'repeat')!;
  pattern.setTransform(new DOMMatrix().scale(footprint / texture.width));
  return pattern;
}

let artwork: Promise<BattleArtwork> | undefined;
export function loadBattleArtwork() {
  return artwork ??= Promise.all([
    loadImage(groundUrl), loadImage(sceneryUrl), loadImage(forestUrl),
    loadImage(`${import.meta.env.BASE_URL}battle/unit-atlas.png`),
  ]).then(([ground, scenery, forest, units]) => {
    const tile = ground.width / 3;
    const cellWidth = scenery.width / 3, cellHeight = scenery.height / 2;
    // Transparent, individually authored cells; trim empty margins without scaling the grid.
    const scene = (column: number, row: number) => {
      const cell = crop(scenery, [column * cellWidth, row * cellHeight, cellWidth, cellHeight]);
      const pixels = cell.getContext('2d')!.getImageData(0, 0, cell.width, cell.height).data;
      let left = cell.width, top = cell.height, right = 0, bottom = 0;
      for (let y = 0; y < cell.height; y++) for (let x = 0; x < cell.width; x++) {
        if (pixels[(y * cell.width + x) * 4 + 3] <= 16) continue;
        left = Math.min(left, x); top = Math.min(top, y);
        right = Math.max(right, x + 1); bottom = Math.max(bottom, y + 1);
      }
      const result = document.createElement('canvas');
      result.width = Math.max(1, right - left); result.height = Math.max(1, bottom - top);
      result.getContext('2d')!.drawImage(cell, left, top, result.width, result.height, 0, 0, result.width, result.height);
      return result;
    };
    return {
      grass: texture(ground, [2, 2, tile - 4, ground.height - 4]),
      earth: texture(ground, [tile + 2, 2, tile - 4, ground.height - 4]),
      water: texture(ground, [tile * 2 + 2, 2, tile - 4, ground.height - 4]),
      scenery: { 2: scene(0, 0), 3: scene(1, 0), 4: scene(2, 0), 5: scene(0, 1), 6: scene(1, 1) },
      forest: crop(forest, [0, 0, forest.width, forest.height]),
      units,
    };
  });
}

// Atlas columns: spears, bows, cavalry, boats, heavy infantry. Red backs face
// away (enemy); blue fronts face the player. 玄兵 shares heavy infantry artwork.
export function unitAtlasCell(type: number, enemy: boolean, embarked = false) {
  const column = embarked ? 3 : ([2, 0, 1, 3, 4, 4][type] ?? 0);
  // Tight per-class bounds avoid shrinking the figures around transparent padding.
  const frames = enemy ? [
    [92, 68, 222, 274], [478, 92, 226, 252], [868, 70, 236, 278],
    [1265, 65, 210, 290], [1643, 99, 242, 248],
  ] : [
    [110, 458, 234, 266], [478, 476, 230, 253], [868, 458, 235, 270],
    [1263, 446, 211, 292], [1642, 476, 245, 248],
  ];
  const [x, y, width, height] = frames[column];
  return { x, y, width, height };
}

const unitSprites = new WeakMap<HTMLImageElement, Map<string, HTMLCanvasElement>>();

export function drawAtlasUnit(
  c: CanvasRenderingContext2D, image: HTMLImageElement,
  x: number, y: number, type: number,
  options: { enemy?: boolean; embarked?: boolean; disrupted?: boolean; floatY?: number; acted?: boolean },
) {
  // Applying Canvas filters to the full high-DPI battlefield for every soldier is
  // expensive. Bake the unchanged tint/shadow into a small sprite once instead.
  let sprites = unitSprites.get(image);
  if (!sprites) { sprites = new Map(); unitSprites.set(image, sprites); }
  const key = `${type}:${!!options.enemy}:${!!options.embarked}:${!!options.acted}`;
  let sprite = sprites.get(key);
  if (!sprite) {
    const cell = unitAtlasCell(type, !!options.enemy, options.embarked);
    sprite = document.createElement('canvas');
    sprite.width = 96; sprite.height = 80;
    const s = sprite.getContext('2d')!;
    s.scale(4, 4);
    s.filter = options.acted ? 'saturate(0.25) brightness(0.8)' : 'saturate(.65)';
    s.shadowColor = '#111c18aa';
    s.shadowBlur = 1.5;
    s.shadowOffsetY = 0.8;
    s.drawImage(image, cell.x, cell.y, cell.width, cell.height, 3, 5, 18, 11);
    sprites.set(key, sprite);
  }
  c.save();
  c.drawImage(sprite, x - 12, y - 10 + (options.floatY ?? 0), 24, 20);
  if (type === 5 || options.disrupted) {
    c.filter = 'none';
    c.shadowBlur = 0;
    c.fillStyle = options.disrupted ? '#e7bcf7' : '#c6a5ff';
    c.beginPath();
    c.arc(x + 7, y - 4, 1.5, 0, Math.PI * 2);
    c.fill();
  }
  c.restore();
}
