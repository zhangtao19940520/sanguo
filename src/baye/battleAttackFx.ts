import { ATTACK_HIT_PROGRESS } from './battlePresentation';

export const ATTACK_DURATION = 900;
const clamp = (n: number) => Math.max(0, Math.min(1, n));

// A small visual movement inside the occupied cell; tactical coordinates stay put.
export function attackDisplacement(progress: number, type: number) {
  if (type === 2 || type === 3 || type === 5) return 0;
  const p = clamp((progress - .12) / (ATTACK_HIT_PROGRESS - .12));
  return progress <= ATTACK_HIT_PROGRESS ? Math.sin(p * Math.PI / 2) * 2
    : 2 * (1 - clamp((progress - ATTACK_HIT_PROGRESS) / .25));
}

// Fine gold weapon trails, cinnabar impacts, and dispersed ink dust, drawn in map
// coordinates so attacks always connect the actual units at every camera zoom.
export function drawInkAttack(c: CanvasRenderingContext2D, ax: number, ay: number,
  tx: number, ty: number, progress: number, type: number) {
  if (progress <= .1 || progress >= 1) return;
  const x = ax * 24 + 12, y = ay * 24 + 12;
  const targetX = tx * 24 + 12, targetY = ty * 24 + 12;
  const angle = Math.atan2(targetY - y, targetX - x);
  const travel = clamp((progress - .12) / (ATTACK_HIT_PROGRESS - .12));
  const ranged = type === 2 || type === 3 || type === 5;
  c.save();
  c.lineCap = 'round';
  if (progress < ATTACK_HIT_PROGRESS) {
    c.strokeStyle = '#c2a66c';
    c.lineWidth = .65;
    c.globalAlpha = .7;
    if (ranged) {
      if (type === 5) {
        const px = x + (targetX - x) * travel, py = y + (targetY - y) * travel;
        c.save(); c.translate(px, py); c.rotate(travel * Math.PI);
        c.strokeStyle = '#b6a6be'; c.strokeRect(-3, -3, 6, 6);
        c.beginPath(); c.arc(0, 0, 5, .3, 4.9); c.stroke(); c.restore();
      } else {
      for (let i = -1; i <= 1; i++) {
        const spread = Math.sin(travel * Math.PI) * i * 2.4;
        const px = x + (targetX - x) * travel - Math.sin(angle) * spread;
        const py = y + (targetY - y) * travel + Math.cos(angle) * spread - (type === 2 ? Math.sin(travel * Math.PI) * 5 : 0);
        c.save(); c.translate(px, py); c.rotate(angle);
        c.strokeStyle = '#e1c78c';
        c.beginPath(); c.moveTo(-7, 0); c.lineTo(2, 0);
        c.moveTo(0, -1.5); c.lineTo(2, 0); c.lineTo(0, 1.5); c.stroke();
        c.restore();
      }
      }
      if (type === 3) {
        c.strokeStyle = '#91b2ab';
        for (let i = 0; i < 2; i++) { c.beginPath(); c.ellipse(x, y + 4 + i * 2, 8 + travel * 3, 2, 0, .2, Math.PI); c.stroke(); }
      }
    } else {
      if (type === 0) {
        c.fillStyle = '#8e816455';
        for (let i = 0; i < 4; i++) {
          c.beginPath(); c.ellipse(x + (targetX - x) * travel * i / 4, y + (targetY - y) * travel * i / 4 + 5, 2.5, 1.1, angle, 0, Math.PI * 2); c.fill();
        }
      }
      c.beginPath(); c.moveTo(x, y);
      c.lineTo(x + (targetX - x) * travel, y + (targetY - y) * travel); c.stroke();
      c.translate(targetX, targetY); c.rotate(angle);
      c.globalAlpha = Math.sin(travel * Math.PI) * .8;
      c.lineWidth = 1.1;
      c.beginPath();
      if (type === 4) { c.moveTo(0, -14 + travel * 14); c.lineTo(0, 5); c.lineTo(3, 2); }
      else if (type === 0) { c.moveTo(-14, 0); c.lineTo(4, 0); c.lineTo(1, -2); }
      else c.ellipse(0, 0, 7, 10, -.6, -1.6 + travel, .5 + travel);
      c.stroke();
    }
  } else {
    const hit = clamp((progress - ATTACK_HIT_PROGRESS) / (1 - ATTACK_HIT_PROGRESS));
    c.translate(targetX, targetY);
    c.globalAlpha = (1 - hit) * .7;
    c.fillStyle = type === 3 ? '#719c94' : type === 5 ? '#81718f' : '#a94c36';
    c.beginPath(); c.ellipse(0, 0, 5 + hit * 4, 3 + hit * 3, angle, 0, Math.PI * 2); c.fill();
    c.strokeStyle = '#f0d7a0'; c.lineWidth = 1.2 * (1 - hit) + .3;
    c.beginPath(); c.moveTo(-7 - hit * 3, 6); c.lineTo(7 + hit * 3, -6);
    c.moveTo(-4, -5); c.lineTo(5, 5); c.stroke();
    if (type === 4 || type === 5) {
      c.strokeStyle = type === 5 ? '#b6a6be' : '#b79c70';
      c.beginPath(); c.ellipse(0, 4, 4 + hit * 11, 2 + hit * 4, 0, 0, Math.PI * 2); c.stroke();
    }
    for (let i = 0; i < 9; i++) {
      const a = i * 2.4, radius = 4 + hit * (7 + i % 3);
      c.fillStyle = i % 3 === 0 ? '#c6ac78' : '#435048';
      c.beginPath(); c.ellipse(Math.cos(a) * radius, Math.sin(a) * radius * .6, 1.2 - hit * .6, .6, a, 0, Math.PI * 2); c.fill();
    }
  }
  c.restore();
}
