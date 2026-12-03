import { describe, expect, it } from 'vitest';
import { data, newGame, selectable } from './data';
import { assignForceColors } from './forceColors';

describe('势力配色', () => {
  it.each(Object.keys(data.periods))('剧本 %s 所有势力旗色不重复，选君预览与开局一致', period => {
    const scenario = data.periods[period as keyof typeof data.periods];
    const leaders = scenario.persons.filter(o => !o.empty_slot && o.belong === o.id + 1);
    const preview = assignForceColors(leaders.map(o => o.name));
    const game = newGame(period, selectable(period)[0].id, 42);
    expect(new Set(preview).size).toBe(leaders.length);
    expect(game.forces.map(f => f.color)).toEqual(preview);
  });

  it('曹刘孙各系与继任者在不同剧本中保留识别色', () => {
    const a = assignForceColors(['董卓', '曹操', '刘备', '孙坚', '袁绍']);
    const b = assignForceColors(['孙权', '孟获', '刘禅', '曹丕']);
    expect(a[1]).toBe(b[3]);
    expect(a[2]).toBe(b[2]);
    expect(a[3]).toBe(b[0]);
    expect(new Set([a[1], a[2], a[3]]).size).toBe(3);
  });
});
