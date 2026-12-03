import { describe, expect, it, vi } from 'vitest';
import { skillFixture } from '../../tests/audit-skills';
import { applyBattle, attackRangeCells } from './battle';
import { playbackArms, troopChanges } from './battlePresentation';
import { drawStage, type FxAssets } from './battleFx';
import type { BattleEvent } from './types';

describe('战斗兵力反馈', () => {
  it.each([0, 1, 2, 3, 4, 5])('兵种 %i 的播放、跳过与即时结算兵力一致，击溃不扣成负数', (type) => {
    for (const targetArms of [700, 1]) {
      const b = skillFixture(27).battle!;
      const [actor, target] = b.units;
      actor.type = type;
      actor.state = 0;
      actor.acted = false;
      const cell = attackRangeCells(actor).find(cell =>
        !b.units.some(unit => unit.officerId !== target.officerId && unit.x === cell.x && unit.y === cell.y))!;
      Object.assign(target, cell, { type: 1, arms: targetArms });
      const snapshot = structuredClone(b);
      const result = applyBattle(b, { kind: 'attack', id: actor.officerId, target: target.officerId });
      expect(result.error).toBeNull();
      const hit = result.events.find(event => event.kind === 'attack')!;
      expect(hit.kind).toBe('attack');
      if (hit.kind !== 'attack') throw Error('missing attack');
      expect(hit.damage).toBeLessThanOrEqual(targetArms);
      const immediate = new Map(result.battle.units.map(unit => [unit.officerId, unit.arms]));
      expect(playbackArms(b.units, result.events, 0, .599).get(target.officerId)).toBe(targetArms);
      expect(playbackArms(b.units, result.events, 0, .6)).toEqual(immediate);
      expect(playbackArms(b.units, result.events, result.events.length, 1)).toEqual(immediate);
      // Both UI paths commit this same result; replay is read-only even on repeats.
      expect(playbackArms(b.units, result.events, 0, 1)).toEqual(immediate);
      expect(b).toEqual(snapshot);
      expect(immediate.get(actor.officerId)).toBe(actor.arms);
    }
  });
  it('普攻命中时扣显示兵力，与最终结算一致，且不改行动前局面', () => {
    const b = skillFixture(27).battle!;
    const [actor, target] = b.units;
    actor.type = target.type = 1;
    target.x = actor.x + 1;
    target.y = actor.y;
    const before = target.arms;
    const result = applyBattle(b, { kind: 'attack', id: actor.officerId, target: target.officerId });
    expect(result.error).toBeNull();
    expect(result.events[0].kind).toBe('attack');
    expect(playbackArms(b.units, result.events, 0, 0.59).get(target.officerId)).toBe(before);
    expect(playbackArms(b.units, result.events, 0, 0.6).get(target.officerId))
      .toBe(result.battle.units.find(unit => unit.officerId === target.officerId)!.arms);
    expect(target.arms).toBe(before);
    // 即时结算也消费同一事件中的损兵数字。
    expect(troopChanges(result.events[0])[0].amount).toBe(before - result.battle.units[1].arms);
  });

  it('逐个累积连续攻击和计谋的损兵/回血，失败计谋不扣兵', () => {
    const b = skillFixture(27).battle!;
    const target = b.units[1];
    const events: BattleEvent[] = [
      { kind: 'skill', actor: b.units[0].officerId, skill: 27, failed: false,
        deltas: [{ id: target.officerId, amount: 100, heal: false }] },
      { kind: 'skill', actor: b.units[0].officerId, skill: 1, failed: false,
        deltas: [{ id: target.officerId, amount: 40, heal: true }] },
      { kind: 'skill', actor: b.units[0].officerId, skill: 1, failed: true,
        deltas: [{ id: target.officerId, amount: 999, heal: false }] },
    ];
    expect(playbackArms(b.units, events, 0, 0.34).get(target.officerId)).toBe(target.arms);
    expect(playbackArms(b.units, events, 1, 0).get(target.officerId)).toBe(target.arms - 100);
    expect(playbackArms(b.units, events, 1, 0.35).get(target.officerId)).toBe(target.arms - 60);
    expect(playbackArms(b.units, events, events.length, 1).get(target.officerId)).toBe(target.arms - 60);
    expect(troopChanges(events[2])).toEqual([]);
  });

  it('损兵数字绘制在攻击演出框内部', () => {
    const fillText = vi.fn();
    const ctx = new Proxy({ fillText }, { get: (target, key) => key in target
      ? target[key as keyof typeof target] : vi.fn() }) as unknown as CanvasRenderingContext2D;
    const fx: FxAssets = { box: { w: 130, h: 64 }, images: { '020': [] }, sequences: {} };
    drawStage(ctx, fx, '020', [{ frame: 0, x: 0, y: 0 }], 0.8, ['攻方', '守方'], 123);
    const [, x, y] = fillText.mock.calls.find(call => call[0] === '−123')!;
    expect(x).toBeGreaterThan((768 - 390) / 2);
    expect(x).toBeLessThan((768 + 390) / 2);
    expect(y).toBeGreaterThan((768 - 192) / 2);
    expect(y).toBeLessThan((768 + 192) / 2);
  });
});
