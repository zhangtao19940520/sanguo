import { describe, expect, it, vi } from 'vitest';
import { drawFloats } from './battleFx';
import { skillFeedbackFloats } from './battleSkillFx';
import { playbackArms, SKILL_HIT_PROGRESS } from './battlePresentation';
import type { BattleEvent, Unit } from './types';

const event: Extract<BattleEvent, { kind: 'skill' }> = {
  kind: 'skill', actor: 1, target: 2, skill: 5, failed: false,
  deltas: [{ id: 2, amount: 120, heal: false }],
};

describe('计谋单次命中反馈', () => {
  it('命中时同步扣兵并产生一条明确的损兵提示，后续播放不再扣兵', () => {
    const units = [{ officerId: 2, arms: 700 }] as Unit[];
    const cues = skillFeedbackFloats(event, () => ({ x: 100, y: 100 }));
    expect(cues).toHaveLength(1);
    expect(cues[0]).toMatchObject({ text: '损兵 120', motion: 'settle', life: 850 });
    expect(playbackArms(units, [event], 0, SKILL_HIT_PROGRESS - .01).get(2)).toBe(700);
    for (const progress of [SKILL_HIT_PROGRESS, .6, .99, 1])
      expect(playbackArms(units, [event], 0, progress).get(2)).toBe(580);
    expect(playbackArms(units, [event], 1, 1).get(2)).toBe(580);
    expect(units[0].arms).toBe(700);
  });

  it('提示只轻微上移并淡出，不作整格上飘；消失后不重新绘制', () => {
    const fillText = vi.fn();
    const ctx = new Proxy({ fillText, measureText: () => ({ width: 42 }) }, {
      get: (target, key) => key in target ? target[key as keyof typeof target] : vi.fn(),
    }) as unknown as CanvasRenderingContext2D;
    const cue = { ...skillFeedbackFloats(event, () => ({ x: 100, y: 100 }))[0], born: 0 };
    const alphas: number[] = [];
    for (const time of [0, 200, 400, 700, 849]) {
      drawFloats(ctx, [cue], time);
      alphas.push(ctx.globalAlpha);
    }
    const ys = fillText.mock.calls.map(call => call[2] as number);
    expect(Math.max(...ys) - Math.min(...ys)).toBeLessThanOrEqual(3);
    expect(alphas[0]).toBe(1);
    expect(alphas.at(-1)).toBeLessThan(.01);
    drawFloats(ctx, [cue], 850);
    drawFloats(ctx, [cue], 1200);
    expect(fillText).toHaveBeenCalledTimes(5);
  });

  it('群体目标各自显示结果，附带状态和粮损另起一行，失败不冒出扣兵提示', () => {
    const cues = skillFeedbackFloats({ ...event,
      deltas: [...event.deltas, { id: 3, amount: 60, heal: false }],
      stateChanges: [{ id: 2, from: 0, to: 1 }], foodLoss: { side: 1, amount: 100 },
    }, id => ({ x: id * 100, y: 100 }));
    expect(cues.filter(cue => cue.text.startsWith('损兵'))).toHaveLength(2);
    expect(cues[0].y).toBe(cues[1].y);
    expect(cues[2].y).toBe(cues[0].y + 12);
    expect(cues[3].text).toBe('粮草−100');
    expect(cues[3].y).toBe(cues[0].y + 24);
    expect(skillFeedbackFloats({ ...event, failed: true }, () => ({ x: 0, y: 0 })))
      .toMatchObject([{ text: '未奏效' }]);
    expect(skillFeedbackFloats({ ...event, deltas: [{ id: 2, amount: 60, heal: true }] }, () => ({ x: 0, y: 0 })))
      .toMatchObject([{ text: '恢复 60' }]);
  });
});
