import type { BattleEvent } from './types';

export const DEFEAT_DURATION = 900 * 1.5;
export const LEVEL_UP_DURATION = 1100 * 1.5;

export function isBattleOutcome(event: BattleEvent): event is Extract<BattleEvent, { kind: 'defeat' | 'levelup' }> {
  return event.kind === 'defeat' || event.kind === 'levelup';
}

export function shouldPlayBattleEvent(event: BattleEvent, playRegular: boolean) {
  return playRegular || isBattleOutcome(event);
}

const ramp = (time: number, from: number, to: number) => Math.max(0, Math.min(1, (time - from) / (to - from)));
const envelope = (time: number, start: number, peak: number, hold: number, end: number) =>
  ramp(time, start, peak) * (1 - ramp(time, hold, end));

export function defeatGroup(events: BattleEvent[], index: number) {
  const units = new Set<number>();
  for (let event = events[index]; event?.kind === 'defeat'; event = events[index]) {
    units.add(event.unit);
    index++;
  }
  return { units, next: index };
}

export function defeatPose(progress: number) {
  const time = progress * 900;
  const retreat = ramp(time, 95, 460);
  const sway = Math.sin(retreat * Math.PI * 3.25) * (1 - retreat);
  return {
    distance: 3.9 * retreat + .65 * sway,
    dip: .8 * retreat - .4 * Math.abs(sway),
    tilt: .24 * retreat + .13 * sway,
    figure: 1 - ramp(time, 240, 600),
    card: 1 - ramp(time, 380, 600),
    dark: ramp(time, 0, 180),
    dust: envelope(time, 155, 300, 330, 605),
    badge: envelope(time, 490, 575, 810, 900),
  };
}

export function levelUpPose(progress: number) {
  const time = progress * 1100;
  return {
    glow: envelope(time, 0, 135, 210, 570),
    ring: .66 + .48 * ramp(time, 0, 570),
    sweep: ramp(time, 115, 540),
    sweepAlpha: envelope(time, 115, 180, 425, 540),
    badge: envelope(time, 240, 365, 940, 1100),
  };
}

export function drawOutcomeBadge(ctx: CanvasRenderingContext2D, x: number, y: number, text: string, alpha: number, upgrade: boolean) {
  if (alpha <= 0) return;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.font = '600 3.6px "SGBY Serif", serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const width = Math.min(25, ctx.measureText(text).width + 3);
  ctx.fillStyle = upgrade ? '#322a1aee' : '#3c221fee';
  ctx.strokeStyle = upgrade ? '#b89852' : '#b77a65';
  ctx.lineWidth = .3;
  ctx.beginPath();
  ctx.roundRect(x - width / 2, y - 2.6, width, 5.2, .7);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = upgrade ? '#fbe6a0' : '#f1c3ad';
  ctx.fillText(text, x, y, width - 2);
  ctx.restore();
}
