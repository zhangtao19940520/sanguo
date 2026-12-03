import { describe, expect, it } from 'vitest';
import { skillFixture } from '../../tests/audit-skills';
import { applyBattle, damage, inRange, land, skillError } from './battle';
import { capacity, data } from './data';
import { playbackArms } from './battlePresentation';
import { skillVisuals } from './battleSkillFx';
import { randInt } from '../engine/rng';

describe('计谋选取范围', () => {
  it('火攻覆盖距离1～3格，飞矢只覆盖距离3格，两者外轮廓相同但内圈不同', () => {
    const origin = skillFixture(5).battle!.units[0];
    for (const id of [5, 9]) {
      const matrix = data.skills.find(skill => skill.id === id)!.range_9x9.flat();
      for (let dy = -5; dy <= 5; dy++) for (let dx = -5; dx <= 5; dx++) {
        const distance = Math.abs(dx) + Math.abs(dy);
        // The table's center marker is truthy; enemy selection excludes the caster.
        if (!distance) continue;
        const target = { ...origin, x: origin.x + dx, y: origin.y + dy };
        expect(inRange(origin, target, matrix, 9)).toBe(id === 5 ? distance <= 3 : distance === 3);
      }
    }
  });

  it.each([5, 9])('计谋%i拒绝范围外的目标，且不消耗技力或产生伤害事件', id => {
    const b = skillFixture(id).battle!, [actor, target] = b.units;
    // Keep the target on its legal terrain, moving only the caster's range origin.
    actor.x = target.x + 5;
    actor.y = target.y;
    // Preserve valid casting terrain by selecting another legal cell outside the range.
    const castingLand = data.skills.find(skill => skill.id === id)!.ef.oland;
    for (let y = 0; y < 32; y++) for (let x = 0; x < 32; x++) {
      const cell = { x, y };
      if (Object.values(castingLand)[land(b, cell)] && Math.abs(x - target.x) > 4) {
        actor.x = x;
        actor.y = y;
      }
    }
    expect(skillError(b, actor, id, target)).toBe('目标不在技能范围');
    const result = applyBattle(b, { kind: 'skill', id: actor.officerId, target: target.officerId, skill: id });
    expect(result.error).toBe('目标不在技能范围');
    expect(result.battle).toBe(b);
    expect(result.events).toEqual([]);
  });
});

describe('计谋单次结算与飘字', () => {
  it.each(data.skills.map(skill => skill.id))('计谋%i只结算一次，播放和重复提交不会再次扣兵', id => {
    const b = skillFixture(id).battle!, actor = b.units[0];
    const target = b.units.find(unit => !skillError(b, actor, id, unit)) ?? b.units[1];
    // Choose a successful roll, including self-targeted friendly skills.
    for (let seed = 0; seed < 100; seed++) {
      if (randInt({ rngState: seed }, 0, target.iq + target.level + 24)
        <= Math.floor((actor.iq + actor.level + 5) / 2)) {
        b.rngState = seed;
        break;
      }
    }
    const snapshot = structuredClone(b);
    const command = { kind: 'skill' as const, id: actor.officerId, target: target.officerId, skill: id };
    const result = applyBattle(b, command);
    expect(result.error).toBeNull();
    const events = result.events.filter(event => event.kind === 'skill');
    expect(events).toHaveLength(1);
    const event = events[0];
    if (event.kind !== 'skill') throw Error('missing skill event');
    expect(event.failed).toBe(false);
    expect(new Set(event.deltas.map(delta => delta.id)).size).toBe(event.deltas.length);
    const sk = data.skills.find(skill => skill.id === id)!;
    expect(result.battle.units[0].mp).toBe(actor.mp - sk.ef.useMp);
    if (![22, 30].includes(id)) {
      const scale = (base: number) => [
        Object.values(sk.ef.weather)[b.weather - 1], Object.values(sk.ef.earm)[target.type],
        Object.values(sk.ef.eland)[land(b, target)], Object.values(sk.ef.oland)[land(b, actor)],
      ].reduce((value, factor) => Math.floor(value * factor / 100), base);
      const expected = id === 27 ? Math.min(target.arms, damage(b, actor, target))
        : sk.ef.aim & 1 ? Math.min(capacity(target), target.arms + scale(sk.ef.power)) - target.arms
        : Math.min(target.arms, scale(sk.ef.power));
      expect(event.deltas).toEqual([{ id: target.officerId, amount: expected, heal: !!(sk.ef.aim & 1) }]);
      expect(result.battle.units.find(unit => unit.officerId === target.officerId)!.arms)
        .toBe(target.arms + (sk.ef.aim & 1 ? expected : -expected));
      for (const unit of b.units.filter(unit => unit.officerId !== target.officerId))
        expect(result.battle.units.find(after => after.officerId === unit.officerId)!.arms).toBe(unit.arms);
    }
    const finalArms = new Map(result.battle.units.map(unit => [unit.officerId, unit.arms]));
    for (let frame = 0; frame < 3; frame++)
      expect(playbackArms(b.units, result.events, result.events.length, 1)).toEqual(finalArms);
    expect(applyBattle(result.battle, command).events).toEqual([]);
    expect(applyBattle(result.battle, command).battle).toBe(result.battle);
    expect(b).toEqual(snapshot);
  });

  it('火攻和飞矢各只有一条损兵飘字；火箭的第二条数字明确标为粮草', () => {
    for (const id of [5, 9, 11]) {
      const b = skillFixture(id).battle!, [actor, target] = b.units;
      target.iq = 0;
      const result = applyBattle(b, { kind: 'skill', id: actor.officerId, target: target.officerId, skill: id });
      const event = result.events.find(event => event.kind === 'skill');
      if (event?.kind !== 'skill') throw Error('missing skill event');
      expect(event.failed).toBe(false);
      const visuals = skillVisuals(event);
      expect(visuals.filter(visual => visual.text.startsWith('−'))).toHaveLength(1);
      expect(visuals.filter(visual => visual.text.startsWith('粮草−'))).toHaveLength(id === 11 ? 1 : 0);
    }
  });
});
