import { describe, expect, it } from 'vitest';
import { skillFixture } from '../../tests/audit-skills';
import { applyBattle, skillError } from './battle';
import { data } from './data';
import { playbackArms } from './battlePresentation';
import { skillVisuals } from './battleSkillFx';

describe('计谋实际效果与演出', () => {
  it.each(data.skills.map(skill => skill.id))('计谋 %i 的演出对应实际兵力、状态、粮草和特殊结果', id => {
    const b = skillFixture(id).battle!;
    const actor = b.units[0];
    const target = b.units.find(unit => !skillError(b, actor, id, unit)) ?? b.units[1];
    const snapshot = structuredClone(b);
    const result = applyBattle(b, { kind: 'skill', id: actor.officerId, target: target.officerId, skill: id });
    expect(result.error).toBeNull();
    const event = result.events.find(event => event.kind === 'skill')!;
    if (event.kind !== 'skill') throw Error('missing skill event');
    const visuals = skillVisuals(event);
    expect(visuals.length).toBeGreaterThan(0);
    expect(playbackArms(b.units, result.events, result.events.length, 1))
      .toEqual(new Map(result.battle.units.map(unit => [unit.officerId, unit.arms])));
    if (event.failed) expect(visuals.map(visual => visual.effect)).toEqual(['failed']);
    else {
      for (const delta of event.deltas) {
        const before = b.units.find(unit => unit.officerId === delta.id)!;
        const after = result.battle.units.find(unit => unit.officerId === delta.id)!;
        expect(after.arms - before.arms).toBe(delta.amount === 0 ? 0 : delta.heal ? delta.amount : -delta.amount);
        if (delta.amount) expect(visuals.some(visual => visual.id === delta.id && visual.text === `${delta.heal ? '+' : '−'}${delta.amount}`)).toBe(true);
      }
      for (const change of event.stateChanges ?? []) {
        expect(b.units.find(unit => unit.officerId === change.id)!.state).toBe(change.from);
        expect(result.battle.units.find(unit => unit.officerId === change.id)!.state).toBe(change.to);
      }
      if (event.foodLoss) expect(event.foodLoss.amount).toBe(b.food[event.foodLoss.side] - result.battle.food[event.foodLoss.side]);
      if (id === 22) expect(event.weather).toBe(result.battle.weather);
      if (id === 30) expect(event.intelligence).toBe(result.battle.intelligence);
    }
    expect(b).toEqual(snapshot);
  });

  it.each([11, 24, 25])('修正计谋 %i 只能用于敌军，并产生应有伤害或混乱', id => {
    const b = skillFixture(id).battle!, [actor, target] = b.units;
    expect(skillError(b, actor, id, { ...target, side: actor.side })).toBe('目标阵营不符');
    const result = applyBattle(b, { kind: 'skill', id: actor.officerId, target: target.officerId, skill: id });
    expect(result.error).toBeNull();
    const event = result.events.find(event => event.kind === 'skill')!;
    expect(event.kind === 'skill' && event.failed).toBe(false);
    if (event.kind !== 'skill') return;
    expect(event.target).toBe(target.officerId);
    if (id === 25) {
      expect(result.battle.units[1].state).toBe(1);
      expect(result.battle.units[1].arms).toBe(target.arms);
      expect(skillVisuals(event).some(visual => visual.effect === 'confuse')).toBe(true);
    } else {
      expect(result.battle.units[1].arms).toBeLessThan(target.arms);
      expect(result.battle.units[0].arms).toBe(actor.arms);
      if (id === 11) expect(result.battle.food[actor.side === 0 ? 1 : 0]).toBeLessThan(b.food[actor.side === 0 ? 1 : 0]);
    }
  });
});
