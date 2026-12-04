import type { BattleEvent } from './types';
import { data, stateNames, weatherNames } from './data';
import { SKILL_HIT_PROGRESS } from './battlePresentation';
import type { Float } from './battleFx';

type SkillEvent = Extract<BattleEvent, { kind: 'skill' }>;
type Effect = 'fire' | 'water' | 'wood' | 'trap' | 'stone' | 'arrows' | 'charge' | 'heal' | 'seal' | 'confuse' | 'veil' | 'weather' | 'scout' | 'neutral' | 'failed';
export interface SkillVisual { id: number; effect: Effect; text: string; color: string }

// Construct feedback from measured engine outcomes, including zero-damage skills.
export function skillVisuals(event: SkillEvent): SkillVisual[] {
  const target = event.target ?? event.actor;
  if (event.failed) return [{ id: target, effect: 'failed', text: '未奏效', color: '#c5bdab' }];
  const visuals: SkillVisual[] = [];
  for (const delta of event.deltas) {
    if (!delta.amount) continue;
    const effect: Effect = delta.heal ? 'heal' : [5, 11, 18].includes(event.skill) ? 'fire'
      : [12, 19].includes(event.skill) ? 'water' : event.skill === 6 ? 'wood'
      : event.skill === 24 ? 'trap' : event.skill === 7 ? 'stone' : [9, 10].includes(event.skill) ? 'arrows' : 'charge';
    visuals.push({ id: delta.id, effect, text: `${delta.heal ? '+' : '−'}${delta.amount}`, color: delta.heal ? '#bad4a0' : '#e1b884' });
  }
  for (const change of event.stateChanges ?? []) {
    if (change.to === 8) continue; // Defeat has its own presentation.
    const effect: Effect = change.to === 1 ? 'confuse' : [5, 7].includes(change.to) ? 'veil'
      : change.to === 6 ? 'stone' : change.to === 0 ? 'neutral' : 'seal';
    visuals.push({ id: change.id, effect, text: change.to === 0 ? '恢复正常' : stateNames[change.to], color: '#bfb0cf' });
  }
  if (event.foodLoss?.amount) visuals.push({ id: target, effect: 'fire', text: `粮草−${event.foodLoss.amount}`, color: '#d6a16d' });
  if (event.weather !== undefined) visuals.push({ id: event.actor, effect: 'weather', text: `天气：${weatherNames[event.weather - 1]}`, color: '#b7c9c6' });
  if (event.intelligence) visuals.push({ id: event.actor, effect: 'scout', text: '敌粮已探明', color: '#d1bd88' });
  if (!visuals.length) visuals.push({ id: target, effect: 'neutral', text: '未产生变化', color: '#bfb8a5' });
  return visuals;
}

// Share the same single outcome cue across animated hits, skipped playback and
// instant settlement. Stack secondary effects per troop, not across targets.
export function skillFeedbackFloats(event: SkillEvent,
  pointOf: (id: number) => { x: number; y: number }): Omit<Float, 'born'>[] {
  const rows = new Map<number, number>();
  return skillVisuals(event).map(visual => {
    const point = pointOf(visual.id);
    const row = rows.get(visual.id) ?? 0;
    rows.set(visual.id, row + 1);
    const text = /^−\d+$/.test(visual.text) ? `损兵 ${visual.text.slice(1)}`
      : /^\+\d+$/.test(visual.text) ? `恢复 ${visual.text.slice(1)}` : visual.text;
    return { x: point.x, y: point.y + 20 + row * 12, text, color: visual.color,
      life: 850, size: 7, motion: 'settle' };
  });
}

export function drawSkillEffect(c: CanvasRenderingContext2D, event: SkillEvent, progress: number,
  pointOf: (id: number) => { x: number; y: number }) {
  const actor = pointOf(event.actor);
  c.save(); c.lineCap = 'round'; c.lineJoin = 'round';
  c.globalAlpha = Math.min(1, progress * 8, (1 - progress) * 5);
  c.font = '600 5.5px "SGBY Serif", serif'; c.textAlign = 'center';
  c.lineWidth = 2; c.strokeStyle = '#22382f'; c.fillStyle = '#dec794';
  const name = data.skills.find(skill => skill.id === event.skill)?.name ?? '计谋';
  c.strokeText(name, actor.x, actor.y - 15); c.fillText(name, actor.x, actor.y - 15);
  if (progress < SKILL_HIT_PROGRESS) {
    c.strokeStyle = '#c2af83'; c.lineWidth = .6;
    c.beginPath(); c.ellipse(actor.x, actor.y + 4, 12 - progress * 17, 4, 0, 0, Math.PI * 2); c.stroke();
    c.restore(); return;
  }
  const p = (progress - SKILL_HIT_PROGRESS) / (1 - SKILL_HIT_PROGRESS);
  const painted = new Set<string>();
  for (const visual of skillVisuals(event)) {
    const key = `${visual.id}:${visual.effect}`;
    if (painted.has(key)) continue;
    painted.add(key);
    const point = pointOf(visual.id);
    c.save(); c.translate(point.x, point.y); c.globalAlpha *= 1 - p * .6;
    c.strokeStyle = visual.color; c.fillStyle = visual.color; c.lineWidth = .9;
    if (visual.effect === 'fire') {
      for (let i = -2; i <= 2; i++) {
        const x = i * 3, h = 7 + Math.sin(p * 12 + i * 2) * 3;
        c.fillStyle = i % 2 ? '#b25b3f' : '#dca563';
        c.beginPath(); c.moveTo(x - 2, 5); c.quadraticCurveTo(x - 4, -1, x + Math.sin(p * 10 + i) * 2, -h);
        c.quadraticCurveTo(x + 4, 0, x + 2, 5); c.fill();
      }
    } else if (visual.effect === 'water') {
      c.strokeStyle = '#99bbb5';
      for (let row = 0; row < 3; row++) {
        c.beginPath(); for (let x = -12; x <= 12; x++) {
          const y = Math.sin(x / 3 + p * 10 + row) * 2 + row * 3 - 4;
          if (x === -12) c.moveTo(x, y); else c.lineTo(x, y);
        } c.stroke();
      }
    } else if (visual.effect === 'arrows') {
      for (let i = -3; i <= 3; i++) {
        const y = -12 + ((p * 24 + i * 3 + 9) % 18);
        c.beginPath(); c.moveTo(i * 3 + 4, y - 7); c.lineTo(i * 3, y);
        c.lineTo(i * 3 + 2, y - 1); c.stroke();
      }
    } else if (visual.effect === 'wood' || visual.effect === 'stone') {
      for (let i = -1; i <= 1; i++) {
        c.save(); c.translate(i * 6, -10 + p * 17 + Math.abs(i) * 2); c.rotate(p * 3 + i);
        c.fillStyle = visual.effect === 'wood' ? '#827050' : '#687365'; c.beginPath();
        if (visual.effect === 'wood') c.roundRect(-6, -2, 12, 4, 1);
        else { c.moveTo(-4, 2); c.lineTo(-3, -3); c.lineTo(2, -4); c.lineTo(5, 0); c.lineTo(1, 4); c.closePath(); }
        c.fill(); c.stroke(); c.restore();
      }
    } else if (visual.effect === 'trap') {
      c.fillStyle = '#34403999'; c.beginPath(); c.ellipse(0, 5, 9, 4, 0, 0, Math.PI * 2); c.fill();
      c.beginPath(); for (let i = -2; i <= 2; i++) { c.moveTo(i * 4 - 2, 7); c.lineTo(i * 4, 2 - p * 4); c.lineTo(i * 4 + 2, 7); } c.stroke();
    } else if (visual.effect === 'heal') {
      for (let i = 0; i < 6; i++) {
        const x = Math.sin(i * 2.4) * 8, y = 9 - ((p * 18 + i * 3) % 20);
        c.beginPath(); c.moveTo(x - 1.5, y); c.lineTo(x + 1.5, y);
        c.moveTo(x, y - 1.5); c.lineTo(x, y + 1.5); c.stroke();
      }
    } else if (visual.effect === 'confuse') {
      for (let i = 0; i < 3; i++) {
        const angle = p * 5 + i * Math.PI * 2 / 3;
        c.beginPath(); c.ellipse(Math.cos(angle) * 8, -5 + Math.sin(angle) * 3, 1.6, .8, angle, 0, Math.PI * 2); c.stroke();
      }
    } else if (visual.effect === 'seal') {
      c.save(); c.rotate(p * .3); c.strokeRect(-8, -8, 16, 16); c.strokeRect(-6, -6, 12, 12); c.restore();
      for (const y of [-3, 2, 6]) { c.beginPath(); c.ellipse(0, y, 10, 2, -.2, 0, Math.PI * 2); c.stroke(); }
    } else if (visual.effect === 'weather') {
      c.fillStyle = '#687975';
      for (let i = -1; i <= 1; i++) { c.beginPath(); c.ellipse(i * 6 + p * 3, -5 + Math.abs(i) * 2, 7, 4, 0, 0, Math.PI * 2); c.fill(); }
    } else if (visual.effect === 'charge') {
      for (let i = 0; i < 4; i++) {
        c.save(); c.rotate(i * Math.PI / 2); c.beginPath(); c.moveTo(13 - p * 7, 0); c.lineTo(5 - p * 3, 0); c.lineTo(8 - p * 3, 2); c.stroke(); c.restore();
      }
    } else {
      c.setLineDash(visual.effect === 'failed' || visual.effect === 'veil' ? [3, 3] : []);
      c.beginPath(); c.ellipse(0, 0, 7 + p * 6, 4 + p * 3, visual.effect === 'scout' ? 0 : p, 0, Math.PI * 2); c.stroke();
    }
    c.restore();
  }
  c.restore();
}
