// The reference is a composed scene, not a tile sheet. Extract softly edged
// scenery and repeatable ground textures; the engine still owns every terrain cell.
export interface BattleArtwork {
  grass: HTMLCanvasElement;
  earth: HTMLCanvasElement;
  water: HTMLCanvasElement;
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

function crop(image: HTMLImageElement, rect: readonly number[], feather = false) {
  const [x, y, width, height] = rect;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const c = canvas.getContext('2d')!;
  c.drawImage(image, x, y, width, height, 0, 0, width, height);
  if (feather) {
    // Fade only the perimeter, retaining opaque roofs, rocks and tree canopies.
    c.globalCompositeOperation = 'destination-in';
    for (const horizontal of [true, false]) {
      const gradient = c.createLinearGradient(0, 0, horizontal ? width : 0, horizontal ? 0 : height);
      gradient.addColorStop(0, '#0000');
      gradient.addColorStop(0.14, '#000');
      gradient.addColorStop(0.86, '#000');
      gradient.addColorStop(1, '#0000');
      c.fillStyle = gradient;
      c.fillRect(0, 0, width, height);
    }
  }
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

export function battleTexturePattern(c: CanvasRenderingContext2D, texture: HTMLCanvasElement) {
  const pattern = c.createPattern(texture, 'repeat')!;
  pattern.setTransform(new DOMMatrix().scale(96 / texture.width));
  return pattern;
}

let artwork: Promise<BattleArtwork> | undefined;
export function loadBattleArtwork() {
  return artwork ??= Promise.all([
    loadImage(`${import.meta.env.BASE_URL}battle/terrain-map.png`),
    loadImage(`${import.meta.env.BASE_URL}battle/unit-atlas.png`),
  ]).then(([terrain, units]) => ({
    grass: texture(terrain, [850, 880, 140, 140]),
    earth: texture(terrain, [704, 700, 70, 120]),
    water: texture(terrain, [300, 338, 160, 45]),
    scenery: {
      2: crop(terrain, [0, 570, 265, 220], true),
      3: crop(terrain, [38, 470, 285, 205], true),
      4: crop(terrain, [65, 0, 250, 162], true),
      5: crop(terrain, [470, 100, 525, 215], true),
      6: crop(terrain, [0, 878, 246, 162], true),
    },
    units,
  }));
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

export function drawAtlasUnit(
  c: CanvasRenderingContext2D, image: HTMLImageElement,
  x: number, y: number, type: number,
  options: { enemy?: boolean; embarked?: boolean; disrupted?: boolean; floatY?: number; acted?: boolean },
) {
  const cell = unitAtlasCell(type, !!options.enemy, options.embarked);
  c.save();
  if (options.acted) c.filter = 'saturate(0.35) brightness(0.8)';
  c.shadowColor = '#111c18aa';
  c.shadowBlur = 1.5;
  c.shadowOffsetY = 0.8;
  c.drawImage(image, cell.x, cell.y, cell.width, cell.height, x - 11, y - 8 + (options.floatY ?? 0), 22, 17);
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
