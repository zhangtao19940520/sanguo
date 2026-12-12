import { describe, expect, it } from 'vitest';
import { skillFixture } from '../../tests/audit-skills';
import { applyBattle, bestBattleSkill, skillError, skillSuccessChance } from './battle';
import { data } from './data';
import { skillWeather } from './skillWeather';

describe('战斗天气', () => {
  it('全部计谋的五种天气配置与可用性、威力一致', () => {
    for (const { id, ef } of data.skills) {
      expect(Object.values(ef.weather)).toHaveLength(5);
      Object.values(ef.weather).forEach((power, index) => {
        const effect = skillWeather(id, index + 1);
        expect(effect.power).toBe(power);
        expect(Math.abs(effect.points)).toBeLessThanOrEqual(15);
        if (power) expect(power >= 70 && power <= 130).toBe(true);
      });
    }
  });

  it('烈火和海啸在各自优势天气增强，普通计谋限于5%到95%，禁用时为零', () => {
    const u = { iq: 100, level: 10 }, t = { iq: 80, level: 10 };
    expect(skillSuccessChance(u, t, 18, 3)).toBeCloseTo(58 / 115 + .15);
    expect(skillSuccessChance(u, t, 19, 4)).toBeCloseTo(58 / 115 + .15);
    expect(skillSuccessChance(u, t, 18, 4)).toBe(0);
    expect(skillWeather(18, 3).power).toBe(130);
    expect(skillWeather(19, 4).power).toBe(130);
    const weak = { iq: 0, level: 0 };
    expect(skillSuccessChance(weak, u, 9, 3)).toBe(.05);
    expect(skillSuccessChance(u, weak, 18, 3)).toBe(.95);
  });

  it('天变必定换天，同一方当日共享次数，次日恢复', () => {
    const b = skillFixture(22).battle!, u = b.units[0];
    for (let weather = 1; weather <= 5; weather++) {
      const { battle, error } = applyBattle({ ...b, weather }, { kind: 'skill', id: u.officerId, skill: 22 });
      expect(error).toBeNull();
      expect(battle.weather).not.toBe(weather);
      const other = { ...u, officerId: 999 };
      expect(skillError(battle, other, 22)).toBe('今日已天变');
      expect(skillError(battle, { ...other, side: 1 }, 22)).toBeNull();
      expect(skillError({ ...battle, day: battle.day + 1 }, other, 22)).toBeNull();
    }
  });

  it('同一弓兵在阴天选箭雨，大风选烈火，雨天避开火计，评估不耗随机数', () => {
    const b = skillFixture(18).battle!, u = b.units[0];
    u.type = 2;
    const seed = b.rngState;
    for (const [weather, expected] of [[2, 10], [3, 18], [4, 10]]) {
      b.weather = weather;
      expect(bestBattleSkill(b, u)?.id).toBe(expected);
    }
    expect(b.rngState).toBe(seed);
  });
});
