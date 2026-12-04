import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { BattleCommanders } from './BattleCommanders';
import type { Battle, Unit } from './types';

const units = [
  { officerId: 1, side: 0, name: '关羽', arms: 4567, state: 0, ruler: false },
  { officerId: 2, side: 0, name: '刘备', arms: 3000, state: 0, ruler: true },
  { officerId: 3, side: 1, name: '张辽', arms: 6789, state: 0, ruler: false },
  { officerId: 4, side: 1, name: '曹操', arms: 4000, state: 0, ruler: true },
] as Unit[];
const render = (playerSide: 0 | 1, intelligence: boolean, troops = units) => renderToStaticMarkup(createElement(BattleCommanders, {
  battle: { playerSide, intelligence, units: troops, food: [12345, 54321] } as Battle,
  shownArms: unit => unit.arms,
  onLocate: () => {},
}));

describe('战场顶部主将情报', () => {
  it.each([0, 1] as const)('玩家位于第 %i 方时，未谍报不泄露敌方身份、头像或兵力', side => {
    const html = render(side, false);
    const own = units.find(unit => unit.side === side)!;
    const enemy = units.find(unit => unit.side !== side)!;
    expect(html).toContain(own.name);
    expect(html).toContain(encodeURIComponent(own.name));
    expect(html).toContain('身份未明');
    expect(html).toContain('需君主谍报');
    expect(html).not.toContain(enemy.name);
    expect(html).not.toContain(encodeURIComponent(enemy.name));
    expect(html).not.toContain(enemy.arms.toLocaleString());
  });

  it('谍报后显示出战主将，而非自动选择君主；情报清除后重新隐藏', () => {
    const html = render(0, true);
    expect(html).toContain('张辽');
    expect(html).toContain('10,789');
    expect(html).not.toContain('曹操');
    expect(html).not.toContain('刘备');
    expect(render(0, false)).not.toContain('张辽');
  });

  it('兵力显示我方全部存活部队的总和，粮草和主将集中在同一组', () => {
    const html = render(0, false);
    expect(html).toContain('7,567');
    expect(html).toContain('12,345');
    expect(html).not.toContain('54,321');
    expect(html).not.toContain('10,789');
    expect(html).toContain('我军战况');
    expect(render(0, false, units.map(unit => unit.officerId === 2 ? { ...unit, state: 8 } : unit))).toContain('4,567');
  });

  it('主将被击溃后不将下一位将领误标为主将', () => {
    const html = render(0, true, units.map(unit => unit.officerId === 1 ? { ...unit, state: 8, arms: 0 } : unit));
    expect(html).toContain('关羽');
    expect(html).toContain('已溃败');
    expect(html).not.toContain('刘备');
    expect(render(0, false, [])).toContain('暂无主将');
  });
});
