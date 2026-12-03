/* 时期选择卡片插图：水墨矢量风重绘，构图仿原版 YEAR_ICON1~4。
 * 原版素材无开源授权，此处全部为代码原生重绘，不引用原图像素。
 * 逻辑画布 275×100（≈2.75:1，仿原版 157×57），与 art.ts 同用 path + 渐变晕染语言。 */
type Ctx = CanvasRenderingContext2D;
export const ERA_W = 275;
export const ERA_H = 100;

function lg(c: Ctx, x0: number, y0: number, x1: number, y1: number, stops: [number, string][]) {
  const g = c.createLinearGradient(x0, y0, x1, y1);
  for (const [t, col] of stops) g.addColorStop(t, col);
  return g;
}
function wash(c: Ctx, x: number, y: number, r: number, color: string) {
  const g = c.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, color);
  g.addColorStop(1, color.slice(0, 7) + '00');
  c.fillStyle = g;
  c.fillRect(x - r, y - r, r * 2, r * 2);
}
function ellipse(c: Ctx, x: number, y: number, rx: number, ry: number, fill: string) {
  c.beginPath();
  c.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  c.fillStyle = fill;
  c.fill();
}

/* ---- 190 董卓弄权：董卓半身特写（冠冕、怒目、虬髯、红袍），暗红晕染底 ---- */
function draw190(c: Ctx) {
  c.fillStyle = lg(c, 0, 0, 0, 100, [[0, '#2a1412'], [1, '#180c0a']]);
  c.fillRect(0, 0, 275, 100);
  wash(c, 137, 52, 130, '#6b2c2244');
  wash(c, 40, 90, 70, '#8a453022');
  wash(c, 235, 90, 70, '#8a453022');
  /* 远景洛阳宫阙剪影 + 火光 */
  c.fillStyle = '#12080688';
  for (const [x, w, h] of [[18, 34, 26], [225, 36, 30]] as const) {
    c.fillRect(x, 100 - h, w, h);
    c.beginPath();
    c.moveTo(x - 4, 100 - h);
    c.quadraticCurveTo(x + w / 2, 100 - h - 10, x + w + 4, 100 - h);
    c.closePath();
    c.fill();
  }
  wash(c, 35, 78, 22, '#c9654c33');
  wash(c, 243, 74, 24, '#c9654c33');
  /* 红袍肩部 */
  c.beginPath();
  c.moveTo(82, 100);
  c.bezierCurveTo(86, 78, 100, 68, 118, 64);
  c.lineTo(156, 64);
  c.bezierCurveTo(174, 68, 188, 78, 192, 100);
  c.closePath();
  c.fillStyle = lg(c, 0, 64, 0, 100, [[0, '#96402c'], [1, '#5c241a']]);
  c.fill();
  c.strokeStyle = '#d8b84a66';
  c.lineWidth = 1.2;
  c.beginPath();
  c.moveTo(118, 64);
  c.lineTo(137, 82);
  c.lineTo(156, 64);
  c.stroke();
  /* 颈与面 */
  c.fillStyle = '#b98d63';
  c.fillRect(129, 56, 16, 10);
  c.beginPath();
  c.moveTo(120, 40);
  c.bezierCurveTo(120, 23, 154, 23, 154, 40);
  c.bezierCurveTo(154, 55, 147, 62, 137, 62);
  c.bezierCurveTo(127, 62, 120, 55, 120, 40);
  c.closePath();
  c.fillStyle = lg(c, 0, 24, 0, 62, [[0, '#dcb48c'], [1, '#bd9066']]);
  c.fill();
  ellipse(c, 119, 44, 2.5, 4, '#c99b70');
  ellipse(c, 155, 44, 2.5, 4, '#c99b70');
  /* 虬髯 */
  c.beginPath();
  c.moveTo(122, 50);
  c.bezierCurveTo(120, 66, 128, 76, 137, 77);
  c.bezierCurveTo(146, 76, 154, 66, 152, 50);
  c.bezierCurveTo(148, 58, 143, 60, 137, 60);
  c.bezierCurveTo(131, 60, 126, 58, 122, 50);
  c.closePath();
  c.fillStyle = '#241812';
  c.fill();
  c.strokeStyle = '#4a352688';
  c.lineWidth = 0.7;
  for (const dx of [-6, -2, 2, 6]) {
    c.beginPath();
    c.moveTo(137 + dx, 62);
    c.quadraticCurveTo(137 + dx * 1.2, 69, 137 + dx * 0.9, 74);
    c.stroke();
  }
  /* 怒眉、环眼、鼻、叱口 */
  c.strokeStyle = '#241812';
  c.lineWidth = 2.6;
  c.lineCap = 'round';
  c.beginPath();
  c.moveTo(123, 35.5);
  c.lineTo(134, 39);
  c.moveTo(151, 35.5);
  c.lineTo(140, 39);
  c.stroke();
  ellipse(c, 128.5, 42.5, 3.4, 2, '#f0e8d8');
  ellipse(c, 145.5, 42.5, 3.4, 2, '#f0e8d8');
  ellipse(c, 129.3, 42.6, 1.4, 1.5, '#1a100a');
  ellipse(c, 144.7, 42.6, 1.4, 1.5, '#1a100a');
  c.strokeStyle = '#a8785088';
  c.lineWidth = 1.1;
  c.beginPath();
  c.moveTo(137, 42);
  c.lineTo(135.4, 49);
  c.lineTo(139, 50);
  c.stroke();
  ellipse(c, 137, 54.5, 6.5, 3.2, '#3a1512');
  c.fillStyle = '#e8dcc8';
  c.fillRect(131.5, 52.2, 11, 1.6);
  /* 八字怒须 */
  c.strokeStyle = '#241812';
  c.lineWidth = 2.2;
  c.beginPath();
  c.moveTo(137, 51);
  c.quadraticCurveTo(129, 51.5, 124, 55.5);
  c.moveTo(137, 51);
  c.quadraticCurveTo(145, 51.5, 150, 55.5);
  c.stroke();
  /* 冠冕 */
  c.fillStyle = '#2a2320';
  c.beginPath();
  c.moveTo(118, 30);
  c.bezierCurveTo(120, 18, 154, 18, 156, 30);
  c.closePath();
  c.fill();
  c.fillStyle = lg(c, 0, 24, 0, 32, [[0, '#e0c05a'], [1, '#a8842e']]);
  c.fillRect(117, 27, 40, 5);
  c.fillStyle = '#d8b84a';
  for (const dx of [-12, 0, 12]) {
    c.beginPath();
    c.moveTo(137 + dx - 3, 27);
    c.lineTo(137 + dx, 19);
    c.lineTo(137 + dx + 3, 27);
    c.closePath();
    c.fill();
  }
  ellipse(c, 137, 21.5, 2.6, 2.6, '#b8503f');
  c.strokeStyle = '#f2e3b755';
  c.lineWidth = 0.6;
  c.strokeRect(117, 27, 40, 5);
}

/* ---- 194 曹操崛起：「曹」字旗 + 持矛士兵队列，青蓝天色 ---- */
function soldier(c: Ctx, x: number, y: number, s: number) {
  c.save();
  c.translate(x, y);
  c.scale(s, s);
  /* 矛 */
  c.strokeStyle = '#c9bd9a';
  c.lineWidth = 1;
  c.beginPath();
  c.moveTo(6, 2);
  c.lineTo(11, -30);
  c.stroke();
  c.fillStyle = '#d8d8d0';
  c.beginPath();
  c.moveTo(11, -30);
  c.lineTo(9.6, -34);
  c.lineTo(12.4, -34);
  c.closePath();
  c.fill();
  /* 身 */
  c.beginPath();
  c.roundRect(-6, -14, 12, 16, 3);
  c.fillStyle = lg(c, 0, -14, 0, 2, [[0, '#5a7080'], [1, '#3d4f5c']]);
  c.fill();
  c.strokeStyle = '#8fa3b255';
  c.lineWidth = 0.6;
  c.stroke();
  /* 头与盔 */
  ellipse(c, 0, -18, 4.4, 4.6, '#d8b088');
  c.beginPath();
  c.arc(0, -19.5, 4.8, Math.PI, 0);
  c.closePath();
  c.fillStyle = '#6b8090';
  c.fill();
  c.fillStyle = '#8fa3b2';
  c.fillRect(-0.7, -26, 1.4, 3);
  c.restore();
}
function draw194(c: Ctx) {
  c.fillStyle = lg(c, 0, 0, 0, 80, [[0, '#8ba3b2'], [1, '#c2ccc4']]);
  c.fillRect(0, 0, 275, 100);
  ellipse(c, 42, 16, 26, 6, '#e8ece466');
  ellipse(c, 205, 11, 32, 7, '#e8ece455');
  /* 远山与地面 */
  c.fillStyle = '#9aa58d66';
  c.beginPath();
  c.moveTo(0, 74);
  c.quadraticCurveTo(60, 62, 120, 73);
  c.quadraticCurveTo(190, 60, 275, 72);
  c.lineTo(275, 100);
  c.lineTo(0, 100);
  c.closePath();
  c.fill();
  c.fillStyle = lg(c, 0, 78, 0, 100, [[0, '#8a8262'], [1, '#6b6549']]);
  c.fillRect(0, 78, 275, 22);
  /* 后军小旗 */
  c.strokeStyle = '#c9bd9a';
  c.lineWidth = 1;
  c.beginPath();
  c.moveTo(218, 84);
  c.lineTo(218, 22);
  c.stroke();
  c.beginPath();
  c.moveTo(219, 23);
  c.bezierCurveTo(232, 20, 240, 26, 250, 22);
  c.lineTo(250, 38);
  c.bezierCurveTo(240, 42, 232, 36, 219, 39);
  c.closePath();
  c.fillStyle = '#a8453a';
  c.fill();
  /* 主旗：曹 */
  c.strokeStyle = '#d8c99c';
  c.lineWidth = 1.6;
  c.beginPath();
  c.moveTo(92, 90);
  c.lineTo(92, 8);
  c.stroke();
  ellipse(c, 92, 7, 1.8, 1.8, '#e0c05a');
  c.beginPath();
  c.moveTo(93, 11);
  c.bezierCurveTo(125, 6, 155, 16, 186, 9);
  c.lineTo(186, 45);
  c.bezierCurveTo(155, 52, 125, 42, 93, 47);
  c.closePath();
  c.fillStyle = lg(c, 93, 0, 186, 0, [[0, '#e0c05a'], [1, '#c9a227']]);
  c.fill();
  c.strokeStyle = '#a8453a';
  c.lineWidth = 2;
  c.stroke();
  c.strokeStyle = '#b8903066';
  c.lineWidth = 0.8;
  c.beginPath();
  c.moveTo(100, 20);
  c.quadraticCurveTo(140, 15, 180, 19);
  c.moveTo(100, 38);
  c.quadraticCurveTo(140, 43, 180, 37);
  c.stroke();
  c.fillStyle = '#3a2a18';
  c.font = 'bold 27px "Songti SC", "STSong", "SimSun", serif';
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.fillText('曹', 139, 29);
  /* 士兵队列 */
  for (const [i, x] of [22, 60, 100, 140, 180, 222, 258].entries())
    soldier(c, x, 92 + (i % 2) * 2, 0.95 + (i % 3) * 0.06);
  c.strokeStyle = '#5c564033';
  c.lineWidth = 0.7;
  for (let x = 6; x < 275; x += 17) {
    c.beginPath();
    c.moveTo(x, 98);
    c.lineTo(x + 3, 95);
    c.stroke();
  }
}

/* ---- 208 赤壁之战：燃烧战船、火焰浓烟、江面 ---- */
function flame(c: Ctx, x: number, y: number, h: number, lean: number) {
  const tongue = (s: number, fill: string) => {
    c.beginPath();
    c.moveTo(x - 5 * s, y);
    c.bezierCurveTo(x - 6 * s, y - h * 0.4 * s, x + lean * 0.4 - 2 * s, y - h * 0.7 * s, x + lean, y - h * s);
    c.bezierCurveTo(x + lean * 0.5 + 3 * s, y - h * 0.55 * s, x + 6 * s, y - h * 0.3 * s, x + 5 * s, y);
    c.closePath();
    c.fillStyle = fill;
    c.fill();
  };
  tongue(1, '#c9654c');
  tongue(0.66, '#e0954a');
  tongue(0.34, '#f2cf7a');
}
function ship(c: Ctx, x: number, y: number, s: number, flip: boolean) {
  c.save();
  c.translate(x, y);
  c.scale(flip ? -s : s, s);
  /* 船体 */
  c.beginPath();
  c.moveTo(-32, -6);
  c.quadraticCurveTo(-30, 6, -14, 8);
  c.lineTo(16, 8);
  c.quadraticCurveTo(30, 6, 34, -8);
  c.quadraticCurveTo(24, -2, 16, -2);
  c.lineTo(-18, -2);
  c.quadraticCurveTo(-28, -2, -32, -6);
  c.closePath();
  c.fillStyle = lg(c, 0, -8, 0, 8, [[0, '#7a5230'], [1, '#4a3018']]);
  c.fill();
  c.strokeStyle = '#2e1c0e88';
  c.lineWidth = 0.7;
  c.beginPath();
  c.moveTo(-26, 2);
  c.lineTo(26, 2);
  c.moveTo(-20, 5);
  c.lineTo(22, 5);
  c.stroke();
  /* 桅杆与残索 */
  c.strokeStyle = '#3a281a';
  c.lineWidth = 1.4;
  c.beginPath();
  c.moveTo(0, -2);
  c.lineTo(2, -26);
  c.stroke();
  c.lineWidth = 0.6;
  c.beginPath();
  c.moveTo(2, -26);
  c.lineTo(-16, -4);
  c.moveTo(2, -26);
  c.lineTo(20, -4);
  c.stroke();
  /* 火焰 */
  flame(c, -12, -2, 22, 4);
  flame(c, 4, -3, 30, 6);
  flame(c, 18, -2, 18, 3);
  c.restore();
}
function draw208(c: Ctx) {
  c.fillStyle = lg(c, 0, 0, 0, 70, [[0, '#2e2024'], [1, '#5c3a2c']]);
  c.fillRect(0, 0, 275, 100);
  wash(c, 137, 62, 130, '#c9654c2e');
  /* 浓烟 */
  for (const [x, y, r] of [[62, 16, 26], [104, 8, 30], [176, 12, 28], [224, 6, 26]] as const)
    wash(c, x, y, r, '#6b656055');
  /* 江面 */
  c.fillStyle = lg(c, 0, 66, 0, 100, [[0, '#2a4a52'], [1, '#1a3038']]);
  c.fillRect(0, 66, 275, 34);
  c.strokeStyle = '#7c9a9940';
  c.lineWidth = 0.8;
  for (const [x, y, w] of [[14, 74, 22], [60, 82, 30], [130, 76, 26], [196, 84, 30], [240, 72, 20]] as const) {
    c.beginPath();
    c.moveTo(x, y);
    c.quadraticCurveTo(x + w / 2, y - 1.5, x + w, y);
    c.stroke();
  }
  /* 火光倒影 */
  c.strokeStyle = '#e0954a55';
  c.lineWidth = 1.2;
  for (const [x, y] of [[70, 72], [86, 78], [100, 73], [188, 72], [204, 78], [216, 73]] as const) {
    c.beginPath();
    c.moveTo(x, y);
    c.lineTo(x + 6, y);
    c.stroke();
  }
  /* 远舰剪影 */
  c.fillStyle = '#1a1210aa';
  c.beginPath();
  c.moveTo(138, 62);
  c.quadraticCurveTo(146, 66, 156, 62);
  c.lineTo(152, 58);
  c.lineTo(142, 58);
  c.closePath();
  c.fill();
  flame(c, 148, 58, 9, 2);
  /* 两艘燃烧战船 */
  ship(c, 82, 64, 1.15, false);
  ship(c, 202, 61, 0.9, true);
  /* 火星 */
  c.fillStyle = '#f2cf7a';
  for (const [x, y] of [[58, 30], [96, 22], [120, 34], [180, 26], [214, 20], [238, 34]] as const)
    c.fillRect(x, y, 1.2, 1.2);
}

/* ---- 220 三国鼎立：孔明袍服遥指，层叠青山田野 ---- */
function peak(c: Ctx, x: number, y: number, w: number, h: number, alpha: number) {
  c.save();
  c.globalAlpha = alpha;
  c.beginPath();
  c.moveTo(x - w * 0.65, y + 6);
  c.bezierCurveTo(x - w * 0.4, y - h * 0.18, x - w * 0.16, y - h * 0.7, x, y - h);
  c.bezierCurveTo(x + w * 0.13, y - h * 0.84, x + w * 0.24, y - h * 0.4, x + w * 0.65, y + 6);
  c.closePath();
  c.fillStyle = lg(c, x, y - h, x, y + 5, [[0, '#a3aa92'], [0.48, '#6c7d68'], [1, '#425a4700']]);
  c.fill();
  c.strokeStyle = '#d1d1af55';
  c.lineWidth = 0.6;
  c.beginPath();
  c.moveTo(x, y - h);
  c.bezierCurveTo(x + w * 0.08, y - h * 0.67, x - w * 0.05, y - h * 0.45, x + w * 0.18, y - h * 0.1);
  c.stroke();
  c.restore();
}
function draw220(c: Ctx) {
  c.fillStyle = lg(c, 0, 0, 0, 75, [[0, '#d8dcc8'], [1, '#ece8d4']]);
  c.fillRect(0, 0, 275, 100);
  wash(c, 232, 16, 40, '#e0c05a33');
  /* 层叠青山 */
  peak(c, 150, 68, 100, 46, 0.5);
  peak(c, 218, 70, 120, 56, 0.72);
  peak(c, 268, 72, 80, 38, 0.9);
  /* 田野色带 */
  for (const [y, h, col] of [[74, 7, '#b4b586'], [81, 7, '#8a9a6a'], [88, 12, '#6c8058']] as const) {
    c.fillStyle = col;
    c.fillRect(0, y, 275, h);
    c.strokeStyle = '#4a5d4044';
    c.lineWidth = 0.6;
    c.beginPath();
    c.moveTo(0, y);
    c.lineTo(275, y);
    c.stroke();
  }
  c.strokeStyle = '#4a5d4033';
  for (let i = 0; i < 7; i++) {
    c.beginPath();
    c.moveTo(20 + i * 40, 100);
    c.lineTo(60 + i * 32, 74);
    c.stroke();
  }
  /* 飞鸟 */
  c.strokeStyle = '#4a5d4088';
  c.lineWidth = 0.8;
  for (const [x, y] of [[128, 18], [146, 24]] as const) {
    c.beginPath();
    c.moveTo(x - 4, y);
    c.quadraticCurveTo(x - 1, y - 2.5, x, y);
    c.quadraticCurveTo(x + 1, y - 2.5, x + 4, y);
    c.stroke();
  }
  /* 孔明：袍身 */
  c.beginPath();
  c.moveTo(58, 52);
  c.bezierCurveTo(52, 70, 48, 84, 46, 97);
  c.lineTo(92, 97);
  c.bezierCurveTo(88, 82, 84, 68, 82, 52);
  c.closePath();
  c.fillStyle = lg(c, 0, 52, 0, 97, [[0, '#ece4cc'], [1, '#c9c0a4']]);
  c.fill();
  c.strokeStyle = '#5a7080';
  c.lineWidth = 1.1;
  c.stroke();
  /* 腰绦 */
  c.fillStyle = '#5a7080';
  c.fillRect(56, 66, 28, 3.6);
  /* 遥指右臂（广袖） */
  c.beginPath();
  c.moveTo(78, 54);
  c.bezierCurveTo(92, 48, 104, 45, 112, 43);
  c.lineTo(113, 47);
  c.bezierCurveTo(104, 52, 94, 58, 82, 62);
  c.closePath();
  c.fillStyle = lg(c, 78, 44, 112, 62, [[0, '#ece4cc'], [1, '#cfc7ab']]);
  c.fill();
  c.strokeStyle = '#5a7080';
  c.lineWidth = 1;
  c.stroke();
  /* 指手 */
  c.fillStyle = '#d8b088';
  c.beginPath();
  c.moveTo(112, 42.5);
  c.lineTo(120, 40.5);
  c.lineTo(120.5, 42.5);
  c.lineTo(113, 46.5);
  c.closePath();
  c.fill();
  /* 羽扇 */
  c.strokeStyle = '#8a7a5a';
  c.lineWidth = 1;
  c.beginPath();
  c.moveTo(60, 66);
  c.lineTo(56, 58);
  c.stroke();
  for (const [dx, dy, rot] of [[-3, -4, -0.5], [0, -5, 0], [3, -4, 0.5]] as const) {
    c.save();
    c.translate(56 + dx, 58 + dy);
    c.rotate(rot);
    ellipse(c, 0, 0, 2.6, 5, '#f0ead8');
    c.strokeStyle = '#b8ad8e88';
    c.lineWidth = 0.5;
    c.beginPath();
    c.ellipse(0, 0, 2.6, 5, 0, 0, Math.PI * 2);
    c.stroke();
    c.restore();
  }
  /* 头部与纶巾 */
  ellipse(c, 70, 42, 6, 7, '#d8b088');
  c.beginPath();
  c.moveTo(63.5, 40);
  c.bezierCurveTo(63, 32, 77, 32, 76.5, 40);
  c.closePath();
  c.fillStyle = '#3d4f5c';
  c.fill();
  c.fillStyle = '#3d4f5c';
  c.fillRect(67.5, 30, 5, 4);
  c.strokeStyle = '#5a7080';
  c.lineWidth = 0.7;
  c.beginPath();
  c.moveTo(63.5, 38.5);
  c.lineTo(76.5, 38.5);
  c.stroke();
  /* 面容（向右）：眉目鼻、长髯 */
  c.strokeStyle = '#2a2018';
  c.lineWidth = 0.9;
  c.beginPath();
  c.moveTo(71, 40);
  c.lineTo(74.5, 39.6);
  c.stroke();
  ellipse(c, 73, 41.6, 1, 1.1, '#2a2018');
  c.strokeStyle = '#a8785088';
  c.lineWidth = 0.8;
  c.beginPath();
  c.moveTo(75.5, 42);
  c.lineTo(76.2, 44.5);
  c.stroke();
  c.strokeStyle = '#2a2018';
  c.lineWidth = 0.8;
  for (const dx of [-1.5, 0, 1.5]) {
    c.beginPath();
    c.moveTo(70 + dx, 48);
    c.quadraticCurveTo(69 + dx, 53, 68.5 + dx, 56);
    c.stroke();
  }
}

/* baye 主应用时期 id 为原版四卷 '1'~'4'（data.periods，起始年 190/198/208/225） */
const scenes: Record<string, (c: Ctx) => void> = {
  '1': draw190,
  '2': draw194,
  '3': draw208,
  '4': draw220,
};

/** 在 w×h 容器内绘制时期插图（等比缩放逻辑画布，调用方负责 DPR 变换）。 */
export function drawEra(c: Ctx, id: string, w: number, h: number) {
  c.save();
  c.clearRect(0, 0, w, h);
  c.scale(w / ERA_W, h / ERA_H);
  c.beginPath();
  c.rect(0, 0, ERA_W, ERA_H);
  c.clip();
  (scenes[id] ?? draw190)(c);
  c.restore();
}
