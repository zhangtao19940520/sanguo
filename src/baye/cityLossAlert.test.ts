import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { here, newGame, ruler } from './data';
import { startBattle } from './battle';
import { postBattle } from './turn';
import { execute } from './strategy';
import { induceChance } from './diplomacy';
import { randInt } from '../engine/rng';
import { OrderReportBar } from './OrderReportBar';
import { queueOrderReports, settledOwnershipReports, skipOrdinaryReports } from './reportQueue';
import type { OrderReport } from './types';

const loss: OrderReport = {
  event: 'cityLost', ownership: { from: '刘备军', to: '曹操军' },
  kind: 'battle', cityId: 6, cityName: '南皮', officerId: 1, officerName: '曹操',
  text: '南皮守城战败，已脱离我方。', tone: 'bad',
};
const ordinary: OrderReport = { ...loss, event: undefined, ownership: undefined, text: '普通回报' };

describe('失城急报', () => {
  it('独立弹窗突出城名、归属和原因，只提供明确确认按钮', () => {
    const html = renderToStaticMarkup(createElement(OrderReportBar, {
      report: loss, index: 1, total: 3, onNext: () => {}, onSkip: () => {},
    }));
    expect(html).toContain('军情急报 · 城池易主');
    expect(html).toContain('<h2>南皮</h2>');
    expect(html).toContain('刘备军');
    expect(html).toContain('曹操军');
    expect(html).toContain(loss.text);
    expect(html).toContain('role="alert"');
    expect(html).toContain('确认失城军情');
    expect(html).not.toContain('跳过其余');
    expect(html).not.toContain('aria-label="关闭"');
    expect(html.match(/<button\b/g)).toHaveLength(1);
  });

  it('多座城池逐条优先提醒，跳过普通消息不能清除失城急报', () => {
    const other = { ...loss, cityId: 7, cityName: '平原' };
    expect(queueOrderReports([ordinary, loss], [ordinary, other]))
      .toEqual([loss, other, ordinary, ordinary]);
    expect(skipOrdinaryReports([ordinary, loss, ordinary, other])).toEqual([loss, other]);
    expect(skipOrdinaryReports([ordinary])).toEqual([]);
  });

  it('AI 劝降造成南皮易主时也有独立急报，明确举国归附的对象', () => {
    const s = newGame('1', 1, 1);
    const cao = s.forces.find(f => f.name === '曹操军')!;
    const old = s.forces.find(f => f.id !== cao.id && f.id !== s.playerForceId)!;
    const actor = s.officers.find(o => o.id === cao.rulerId)!;
    const target = s.officers.find(o => o.id === old.rulerId)!;
    const nanpi = s.cities.find(c => c.name === '南皮')!;
    for (const city of s.cities) city.forceId = cao.id;
    nanpi.forceId = old.id;
    const source = s.cities.find(c => c.id !== nanpi.id)!;
    Object.assign(actor, { cityId: source.id, iq: 100, arms: 30000 });
    Object.assign(target, { cityId: nanpi.id, iq: 60 });
    old.character = 3;
    // 选取确实通过新5%上限的固定随机种子，继续验证成功后的急报。
    s.rngState = Array.from({ length: 1000 }, (_, i) => i + 1).find(seed =>
      randInt({ rngState: seed }, 0, 9999) < induceChance(s, actor, target) * 100)!;
    const order = { kind: 'induce' as const, cityId: source.id, officerId: actor.id,
      targetId: target.id, forceId: cao.id, slot: 0 };
    const control = structuredClone(s);
    const reports: OrderReport[] = [];
    execute(s, order, reports);
    execute(control, order);
    expect(s).toEqual(control);
    expect(s.cities[nanpi.id].forceId).toBe(cao.id);
    const alert = reports.find(r => r.event === 'cityTransferred')!;
    expect(alert).toMatchObject({ cityName: '南皮', ownership: { from: old.name, to: '曹操军' } });
    expect(alert.text).toContain(`${target.name}举国归附`);
    expect(skipOrdinaryReports(reports)).toContain(alert);
  });

  it('同轮发生后续归附时，弹窗显示结算后的最终归属', () => {
    const s = newGame('1', 1, 1);
    const cao = s.forces.find(f => f.name === '曹操军')!;
    s.cities[loss.cityId].forceId = cao.id;
    const initial = { ...loss, ownership: { from: '刘备军', to: '留守武将军' } };
    const [alert] = settledOwnershipReports([initial], s);
    expect(alert.ownership?.to).toBe('曹操军');
    expect(alert.text).toContain('最终归属曹操军');
    expect(initial.ownership.to).toBe('留守武将军');
  });

  it('守城失败产生急报；守住城池不误报，收集消息不改变结算', () => {
    for (const winner of [0, 1] as const) {
      const s = newGame('1', 1, 42);
      const city = s.cities.find(c => c.forceId === s.playerForceId)!;
      const enemy = s.cities.find(c => c.forceId !== null && c.forceId !== s.playerForceId && here(s, c).length)!;
      const attacker = here(s, enemy)[0];
      const b = startBattle(s, {
        kind: 'battle', cityId: enemy.id, targetId: city.id,
        officerId: attacker.id, officerIds: [attacker.id],
        food: 1000, forceId: enemy.forceId!, slot: 170,
      });
      b.result = { winner, reason: winner === 0 ? '守方粮尽' : '攻方主将被击溃' };
      // 保留君主，聚焦正常失城而非继位/灭亡。
      for (const u of b.units) s.officers.find(o => o.id === u.officerId)!.iq = 100;
      const control = structuredClone(s);
      const reports: OrderReport[] = [];
      const from = ruler(s, s.playerForceId)!.name;
      const to = ruler(s, enemy.forceId)!.name;
      postBattle(s, structuredClone(b), reports);
      postBattle(control, structuredClone(b));
      expect(s).toEqual(control);
      const alerts = reports.filter(r => r.event === 'cityLost');
      if (winner === 0) {
        expect(alerts.find(r => r.cityId === city.id)).toMatchObject({
          ownership: { from, to }, tone: 'bad',
        });
        expect(alerts.find(r => r.cityId === city.id)!.text).toContain('守方粮尽');
      } else expect(alerts).toHaveLength(0);
    }
  });
});
