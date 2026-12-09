import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { CityInfo } from './App';
import { OrderReportBar } from './OrderReportBar';
import { freeOfficersHere, newGame } from './data';
import { resume, settleMonth } from './turn';
import type { OrderReport } from './types';

describe('城市详情在野人数', () => {
  it.each([['南皮', 4], ['平原', 3]] as const)('%s显示%d名已登场在野武将', (name, count) => {
    const s = newGame('1', 13, 42);
    const city = s.cities.find(c => c.name === name)!;
    expect(freeOfficersHere(s, city.id)).toHaveLength(count);
    const html = renderToStaticMarkup(createElement(CityInfo, {
      state: s, cityId: city.id, onClose: () => {}, onCommand: () => {},
    }));
    expect(html).toContain(`在野武将 <b>${count}</b>`);
  });

  it('登场后人数增加，招揽或成为俘虏后人数减少，不计其他城市或未登场者', () => {
    const s = newGame('1', 13, 42);
    const city = s.cities.find(c => c.name === '南皮')!;
    const hidden = s.officers.find(o => o.name === '袁熙')!;
    expect(hidden.cityId).toBeNull();
    s.year = 191;
    s.month = 12;
    settleMonth(s);
    expect(freeOfficersHere(s, city.id)).toHaveLength(5);
    hidden.status = 'active';
    hidden.forceId = city.forceId;
    expect(freeOfficersHere(s, city.id)).toHaveLength(4);
    const free = freeOfficersHere(s, city.id)[0];
    free.status = 'captive';
    expect(freeOfficersHere(s, city.id)).toHaveLength(3);
  });
});

describe('月初武将登场回报', () => {
  it('同时回报在野和直接在仕武将，分清身份并包含实际城市', () => {
    const s = newGame('1', 13, 42);
    s.month = 12;
    s.phase = 'execution';
    const reports: OrderReport[] = [];
    resume(s, reports);
    expect([s.year, s.month, s.phase]).toEqual([191, 1, 'orders']);
    const debuts = reports.filter(r => r.event === 'officerDebut');
    expect(debuts.map(r => r.officerName).sort()).toEqual(['刘晔', '周瑜', '李恢', '杨修', '蒋干', '魏延'].sort());
    for (const report of debuts) {
      const o = s.officers.find(o => o.id === report.officerId)!;
      expect(o.status).toBe('free');
      expect(report.cityId).toBe(o.cityId);
      expect(report.cityName).toBe(s.cities[o.cityId!].name);
      expect(report.text).toContain(`${o.name}于${report.cityName}登场`);
      expect(report.text).toContain('搜索');
    }
    expect(s.officers.find(o => o.name === '孙策')?.status).toBe('active');
    expect(reports.filter(r => r.event === 'officerServiceDebut').map(r => r.officerName)).toEqual(['孙策']);
  });

  it('仅收集消息，不改变结算结果、日志或随机数，也不重复提示', () => {
    const s = newGame('1', 13, 42);
    s.month = 12;
    const control = structuredClone(s);
    const reports: OrderReport[] = [];
    settleMonth(s, [], [], reports);
    settleMonth(control);
    expect(s).toEqual(control);
    expect(reports.filter(r => r.event === 'officerDebut')).toHaveLength(6);
    expect(reports.filter(r => r.event === 'officerServiceDebut')).toHaveLength(1);
    const later: OrderReport[] = [];
    settleMonth(s, [], [], later);
    expect(later).toHaveLength(0);
  });

  it('在己方城市登场采用好消息提示，敌方及空城登场也可获知', () => {
    const s = newGame('1', 13, 42);
    const city = s.cities.find(c => c.name === '平原')!;
    s.year = 202;
    s.month = 12;
    const reports: OrderReport[] = [];
    settleMonth(s, [], [], reports);
    const report = reports.find(r => r.officerName === '关平')!;
    expect(report.cityId).toBe(city.id);
    expect(report.tone).toBe('good');
  });

  it('登场消息以月初标题显示，不误标为搜索得将', () => {
    const html = renderToStaticMarkup(createElement(OrderReportBar, {
      report: {
        event: 'officerDebut', kind: 'search', officerId: 1, officerName: '关平',
        cityId: 5, cityName: '平原', text: '关平于平原登场，现为在野武将，可派人搜索寻访。', tone: 'good',
      },
      index: 1, total: 1, onNext: () => {}, onSkip: () => {},
    }));
    expect(html).toContain('月初 · 在野武将登场');
    expect(html).toContain('is-debut');
    expect(html).toContain('关平于平原登场');
    expect(html).not.toContain('月末回报');
    expect(html).toContain('阅毕');
  });

  it('自己的孙权即使在他势力城中登场，也提示归属孙坚军并采用好消息样式', () => {
    const s = newGame('1', 4, 42);
    s.year = 197;
    s.month = 12;
    const officer = s.officers.find(o => o.name === '孙权')!;
    s.cities[officer.appearCity!].forceId = 1;
    const reports: OrderReport[] = [];
    settleMonth(s, [], [], reports);
    const report = reports.find(r => r.officerId === officer.id)!;
    expect(report.event).toBe('officerServiceDebut');
    expect(report.tone).toBe('good');
    expect(report.text).toContain('孙坚军');
    expect(report.text).toContain('无需搜索招揽');
    const html = renderToStaticMarkup(createElement(OrderReportBar, {
      report, index: 1, total: 1, onNext: () => {}, onSkip: () => {},
    }));
    expect(html).toContain('月初 · 在仕武将登场');
    expect(html).toContain('is-debut');
    expect(html).not.toContain('在野武将');
  });
});
