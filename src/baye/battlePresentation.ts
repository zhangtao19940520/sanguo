import type { BattleEvent, Unit } from './types';

export const ATTACK_HIT_PROGRESS = .6;
export const SKILL_HIT_PROGRESS = .35;

export function troopChanges(event: BattleEvent) {
  if (event.kind === 'attack')
    return [{ id: event.target, amount: event.damage, heal: false }];
  if (event.kind === 'skill' && !event.failed) return event.deltas;
  return [];
}

// Replay only visible hits, leaving the engine's final battle untouched until commit.
export function playbackArms(units: Unit[], events: BattleEvent[], index: number, progress: number) {
  const arms = new Map(units.map(unit => [unit.officerId, unit.arms]));
  for (let i = 0; i <= index && i < events.length; i++) {
    const event = events[i];
    const hit = event.kind === 'attack' ? ATTACK_HIT_PROGRESS : SKILL_HIT_PROGRESS;
    if (i === index && progress < hit) break;
    for (const change of troopChanges(event)) {
      const before = arms.get(change.id);
      if (before !== undefined)
        arms.set(change.id, Math.max(0, before + (change.heal ? change.amount : -change.amount)));
    }
  }
  return arms;
}
