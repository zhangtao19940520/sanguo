import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { rand, randInt } from '../engine/rng';
import { startBattle } from './battle';
import { here, newGame } from './data';
import { OrderReportBar } from './OrderReportBar';
import { oldAgeDeathChance } from './officerDeath';
import { skipOrdinaryReports } from './reportQueue';
import { applyCommand } from './strategy';
import { chooseSuccessor, postBattle, settleMonth } from './turn';
import type { OrderReport } from './types';

describe('武将去世消息', () => {
  it('70岁不会寿终，71岁起每年按对应年龄概率判定', () => {
    expect([70, 71, 76, 81, 86, 91, 96, 99].map(oldAgeDeathChance))
      .toEqual([0, 0.05, 0.10, 0.35, 0.55, 0.75, 0.90, 1]);
    for (const survives of [true, false]) {
      const seed = Array.from({ length: 1000 }, (_, n) => n).find(n =>
        (rand({ rngState: n }) >= 0.05) === survives)!;
      const s = newGame('1', 1, seed);
      const officer = here(s, s.cities.find(c => c.forceId === s.playerForceId)!)[0];
      officer.age = 70;
      s.month = 12;
      const reports: OrderReport[] = [];
      settleMonth(s, undefined, undefined, reports);
      expect(officer.age).toBe(71);
      expect(officer.status).toBe(survives ? 'active' : 'dead');
      expect(reports.some(r => r.event === 'officerDeath' && r.officerId === officer.id)).toBe(!survives);
    }
  });

  it('满99岁的己方君主和在野武将分别发出消息，继位后仍停在正月', () => {
    const s = newGame('4', 0, 42);
    const leader = s.officers.find(o => o.id === s.forces.find(f => f.id === 0)!.rulerId)!;
    const free = s.officers.find(o => o.name === '貂蝉')!;
    leader.age = free.age = 98;
    s.month = 12;
    const reports: OrderReport[] = [];
    settleMonth(s, undefined, undefined, reports);
    const deaths = reports.filter(r => r.event === 'officerDeath');
    expect(deaths.filter(r => r.officerId === leader.id || r.officerId === free.id).map(r => r.officerName))
      .toEqual([leader.name, free.name]);
    expect(skipOrdinaryReports(reports)).toEqual(deaths);
    expect([leader.status, free.status, leader.age]).toEqual(['dead', 'dead', 99]);
    expect(s.phase).toBe('succession');
    const successor = s.succession[0];
    const next = chooseSuccessor(s, successor, reports);
    expect([next.year, next.month, next.phase, next.playerForceId]).toEqual([226, 1, 'orders', successor]);
    expect(reports.filter(r => r.event === 'officerDeath')).toEqual(deaths);
    const html = renderToStaticMarkup(createElement(OrderReportBar, {
      report: deaths.find(r => r.officerId === free.id)!, index: 2, total: deaths.length,
      onNext: () => {}, onSkip: () => {},
    }));
    expect(html).toContain('消息 · 武将去世');
    expect(html).toContain('貂蝉已去世，享年99岁。');
  });

  it('处斩立即发出独立消息，并把死亡写入日志', () => {
    const s = newGame('1', 1, 42);
    const city = s.cities.find(c => c.forceId === s.playerForceId)!;
    const captive = s.officers.find(o => o.name === '张霸天')!;
    Object.assign(captive, { status: 'captive', cityId: city.id });
    const reports: OrderReport[] = [];
    const result = applyCommand(s, { kind: 'kill', cityId: city.id, officerId: captive.id }, reports);
    expect(result.error).toBeNull();
    expect(reports).toHaveLength(1);
    expect(reports[0]).toMatchObject({ event: 'officerDeath', text: '张霸天已被处斩。' });
    expect(result.state.logs.some(log => log.text === reports[0].text)).toBe(true);
  });

  it('战死也发出独立消息', () => {
    const s = newGame('1', 1, 42);
    const from = s.cities.find(c => c.forceId === s.playerForceId)!;
    const to = s.cities.find(c => c.forceId !== null && c.forceId !== s.playerForceId && here(s, c).length)!;
    const defender = here(s, to)[0];
    const attacker = here(s, from)[0];
    for (const city of s.cities) {
      if (city.id !== to.id && city.forceId === to.forceId) city.forceId = null;
    }
    const b = startBattle(s, { kind: 'battle', cityId: from.id, targetId: to.id,
      officerId: attacker.id, officerIds: [attacker.id], forceId: s.playerForceId, food: 100, slot: 170 },
    [defender.id]);
    b.rngState = Array.from({ length: 1000 }, (_, seed) => seed).find(seed =>
      randInt({ rngState: seed }, 0, 99) === 0)!;
    b.result = { winner: 0, reason: '攻方胜利' };
    const reports: OrderReport[] = [];
    postBattle(s, b, reports);
    expect(defender.status).toBe('dead');
    expect(reports).toContainEqual(expect.objectContaining({
      officerId: defender.id, event: 'officerDeath', text: expect.stringContaining('战死'),
    }));
  });
});
