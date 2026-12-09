import { describe, expect, it } from 'vitest';
import { DEFEAT_DURATION, LEVEL_UP_DURATION, defeatGroup, defeatPose, levelUpPose, shouldPlayBattleEvent } from './battleOutcomeFx';
import type { BattleEvent } from './types';

describe('战败与升级演出', () => {
  it('战败标记在部队退场后仍可读，升级标记在金光消散后仍可读', () => {
    expect(defeatPose(0).figure).toBe(1);
    expect(defeatPose(700 / 900)).toMatchObject({ figure: 0, card: 0, badge: 1 });
    expect(levelUpPose(320 / 1100).sweepAlpha).toBeGreaterThan(0);
    expect(levelUpPose(800 / 1100)).toMatchObject({ glow: 0, sweepAlpha: 0, badge: 1 });
    expect(DEFEAT_DURATION).toBe(1350);
    expect(LEVEL_UP_DURATION).toBe(1650);
  });

  it('跳过普通演出时仍保留战败与升级', () => {
    const events: BattleEvent[] = [
      { kind: 'move', unit: 3, from: { x: 1, y: 1 }, to: { x: 2, y: 1 } },
      { kind: 'exp', unit: 3, amount: 15 },
      { kind: 'defeat', unit: 4 },
      { kind: 'levelup', unit: 3, from: 4, to: 5 },
    ];
    expect(events.filter(event => shouldPlayBattleEvent(event, false)).map(event => event.kind))
      .toEqual(['defeat', 'levelup']);
    expect(events.every(event => shouldPlayBattleEvent(event, true))).toBe(true);
  });

  it('同一招的连续战败共用一段演出，后续升级仍单独播放', () => {
    const events: BattleEvent[] = [
      { kind: 'defeat', unit: 4 },
      { kind: 'defeat', unit: 8 },
      { kind: 'levelup', unit: 3, from: 4, to: 5 },
      { kind: 'defeat', unit: 7 },
    ];
    expect(defeatGroup(events, 0)).toEqual({ units: new Set([4, 8]), next: 2 });
  });
});
