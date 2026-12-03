// Hand-drawn, code-native pixel artwork. Logical pixels remain crisp at every zoom.
export const palette = {
  grass: '#4d6551',
  plain: '#887c57',
  hill: '#665f4e',
  water: '#395e68',
  light: '#c5bc94',
  dark: '#25332e',
  roof: '#465b58',
  wall: '#a39a7c',
};
type Ctx = CanvasRenderingContext2D;
export function drawCity(
  c: Ctx,
  x: number,
  y: number,
  color: string,
  large = false,
) {
  const p = (a: number, b: number, w: number, h: number, fill: string) => {
    c.fillStyle = fill;
    c.fillRect(x + a, y + b, w, h);
  };
  p(-14, 7, 29, 5, '#172824');
  p(-12, 2, 25, 8, palette.wall);
  p(-12, 2, 25, 2, '#d3c6a1');
  for (let a = -12; a < 13; a += 5) p(a, -1, 3, 4, palette.wall);
  p(-6, -10, 13, 14, '#b7ac88');
  p(-6, -8, 2, 10, '#7d8069');
  p(-9, -12, 19, 3, palette.roof);
  p(-6, -15, 13, 3, '#70837a');
  p(-3, -17, 7, 2, '#819388');
  p(-10, -10, 21, 1, '#253c36');
  p(-3, 3, 7, 7, '#26342e');
  p(-2, 1, 5, 2, '#26342e');
  p(-1, 3, 2, 7, '#172923');
  p(-4, -7, 3, 4, '#34453c');
  p(3, -7, 2, 4, '#34453c');
  p(0, -25, 1, 9, '#dbcea7');
  p(1, -25, 9, 5, color);
  p(7, -20, 3, 1, color);
  if (large) {
    p(-18, 0, 5, 10, '#8b8c71');
    p(14, 0, 5, 10, '#8b8c71');
    p(-19, -2, 7, 3, palette.roof);
    p(13, -2, 7, 3, palette.roof);
  }
  for (let a = -10; a < 12; a += 6) p(a, 7, 3, 1, '#7c7b64');
}
export function drawTile(
  c: Ctx,
  tile: number,
  x: number,
  y: number,
  size: number,
) {
  const kind =
    tile === 1
      ? 1
      : tile === 2
      ? 0
      : tile === 3
      ? 5
      : tile === 4
      ? 4
      : tile === 5
      ? 3
      : tile < 16
      ? 2
      : tile === 41
      ? 6
      : 7;
  c.save();
  c.translate(x, y);
  c.scale(size / 16, size / 16);
  const p = (a: number, b: number, w: number, h: number, fill: string) => {
    c.fillStyle = fill;
    c.fillRect(a, b, w, h);
  };
  p(
    0,
    0,
    16,
    16,
    kind === 7
      ? palette.water
      : kind === 2
      ? '#64705d'
      : kind === 1
      ? palette.plain
      : palette.grass,
  );
  const seed = (x * 13 + y * 7) % 13;
  for (let i = 0; i < 3; i++)
    p(
      (seed + i * 7) % 15,
      (i * 6 + seed) % 15,
      2,
      1,
      kind === 7 ? '#749092' : '#7d8866',
    );
  if (kind === 2) {
    for (let row = 0; row < 10; row++) {
      const width = Math.floor(row * 0.7);
      p(8 - width, row + 2, width * 2 + 1, 1, row < 4 ? '#a7ac8e' : '#7b8069');
      p(8, row + 2, width + 1, 1, '#4b5b4e');
    }
    p(3, 12, 11, 2, '#4d604d');
  }
  if (kind === 3) {
    for (const [a, b] of [
      [4, 4],
      [10, 7],
      [5, 10],
    ]) {
      p(a, b, 2, 5, '#334a3b');
      p(a - 2, b - 1, 6, 3, '#293f34');
      p(a - 1, b - 3, 4, 3, '#395745');
      p(a, b - 4, 2, 2, '#678466');
    }
  }
  if (kind === 4 || kind === 6) {
    p(3, 7, 10, 7, kind === 6 ? '#a99a6e' : '#c0b18b');
    p(2, 5, 12, 3, '#52645b');
    p(4, 3, 8, 2, '#748375');
    p(7, 9, 3, 5, '#394a3d');
  }
  if (kind === 5) {
    c.save();
    c.translate(8, 10);
    c.scale(0.45, 0.45);
    drawCity(c, 0, 0, '#c4a265');
    c.restore();
  }
  if (kind === 7) {
    p((seed + 2) % 8, 5, 6, 1, '#7c9a99');
    p(8, 12, 5, 1, '#527d82');
  }
  c.restore();
}
export function drawSoldier(
  c: Ctx,
  x: number,
  y: number,
  type: number,
  color: string,
) {
  c.save();
  c.translate(x, y);
  const p = (a: number, b: number, w: number, h: number, fill: string) => {
    c.fillStyle = fill;
    c.fillRect(a, b, w, h);
  };
  p(-6, 5, 13, 3, '#182d28');
  if (type === 0 || type === 4) {
    p(-6, 0, 13, 5, '#a68f6d');
    p(-7, -4, 4, 6, '#b8a27b');
    p(-5, 4, 2, 4, '#303d35');
    p(4, 4, 2, 4, '#303d35');
  } else {
    p(-3, 3, 2, 5, '#283c37');
    p(2, 3, 2, 5, '#283c37');
  }
  p(-3, -4, 7, 8, color);
  p(-2, -8, 5, 4, '#c7b995');
  p(-3, -9, 7, 2, '#84928a');
  p(0, -11, 2, 2, color);
  p(5, -10, 1, 13, '#d5c8a5');
  p(5, -12, 2, 3, '#b6c3b2');
  if (type === 2) {
    p(-6, -5, 1, 8, '#b69a61');
    p(-7, -3, 1, 4, '#b69a61');
  }
  if (type === 5) p(-4, -5, 9, 2, '#d6c787');
  if (type === 3) {
    p(-8, 7, 17, 2, '#7d8464');
    p(-6, 9, 13, 1, '#b4aa84');
  }
  c.restore();
}
export function worldBackground(c: Ctx, w: number, h: number) {
  c.fillStyle = '#203a38';
  c.fillRect(0, 0, w, h);
  const pts = [
    [0.02, 0.02],
    [0.9, 0.02],
    [0.98, 0.12],
    [0.91, 0.25],
    [0.98, 0.36],
    [0.94, 0.5],
    [0.99, 0.58],
    [0.91, 0.71],
    [0.9, 0.95],
    [0.65, 0.99],
    [0.45, 0.95],
    [0.2, 0.97],
    [0.01, 0.85],
  ];
  c.beginPath();
  pts.forEach(([x, y], i) =>
    i
      ? c.lineTo(Math.round((x * w) / 4) * 4, Math.round((y * h) / 4) * 4)
      : c.moveTo(x * w, y * h),
  );
  c.closePath();
  c.save();
  c.clip();
  c.fillStyle = '#3a5344';
  c.fillRect(0, 0, w, h);
  for (let y = 0; y < h; y += 8)
    for (let x = 0; x < w; x += 8) {
      const n = ((x * 374761393) ^ (y * 668265263)) >>> 0;
      c.fillStyle = ['#3a5344', '#3e5747', '#405948', '#425b4a'][n % 4];
      c.fillRect(x, y, 8, 8);
      if (n % 29 === 0) {
        c.fillStyle = '#617157';
        c.fillRect(x + 1, y + 2, 2, 1);
      }
    }
  const ridge = (cx: number, cy: number, count: number) => {
    for (let i = 0; i < count; i++) {
      const x = cx + i * 17,
        y = cy + Math.round(Math.sin(i * 1.3) * 18);
      for (let row = 0; row < 18; row++) {
        const a = Math.floor(row * 0.65);
        c.fillStyle = row < 5 ? '#b4b596' : '#7e8b6d';
        c.fillRect(x + 12 - a, y + row, a * 2 + 2, 1);
        c.fillStyle = '#566d55';
        c.fillRect(x + 12, y + row, a + 2, 1);
      }
      c.fillStyle = '#304b3c';
      c.fillRect(x, y + 18, 27, 3);
    }
  };
  ridge(10, 80, 12);
  ridge(190, 160, 17);
  ridge(110, 275, 10);
  ridge(50, 360, 9);
  ridge(180, 450, 7);
  ridge(380, 545, 10);
  const river = (points: number[][]) => {
    c.strokeStyle = '#294a50';
    c.lineWidth = 12;
    c.lineJoin = 'miter';
    c.beginPath();
    points.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
    c.stroke();
    c.strokeStyle = '#6a8d88';
    c.lineWidth = 3;
    c.stroke();
  };
  river([
    [20, 160],
    [160, 160],
    [160, 205],
    [250, 205],
    [250, 250],
    [440, 250],
    [440, 215],
    [610, 215],
    [610, 150],
    [795, 150],
  ]);
  river([
    [125, 370],
    [240, 370],
    [240, 415],
    [405, 415],
    [405, 450],
    [540, 450],
    [540, 390],
    [720, 390],
    [720, 335],
    [850, 335],
  ]);
  c.restore();
  c.strokeStyle = '#87a29333';
  c.lineWidth = 2;
  c.strokeRect(5, 5, w - 10, h - 10);
}
