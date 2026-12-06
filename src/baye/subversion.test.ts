import { describe, expect, it } from 'vitest';
import { newGame } from './data';
import { endMonth } from './turn';
import type { OrderReport } from './types';

function fixture() {
  const s = newGame('1', 1, 26);
  const nanpi = s.cities.find(c => c.name === '南皮')!;
  const remote = s.cities.find(c => c.name === '长沙')!;
  const capital = s.cities.find(c => c.forceId === s.playerForceId && c.id !== nanpi.id)!;
  const enemy = s.forces.find(f => f.id !== s.playerForceId)!;
  const actor = s.officers.find(o => o.id === enemy.rulerId)!;
  const target = s.officers.find(o => o.status === 'active' &&
    !s.forces.some(f => f.rulerId === o.id))!;
  // 除远处一城外全部属于玩家；南皮所有邻城均已占领。
  for (const c of s.cities) c.forceId = s.playerForceId;
  for (const o of s.officers) {
    o.acted = true;
    if (o.status === 'active') {
      o.forceId = s.playerForceId;
      o.cityId = capital.id;
    }
  }
  remote.forceId = enemy.id;
  Object.assign(actor, { forceId: enemy.id, cityId: remote.id, acted: false, iq: 100 });
  Object.assign(target, { cityId: nanpi.id, acted: false, iq: 60, devotion: 0, character: 3 });
  nanpi.satrapId = target.id;
  return { s, nanpi, remote, actor, target };
}

describe('腹地城池被策反', () => {
  it('真实 AI 可远程策反南皮太守，失城必须明确报告原因和新归属', () => {
    const { s, nanpi, remote, actor, target } = fixture();
    expect(remote.neighbors).not.toContain(nanpi.id);
    expect(nanpi.neighbors.every(id => s.cities[id].forceId === s.playerForceId)).toBe(true);
    const reports: OrderReport[] = [];
    const result = endMonth(s, reports);
    const owner = result.cities[nanpi.id].forceId;
    expect(owner).not.toBe(result.playerForceId);
    expect(owner).not.toBe(remote.forceId);
    expect(result.forces.find(f => f.id === owner)?.rulerId).toBe(target.id);
    expect(result.battle).toBeNull();
    const report = reports.find(r => r.kind === 'subvert')!;
    expect(report).toMatchObject({ event: 'cityLost', cityId: nanpi.id, cityName: '南皮', tone: 'bad',
      ownership: { to: target.name + '军' } });
    expect(report.text).toContain(actor.name);
    expect(report.text).toContain(`南皮太守${target.name}`);
    expect(report.text).toContain('携城及驻军自立');
    expect(report.text).toContain(`南皮已脱离我方，归属${target.name}军`);
    expect(result.logs.some(l => l.text === report.text)).toBe(true);
    // 收集报告不能改变结算结果或随机序列。
    expect(result).toEqual(endMonth(s));
  });

  it('忠诚100的太守不会被策反，也不产生失城报告', () => {
    const { s, nanpi, target } = fixture();
    target.devotion = 100;
    const reports: OrderReport[] = [];
    const result = endMonth(s, reports);
    expect(result.cities[nanpi.id].forceId).toBe(result.playerForceId);
    expect(reports.filter(r => r.kind === 'subvert')).toHaveLength(0);
  });
});
