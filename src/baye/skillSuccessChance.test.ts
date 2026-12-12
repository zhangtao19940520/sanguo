import { describe, expect, it } from 'vitest';
import { baseSkillChance, skillSuccessChance, formatSkillChance, applyBattle } from './battle';
import { skillFixture } from '../../tests/audit-skills';
import { rand } from '../engine/rng';

describe('计谋成功率预览', () => {
  it.each([[0, 0, 150, 20], [84, 5, 90, 5], [150, 20, 0, 0], [100, 20, 100, 20]])(
    '与全部整数判定结果精确一致：智力/等级 %i/%i 对 %i/%i', (iq, level, targetIq, targetLevel) => {
      const u = { iq, level }, t = { iq: targetIq, level: targetLevel };
      const rolls = Array.from({ length: targetIq + targetLevel + 25 }, (_, index) => index);
      const success = rolls.filter(roll => roll <= Math.floor((iq + level + 5) / 2));
      expect(baseSkillChance(u, t)).toBe(success.length / rolls.length);
    });
  it('预览不耗随机数，与固定种子的实际成功失败判定一致', () => {
    const b = skillFixture(25).battle!, [u, t] = b.units;
    u.iq = t.iq = 90;
    b.weather = 3;
    const snapshot = structuredClone(b);
    for (let seed = 1; seed <= 100; seed++) {
      const state = { rngState: seed };
      const success = rand(state) < baseSkillChance(u, t) - .10;
      skillSuccessChance(u, t, 25, b.weather);
      const result = applyBattle({ ...b, rngState: seed }, { kind: 'skill', id: u.officerId, target: t.officerId, skill: 25 });
      const event = result.events.find(event => event.kind === 'skill');
      expect(event?.kind === 'skill' && !event.failed).toBe(success);
    }
    expect(b).toEqual(snapshot);
  });
  it('天变、谍报无失败判定，百分比最多保留一位小数', () => {
    const unit = { iq: 0, level: 0 };
    expect(skillSuccessChance(unit, unit, 22, 1)).toBe(1);
    expect(skillSuccessChance(unit, unit, 30, 1)).toBe(1);
    expect(formatSkillChance(1)).toBe('100%');
    expect(formatSkillChance(.53846)).toBe('53.8%');
  });
});
