import { drawTroopSymbol } from "./troopSymbols";
import { battleTexturePattern, type BattleArtwork } from "./battleArtwork";
// Modern atlas artwork, rendered as smooth vector paths at display resolution.
// Terrain IDs and positions belong to the engine; these functions only paint them.
type Ctx = CanvasRenderingContext2D;
export const palette = {
  grass: "#52634c",
  plain: "#7c7859",
  hill: "#707465",
  water: "#304e59",
  light: "#dacda6",
  dark: "#1a302b",
  roof: "#3c5550",
  wall: "#b1aa8a",
};
const noise = (x: number, y: number) => {
  const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return n - Math.floor(n);
};
function ellipse(
  c: Ctx,
  x: number,
  y: number,
  rx: number,
  ry: number,
  fill: string
) {
  c.beginPath();
  c.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  c.fillStyle = fill;
  c.fill();
}
function wash(c: Ctx, x: number, y: number, r: number, color: string) {
  const g = c.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, color);
  g.addColorStop(1, color.slice(0, 7) + "00");
  c.fillStyle = g;
  c.fillRect(x - r, y - r, r * 2, r * 2);
}
function roof(c: Ctx, x: number, y: number, w: number, h: number) {
  c.beginPath();
  c.moveTo(x - w / 2 - 3, y + h * 0.6);
  c.quadraticCurveTo(x - w * 0.26, y + h * 0.54, x, y);
  c.quadraticCurveTo(x + w * 0.26, y + h * 0.54, x + w / 2 + 3, y + h * 0.6);
  c.quadraticCurveTo(x + w * 0.31, y + h * 0.88, x, y + h * 0.8);
  c.quadraticCurveTo(x - w * 0.31, y + h * 0.88, x - w / 2 - 3, y + h * 0.6);
  const g = c.createLinearGradient(0, y, 0, y + h);
  g.addColorStop(0, "#81a497");
  g.addColorStop(1, "#243f38");
  c.fillStyle = g;
  c.fill();
  c.strokeStyle = "#e5c48a";
  c.lineWidth = 0.65;
  c.stroke();
}
/* 城市规模三档：人口 >20万=大、>=8万=中、其余小；阈值即档，不做防抖。 */
export const cityTier = (population: number): 0 | 1 | 2 =>
  population > 200000 ? 2 : population >= 80000 ? 1 : 0;
export const tierNames = ["小城", "中城", "大城"];
export const cityDimensions = [
  { scale: 0.85, wallW: 26 },
  { scale: 1, wallW: 34 },
  { scale: 1.2, wallW: 44 },
] as const;
export function drawCity(
  c: Ctx,
  x: number,
  y: number,
  color: string | null,
  tier: 0 | 1 | 2 = 1
) {
  const { scale, wallW } = cityDimensions[tier];
  c.save();
  c.translate(x, y);
  c.scale(scale, scale);
  ellipse(c, 0, 8, wallW / 2 + 5, 7, "#0b211e66");
  c.shadowColor = "#091e1c88";
  c.shadowBlur = 7;
  c.shadowOffsetY = 3;
  const wall = c.createLinearGradient(0, -5, 0, 11);
  wall.addColorStop(0, "#cdc4a1");
  wall.addColorStop(1, "#8b927b");
  c.fillStyle = wall;
  c.beginPath();
  c.roundRect(-wallW / 2, -1, wallW, 12, 1.5);
  c.fill();
  c.shadowBlur = 0;
  c.shadowOffsetY = 0;
  c.strokeStyle = "#e4d5aa88";
  c.lineWidth = 0.5;
  c.stroke();
  // Stone courses, a shaded return wall and a bronze lintel read even at map scale.
  c.fillStyle = "#687766";
  c.beginPath();
  c.moveTo(wallW / 2, -1);
  c.lineTo(wallW / 2 + 4, -4);
  c.lineTo(wallW / 2 + 4, 7);
  c.lineTo(wallW / 2, 11);
  c.fill();
  c.fillStyle = "#f1dca2";
  c.fillRect(-wallW / 2, 0, wallW, 1.2);
  c.fillStyle = "#49584a66";
  for (let row = 0; row < 2; row++) {
    c.fillRect(-wallW / 2, 4 + row * 4, wallW, 0.7);
    for (let joint = -wallW / 2 + 3 + row * 3; joint < wallW / 2; joint += 7)
      c.fillRect(joint, 1 + row * 4, 0.7, 3);
  }
  for (let i = -wallW / 2 + 2; i <= wallW / 2 - 2; i += 5) {
    c.fillStyle = "#c9c1a1";
    c.fillRect(i, -3, 3, 4);
  }
  /* 角楼：小=矮墩、中=双楼、大=四楼双排 */
  if (tier === 0)
    for (const tx of [-11, 11]) {
      c.fillStyle = "#aeb599";
      c.fillRect(tx - 2, -5, 4, 10);
    }
  for (const tx of tier === 1 ? [-13, 13] : tier === 2 ? [-20, -12, 12, 20] : []) {
    c.fillStyle = "#aeb599";
    c.fillRect(tx - 3, -8, 6, 15);
    roof(c, tx, -12, 8, 6);
  }
  /* 主楼：屋顶层数 1/2/3，大城加高 */
  const keepW = [10, 14, 18][tier],
    keepTop = [-12, -17, -24][tier],
    keepH = [14, 19, 26][tier];
  c.fillStyle = "#bf9161";
  c.fillRect(-keepW / 2, keepTop, keepW, keepH);
  c.fillStyle = "#794e36";
  c.fillRect(-keepW / 2 + 1, keepTop + 3, 3, keepH - 5);
  for (const [rx, ry, rw, rh] of tier === 0
    ? [[0, -17, 17, 8]]
    : tier === 1
    ? [
        [0, -22, 21, 8],
        [0, -29, 13, 7],
      ]
    : [
        [0, -29, 25, 9],
        [0, -36, 17, 8],
        [0, -42, 11, 6],
      ])
    {
      // A timber storey underneath each roof joins the silhouette of the gatehouse.
      c.fillStyle = "#a7704d";
      c.fillRect(rx - rw * 0.31, ry + rh * 0.65, rw * 0.62, rh * 0.78);
      c.fillStyle = "#ead2a0";
      c.fillRect(rx - rw * 0.23, ry + rh * 0.7, rw * 0.12, rh * 0.72);
      roof(c, rx, ry, rw, rh);
    }
  for (const wx of [-keepW / 2 + 3, keepW / 2 - 5]) {
    c.fillStyle = "#314a40";
    c.fillRect(wx, keepTop + 2, 2, 4);
  }
  const g = tier === 2 ? 5 : 4;
  c.fillStyle = "#263f36";
  c.beginPath();
  c.moveTo(-g, 11);
  c.lineTo(-g, 5);
  c.bezierCurveTo(-g, -1, g, -1, g, 5);
  c.lineTo(g, 11);
  c.fill();
  c.strokeStyle = "#e0d3a590";
  c.lineWidth = 0.6;
  c.beginPath();
  c.moveTo(-g, 10);
  c.lineTo(-g, 5);
  c.bezierCurveTo(-g, -1, g, -1, g, 5);
  c.lineTo(g, 10);
  c.stroke();
  if (color !== null) {
    /* 城旗下调：旗杆植于城墙右角，旗面垂在墙角/角楼侧（局部 y[-23,-8]），
       腾出城顶天空区给兵力徽章；随墙宽缩放贴右缘，三档通用。 */
    const px = wallW / 2 - 2,
      ft = -20;
    c.strokeStyle = "#d8c99c";
    c.lineWidth = 0.8;
    c.beginPath();
    c.moveTo(px, -2);
    c.lineTo(px, ft - 1);
    c.stroke();
    c.beginPath();
    c.moveTo(px, ft);
    c.bezierCurveTo(px + 5, ft - 3, px + 8, ft + 4, px + 13, ft - 1);
    c.lineTo(px + 13, ft + 9);
    c.bezierCurveTo(px + 8, ft + 12, px + 5, ft + 5, px, ft + 8);
    c.closePath();
    c.fillStyle = color;
    c.fill();
    c.strokeStyle = "#f2e3b755";
    c.lineWidth = 0.5;
    c.stroke();
  }
  c.restore();
}
function mountain(
  c: Ctx,
  x: number,
  y: number,
  w: number,
  h: number,
  opacity = 1
) {
  c.save();
  c.globalAlpha = opacity;
  const g = c.createLinearGradient(x, y - h, x, y + 5);
  g.addColorStop(0, "#a3aa92");
  g.addColorStop(0.48, "#6c7d68");
  g.addColorStop(1, "#425a4700");
  c.beginPath();
  c.moveTo(x - w * 0.65, y + 6);
  c.bezierCurveTo(
    x - w * 0.4,
    y - h * 0.18,
    x - w * 0.16,
    y - h * 0.7,
    x,
    y - h
  );
  c.bezierCurveTo(
    x + w * 0.13,
    y - h * 0.84,
    x + w * 0.24,
    y - h * 0.4,
    x + w * 0.65,
    y + 6
  );
  c.closePath();
  c.fillStyle = g;
  c.fill();
  // Broken facets give the ridge a lit face and an ink-washed lee side.
  c.beginPath();
  c.moveTo(x, y - h);
  c.lineTo(x + w * 0.1, y - h * 0.63);
  c.lineTo(x + w * 0.05, y - h * 0.48);
  c.lineTo(x + w * 0.3, y - h * 0.14);
  c.lineTo(x + w * 0.52, y);
  c.closePath();
  c.fillStyle = "#274c414d";
  c.fill();
  c.beginPath();
  c.moveTo(x, y - h);
  c.lineTo(x - w * 0.22, y - h * 0.55);
  c.lineTo(x - w * 0.1, y - h * 0.65);
  c.closePath();
  c.fillStyle = "#f0dab38a";
  c.fill();
  c.beginPath();
  c.moveTo(x, y - h);
  c.bezierCurveTo(
    x + w * 0.08,
    y - h * 0.67,
    x - w * 0.05,
    y - h * 0.45,
    x + w * 0.18,
    y - h * 0.1
  );
  c.strokeStyle = "#d1d1af55";
  c.lineWidth = 0.65;
  c.stroke();
  for (let i = 1; i < 4; i++) {
    const t = i / 5;
    c.beginPath();
    c.moveTo(x - w * 0.42 * (1 - t), y - h * t);
    c.quadraticCurveTo(x, y - h * t - 4, x + w * 0.38 * (1 - t), y - h * t);
    c.strokeStyle = "#253f3244";
    c.lineWidth = 0.45;
    c.stroke();
  }
  c.restore();
}
function tree(c: Ctx, x: number, y: number, r: number, n: number) {
  c.strokeStyle = "#283e32";
  c.lineWidth = 0.6;
  c.beginPath();
  c.moveTo(x, y);
  c.lineTo(x, y - r * 1.5);
  c.stroke();
  ellipse(c, x + 1, y - r * 0.8, r * 0.85, r * 0.6, "#233e2d8c");
  ellipse(
    c,
    x - r * 0.3,
    y - r * 1.25,
    r * 0.72,
    r * 0.6,
    n > 0.5 ? "#71805b" : "#526d4c"
  );
  ellipse(c, x + r * 0.36, y - r * 1.42, r * 0.6, r * 0.5, "#7e8b6655");
}
function hamlet(c: Ctx, x: number, y: number, camp = false) {
  c.save();
  c.translate(x, y);
  c.strokeStyle = "#d1c59b";
  c.lineWidth = 0.5;
  if (camp) {
    c.beginPath();
    c.moveTo(-6, 4);
    c.lineTo(0, -6);
    c.lineTo(7, 4);
    c.closePath();
    c.fillStyle = "#c3b38b";
    c.fill();
    c.stroke();
    c.beginPath();
    c.moveTo(0, -6);
    c.lineTo(0, 4);
    c.strokeStyle = "#544e38";
    c.stroke();
  } else {
    c.fillStyle = "#b4ac89";
    c.fillRect(-5, -1, 10, 6);
    roof(c, 0, -6, 11, 7);
    c.fillStyle = "#47553e";
    c.fillRect(-1, 1, 2, 4);
  }
  c.restore();
}
function terrainKind(tile: number) {
  return tile === 1
    ? 1
    : tile === 2
    ? 0
    : tile === 3
    ? 5
    : tile === 4
    ? 4
    : tile === 5
    ? 3
    : tile >= 6 && tile <= 15
    ? 2
    : tile === 41
    ? 6
    : tile >= 16
    ? 7
    : -1;
}
export function drawTile(
  c: Ctx,
  tile: number,
  x: number,
  y: number,
  size: number
) {
  const kind = terrainKind(tile),
    n = noise(x, y);
  c.save();
  c.translate(x + size / 2, y + size / 2);
  c.scale(size / 24, size / 24);
  if (kind === 1 && n > 0.5) {
    c.strokeStyle = "#f0d9a44d";
    c.lineWidth = 0.8;
    for (let ridge = 0; ridge < 3; ridge++) {
      c.beginPath();
      c.moveTo(-8 + ridge * 2, 3 + ridge * 2);
      c.quadraticCurveTo(-1, 1 + ridge * 2, 6 + ridge, -4 + ridge * 2);
      c.stroke();
    }
  }
  if (kind === 2) mountain(c, (n - 0.5) * 4, 8, 17 + n * 4, 15 + n * 7, 0.9);
  if (kind === 3)
    for (let i = 0; i < 4; i++)
      tree(c, (noise(i, x) - 0.5) * 18, noise(y, i) * 14 - 3, 4.4 + n, noise(i, y));
  if (kind === 4) {
    hamlet(c, -4, 1);
    hamlet(c, 5, 5);
  }
  if (kind === 5) {
    c.save();
    c.scale(0.5, 0.5);
    drawCity(c, 0, 7, "#c7a76f", 1);
    c.restore();
  }
  if (kind === 6) {
    hamlet(c, -4, 1, true);
    hamlet(c, 5, 5, true);
  }
  if (kind === 0 && n > 0.65) {
    c.strokeStyle = "#a7b08335";
    c.lineWidth = 0.5;
    c.beginPath();
    c.moveTo(-4, 4);
    c.lineTo(-3, 1);
    c.moveTo(1, 6);
    c.lineTo(2, 2);
    c.stroke();
  }
  c.restore();
}
export function drawSoldier(
  c: Ctx,
  x: number,
  y: number,
  type: number,
  color: string,
  options: {
    enemy?: boolean;
    embarked?: boolean;
    disrupted?: boolean;
    floatY?: number;
  } = {}
) {
  c.save();
  c.translate(x, y);
  c.shadowColor = "#0a1b18aa";
  c.shadowBlur = 5;
  c.shadowOffsetY = 2;
  c.beginPath();
  // Cut corners and a pointed foot give each counter the outline of a command tally.
  c.moveTo(-10, -7);
  c.lineTo(-7, -11);
  c.lineTo(7, -11);
  c.lineTo(10, -7);
  c.lineTo(10, 6);
  c.lineTo(0, 9);
  c.lineTo(-10, 6);
  c.closePath();
  const g = c.createLinearGradient(0, -11, 0, 9);
  g.addColorStop(0, options.enemy ? "#73493d" : "#3c6259");
  g.addColorStop(1, "#182d27");
  c.fillStyle = g;
  c.fill();
  c.shadowBlur = 0;
  c.shadowOffsetY = 0;
  c.strokeStyle = color;
  c.lineWidth = 1.1;
  c.stroke();
  c.beginPath();
  c.roundRect(-6, -10, 12, 1.4, 0.7);
  c.fillStyle = color;
  c.fill();
  c.save();
  c.translate(0, options.floatY ?? 0);
  if (options.enemy) c.scale(-1, 1);
  drawTroopSymbol(
    c,
    type,
    0,
    0,
    17,
    "#f0e5bf",
    options.disrupted ? "disrupted" : options.embarked ? "boat" : undefined
  );
  c.restore();
  c.restore();
}
// Captions use the same logical coordinates as the engraved campaign sheet.
export function drawAtlasCaptions(c: Ctx) {
  const captions: [string, number, number, number, boolean][] = [
    ["祁 连 山", 90, 124, 0.23, false],
    ["秦 岭", 365, 258, 0.08, false],
    ["南 岭", 570, 635, -0.05, false],
    ["黄 河", 572, 183, -0.30, true],
    ["长 江", 432, 451, 0.18, true],
    ["东 海", 960, 485, 0, true],
  ];
  for (const [name, x, y, angle, water] of captions) {
    c.save();
    c.translate(x, y);
    c.rotate(angle);
    c.textAlign = "center";
    c.font = '14px "SGBY Serif", serif';
    c.fillStyle = water ? "#5e777480" : "#51584a80";
    c.shadowColor = "#f7f2e4";
    c.shadowBlur = 2;
    c.fillText(name, 0, 0);
    c.restore();
  }
}
// Marching-squares shoreline: tile centres remain faithful to the tactical grid,
// while the visible banks form continuous curves rather than square tile edges.
function waterContour(map: number[][], size: number) {
  type Point = [number, number];
  const segments: [Point, Point][] = [];
  const wet = (x: number, y: number) => terrainKind(map[y]?.[x] ?? 0) === 7;
  for (let y = -1; y < map.length; y++)
    for (let x = -1; x < map[0].length; x++) {
      const samples = [
        wet(x, y),
        wet(x + 1, y),
        wet(x + 1, y + 1),
        wet(x, y + 1),
      ];
      const points: Point[] = [
        [(x + 1) * size, (y + 0.5) * size],
        [(x + 1.5) * size, (y + 1) * size],
        [(x + 1) * size, (y + 1.5) * size],
        [(x + 0.5) * size, (y + 1) * size],
      ];
      const edges = [0, 1, 2, 3].filter(
        (i) => samples[i] !== samples[(i + 1) % 4]
      );
      if (edges.length === 2)
        segments.push([points[edges[0]], points[edges[1]]]);
      else if (edges.length === 4) {
        segments.push([points[0], points[1]], [points[2], points[3]]);
      }
    }
  const key = (p: Point) => p.join(",");
  const joins = new Map<string, number[]>();
  segments.forEach((edge, i) =>
    edge.forEach((p) => joins.set(key(p), [...(joins.get(key(p)) ?? []), i]))
  );
  const used = new Set<number>(),
    path = new Path2D();
  for (let i = 0; i < segments.length; i++) {
    if (used.has(i)) continue;
    used.add(i);
    const ring: Point[] = [...segments[i]];
    while (true) {
      const end = ring.at(-1)!,
        next = joins.get(key(end))?.find((id) => !used.has(id));
      if (next === undefined) break;
      used.add(next);
      const edge = segments[next];
      ring.push(key(edge[0]) === key(end) ? edge[1] : edge[0]);
      if (key(ring.at(-1)!) === key(ring[0])) break;
    }
    if (ring.length < 3) continue;
    if (key(ring[0]) === key(ring.at(-1)!)) ring.pop();
    const last = ring.at(-1)!,
      first = ring[0];
    path.moveTo((last[0] + first[0]) / 2, (last[1] + first[1]) / 2);
    ring.forEach((p, j) => {
      const next = ring[(j + 1) % ring.length];
      path.quadraticCurveTo(
        p[0],
        p[1],
        (p[0] + next[0]) / 2,
        (p[1] + next[1]) / 2
      );
    });
    path.closePath();
  }
  return path;
}
function drawReferenceBattlefield(c: Ctx, map: number[][], size: number, art: BattleArtwork) {
  const width = map[0].length * size, height = map.length * size;
  c.fillStyle = battleTexturePattern(c, art.grass);
  c.fillRect(0, 0, width, height);
  // Continuous textures share one origin; grid cells choose terrain, never decorative roads.
  c.fillStyle = battleTexturePattern(c, art.earth);
  for (let y = 0; y < map.length; y++) for (let x = 0; x < map[y].length; x++) {
    if (terrainKind(map[y][x]) === 1) c.fillRect(x * size, y * size, size, size);
  }
  const water = waterContour(map, size);
  c.save();
  c.strokeStyle = '#5a6c6090';
  c.lineWidth = 2;
  c.stroke(water);
  c.strokeStyle = '#d6d0b5';
  c.lineWidth = .8;
  c.stroke(water);
  c.clip(water, 'evenodd');
  c.fillStyle = battleTexturePattern(c, art.water, 288);
  c.fillRect(0, 0, width, height);
  c.strokeStyle = '#dedbc050';
  c.lineWidth = 2;
  c.stroke(water);
  c.restore();
  // Neighboring woodland/rock cells share a clip mask: scenery can blend inside the
  // same terrain region, while cities, water and walkable neighboring terrain stay clear.
  for (const kind of [2, 3, 4, 5, 6]) {
    const sprite = art.scenery[kind];
    if (!sprite) continue;
    const mask = new Path2D();
    for (let y = 0; y < map.length; y++) for (let x = 0; x < map[y].length; x++) {
      if (terrainKind(map[y][x]) === kind) mask.rect(x * size, y * size, size, size);
    }
    c.save(); c.clip(mask);
    if (kind === 3) {
      c.fillStyle = battleTexturePattern(c, art.forest, size * 7);
      c.globalAlpha = .78;
      c.fillRect(0, 0, width, height);
      c.globalAlpha = 1;
    }
    for (let y = 0; y < map.length; y++) for (let x = 0; x < map[y].length; x++) {
      if (terrainKind(map[y][x]) !== kind) continue;
      if (kind === 3 && (x * 3 + y * 5) % 7 !== 0) continue;
      const landscape = kind === 2 || kind === 3;
      const scale = Math.min(size * (landscape ? 1.5 : .96) / sprite.width, size * (landscape ? 1.2 : .9) / sprite.height);
      const w = sprite.width * scale, h = sprite.height * scale;
      c.drawImage(sprite, (x + .5) * size - w / 2, (y + .96) * size - h, w, h);
    }
    c.restore();
  }
}

export function drawBattlefield(c: Ctx, map: number[][], size: number, artwork?: BattleArtwork | null) {
  if (artwork) {
    c.save();
    drawReferenceBattlefield(c, map, size, artwork);
    c.restore();
    return;
  }
  const w = map[0].length * size,
    h = map.length * size;
  const base = c.createLinearGradient(0, 0, w, h);
  base.addColorStop(0, "#9b9d77");
  base.addColorStop(0.5, "#768569");
  base.addColorStop(1, "#536c59");
  c.fillStyle = base;
  c.fillRect(0, 0, w, h);
  // Blended terrain washes unify adjacent cells, with original tile boundaries retained by the engine.
  for (let y = 0; y < map.length; y++)
    for (let x = 0; x < map[y].length; x++) {
      const k = terrainKind(map[y][x]);
      if (k === 7) continue;
      const color =
        k === 1
          ? "#e2c38d60"
          : k === 2
          ? "#acaa923a"
          : k === 3
          ? "#143c2a55"
          : "#a1ad6a18";
      wash(c, (x + 0.5) * size, (y + 0.5) * size, size * 1.05, color);
    }
  const water = waterContour(map, size);
  c.save();
  c.clip(water, "evenodd");
  const wg = c.createLinearGradient(0, 0, w, h);
  wg.addColorStop(0, "#487e86");
  wg.addColorStop(0.5, "#326774");
  wg.addColorStop(1, "#224c60");
  c.fillStyle = wg;
  c.fillRect(0, 0, w, h);
  for (let i = 0; i < 120; i++) {
    const x = noise(i, 12) * w,
      y = noise(i, 18) * h;
    c.beginPath();
    c.moveTo(x, y);
    c.bezierCurveTo(x + 6, y - 2, x + 12, y + 2, x + 20, y);
    c.strokeStyle = "#bad2c025";
    c.lineWidth = 0.7;
    c.stroke();
  }
  // Two fine inset bank lines follow the same shoreline as the terrain cells.
  c.strokeStyle = "#b9d7bc55";
  c.lineWidth = 7;
  c.stroke(water);
  c.strokeStyle = "#456e70";
  c.lineWidth = 4;
  c.stroke(water);
  c.restore();
  c.strokeStyle = "#bfc39a66";
  c.lineWidth = 1.4;
  c.stroke(water);
  for (let y = 0; y < map.length; y++)
    for (let x = 0; x < map[y].length; x++)
      drawTile(c, map[y][x], x * size, y * size, size);
  const vignette = c.createRadialGradient(
    w / 2,
    h / 2,
    w * 0.25,
    w / 2,
    h / 2,
    w * 0.75
  );
  vignette.addColorStop(0, "#152c2300");
  vignette.addColorStop(1, "#122c2b55");
  c.fillStyle = vignette;
  c.fillRect(0, 0, w, h);
}
