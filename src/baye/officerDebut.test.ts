import { describe, expect, it } from 'vitest';
import { data, here, newGame } from './data';
import { settleMonth } from './turn';
import type { OrderReport } from './types';

describe('武将登场与 C 原版 PersonUpDatadate 一致', () => {
  it.each(['徐荣', '雷薄', '孙策', '孙权', '侯选', '孙乾'])(
    '%s 登场时保留归属并成为在仕武将', (name) => {
      const s = newGame('1', 4, 42);
      const o = s.officers.find(o => o.name === name)!;
      const forceId = o.forceId;
      const devotion = o.devotion;
      expect(o.status).toBe('hidden');
      expect(forceId).not.toBeNull();
      s.year = o.birthYear + 15;
      s.month = 12;
      const reports: OrderReport[] = [];
      settleMonth(s, undefined, undefined, reports);
      expect(o.status).toBe('active');
      expect(o.forceId).toBe(forceId);
      expect(o.devotion).toBe(devotion);
      expect(o.cityId).toBe(o.appearCity);
      expect(o.age).toBe(16);
      expect(here(s, { ...s.cities[o.cityId!], forceId })).toContain(o);
      const report = reports.find(r => r.officerId === o.id)!;
      expect(report.event).toBe('officerServiceDebut');
      expect(report.cityId).toBe(o.cityId);
      expect(report.text).toContain(s.forces.find(f => f.id === forceId)!.name);
      expect(report.text).toContain('无需搜索招揽');
      expect(report.tone).toBe(forceId === s.playerForceId ? 'good' : 'info');
    },
  );

  it('诸葛亮只在197年1月以在野身份进入襄阳，保留刘备伯乐条件', () => {
    const s = newGame('1', 13, 42);
    const o = s.officers.find(o => o.name === '诸葛亮')!;
    const bole = o.bole;
    s.year = 196;
    s.month = 11;
    settleMonth(s);
    expect(o.status).toBe('hidden');
    settleMonth(s);
    expect([s.year, s.month]).toEqual([197, 1]);
    expect(o.status).toBe('free');
    expect(o.forceId).toBeNull();
    expect(s.cities[o.cityId!].name).toBe('襄阳');
    expect(o.bole).toBe(bole);
    expect(s.officers.find(p => p.id === bole)?.name).toBe('刘备');
  });

  it('未指定城市时在38城中随机登场，后续跨年不重复登场或重置年龄', () => {
    const s = newGame('1', 1, 42);
    const o = s.officers.find(o => o.name === '杨修')!;
    expect(o.appearCity).toBeNull();
    s.month = 12;
    settleMonth(s);
    expect(o.status).toBe('free');
    expect(s.cities.some(c => c.id === o.cityId)).toBe(true);
    const cityId = o.cityId;
    s.month = 12;
    settleMonth(s);
    expect(o.cityId).toBe(cityId);
    expect(o.age).toBe(17);
    expect(s.logs.filter(l => l.text.startsWith('杨修于'))).toHaveLength(1);
  });

  it.each(['2', '4'])('剧本%s修复后不再存在错过年份或出生年未配置的未登场武将', period => {
    const s = newGame(period, data.periods[period as '2' | '4'].persons.find(o => o.is_king)!.id, 42);
    const past = s.officers.filter(o => o.status === 'hidden' && o.birthYear + 16 <= s.year);
    expect(past).toHaveLength(0);
    expect(s.officers.filter(o => o.status === 'hidden').every(o => o.birthYear > 0)).toBe(true);
  });
});
