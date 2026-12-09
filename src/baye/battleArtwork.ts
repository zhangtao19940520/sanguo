import groundUrl from './assets/battle-ink-ground-v1.png';
import forestUrl from './assets/battle-ink-forest-v1.png';
import sceneryUrl from './assets/battle-ink-scenery-v1.png';
import unitIconCells from './unitIconCells.json';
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
    loadImage(`${import.meta.env.BASE_URL}battle/unit-icons-realistic-v1.png`),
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

// One approved figure for each land class, and one shared soldier-in-boat
// figure for every class on water. Enemy direction is handled during drawing.
export function unitAtlasCell(type: number, _enemy: boolean, embarked = false) {
  return unitIconCells.cells[embarked ? 6 : Number.isInteger(type) && type >= 0 && type < 6 ? type : 1];
}

const unitSprites = new WeakMap<HTMLImageElement, Map<string, HTMLCanvasElement>>();

export function drawAtlasUnit(
  c: CanvasRenderingContext2D, image: HTMLImageElement,
  x: number, y: number, type: number,
  options: { enemy?: boolean; embarked?: boolean; disrupted?: boolean; floatY?: number; acted?: boolean; sweep?: { progress: number; alpha: number } },
) {
  // Applying Canvas filters to the full high-DPI battlefield for every soldier is
  // expensive. Bake the unchanged tint/shadow into a small sprite once instead.
  let sprites = unitSprites.get(image);
  if (!sprites) { sprites = new Map(); unitSprites.set(image, sprites); }
  // Cache near the actual physical display size, rather than enlarging a
  // fixed 52px-tall soldier bitmap on high-DPI screens.
  const transform = c.getTransform();
  const spriteScale = Math.max(4, Math.min(24, Math.ceil(Math.hypot(transform.a, transform.b) * 1.5 / 2) * 2));
  const key = `${spriteScale}:${type}:${!!options.enemy}:${!!options.embarked}:${!!options.acted}`;
  let sprite = sprites.get(key);
  if (!sprite) {
    const cell = unitAtlasCell(type, !!options.enemy, options.embarked);
    sprite = document.createElement('canvas');
    sprite.width = 24 * spriteScale; sprite.height = 20 * spriteScale;
    const s = sprite.getContext('2d')!;
    s.scale(spriteScale, spriteScale);
    s.imageSmoothingEnabled = true;
    s.imageSmoothingQuality = 'high';
    s.filter = options.acted ? 'saturate(0.25) brightness(0.8)' : 'none';
    s.shadowColor = options.enemy ? '#47251f66' : '#111c1866';
    s.shadowBlur = .2;
    s.shadowOffsetY = .3;
    if (options.enemy) { s.translate(24, 0); s.scale(-1, 1); }
    // Leave a clear band above the helmet for the compact name badge, including
    // the idle bob; keep the feet above the strength strip below.
    const height = 14.5, width = Math.min(20, height * cell.width / cell.height);
    s.drawImage(image, cell.x, cell.y, cell.width, cell.height, 12 - width / 2, 9 - height / 2, width, height);
    sprites.set(key, sprite);
  }
  c.save();
  c.drawImage(sprite, x - 12, y - 10 + (options.floatY ?? 0), 24, 20);
  if (options.sweep && options.sweep.alpha > 0) {
    const goldKey = key + ':gold';
    let gold = sprites.get(goldKey);
    if (!gold) {
      gold = document.createElement('canvas');
      gold.width = sprite.width;
      gold.height = sprite.height;
      const glow = gold.getContext('2d')!;
      glow.drawImage(sprite, 0, 0);
      glow.globalCompositeOperation = 'source-in';
      glow.fillStyle = '#ffe9a3';
      glow.fillRect(0, 0, gold.width, gold.height);
      sprites.set(goldKey, gold);
    }
    const top = y - 10 + (options.floatY ?? 0);
    const band = top + 17 - options.sweep.progress * 17;
    c.save();
    c.beginPath();
    c.rect(x - 12, band - 1.4, 24, 2.8);
    c.clip();
    c.globalAlpha *= options.sweep.alpha * .72;
    c.globalCompositeOperation = 'screen';
    c.drawImage(gold, x - 12, top, 24, 20);
    c.restore();
  }
  if (options.disrupted) {
    c.filter = 'none';
    c.shadowBlur = 0;
    c.fillStyle = '#e7bcf7';
    c.beginPath();
    c.arc(x + 7, y - 4, 1.5, 0, Math.PI * 2);
    c.fill();
  }
  c.restore();
}
