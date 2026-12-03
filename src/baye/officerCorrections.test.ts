import legacyOfficers from './fixtures/legacyOfficers.json';
import { describe, expect, it } from 'vitest';
import { officerCorrections } from '../data/officerCorrections';
import { data, freeOfficersHere, newGame, selectable } from './data';
import { parseSave, serializeSave, validGame } from './save';
import { execute } from './strategy';

const raw: Record<string, Record<string, { birth_year: number; age: number; appear_city_id1: number }>> = legacyOfficers;

describe('定点修正原始武将配置', () => {
  it.each(officerCorrections)('$period/$name：正常开局出现，重复于禁仅保留原有正常记录', fix => {
    const s = newGame(fix.period, selectable(fix.period)[0].id, 42);
    expect(validGame(s)).toBe(true);
    if ('duplicateOf' in fix) {
      expect(s.officers.filter(o => o.name === fix.name)).toHaveLength(1);
      expect(s.officers.find(o => o.id === fix.duplicateOf)?.status).toBe('active');
      expect(s.officers.find(o => o.id === fix.id)).toBeUndefined();
    } else {
      const o = s.officers.find(o => o.id === fix.id)!;
      expect(o.status).toBe('free');
      expect(o.birthYear).toBe(fix.birthYear);
      expect(o.age).toBe(s.year - fix.birthYear);
      expect(o.cityId).toBe(fix.cityId1 - 1);
      expect(freeOfficersHere(s, o.cityId!)).toContain(o);
      expect(data.cities[fix.cityId1 - 1].periods[fix.period].person_ids0).toContain(fix.id);
    }
  });

  it('所有剧本均没有不可登场的隐藏武将，伯乐与装备等引用仍有效', () => {
    for (const period of ['1', '2', '3', '4']) {
      const s = newGame(period, selectable(period)[0].id, 42);
      expect(validGame(s)).toBe(true);
      expect(s.officers.filter(o => o.status === 'hidden').every(o => o.birthYear > 0 && o.birthYear + 16 > s.year)).toBe(true);
    }
  });

  it('8名补全武将均能由合适的搜索者招揽，包括有伯乐限制的诸葛亮和通宵虫', () => {
    for (const fix of officerCorrections) {
      if ('duplicateOf' in fix) continue;
      const s = newGame(fix.period, selectable(fix.period)[0].id, 42);
      const target = s.officers.find(o => o.id === fix.id)!;
      const searcher = target.bole !== null ? s.officers.find(o => o.id === target.bole)! : s.officers.find(o => o.status === 'active')!;
      expect(searcher.status).toBe('active');
      const city = s.cities[target.cityId!];
      searcher.cityId = city.id;
      city.forceId = searcher.forceId;
      s.playerForceId = searcher.forceId!;
      // 搜索者已掌握该城；排除随机选中其他在野者的干扰。
      for (const o of freeOfficersHere(s, city.id)) if (o.id !== target.id) o.cityId = city.id === 0 ? 1 : 0;
      let joined = false;
      for (let seed = 1; seed <= 2000 && !joined; seed++) {
        const attempt = structuredClone(s);
        attempt.rngState = seed;
        execute(attempt, { kind: 'search', cityId: city.id, officerId: searcher.id, forceId: searcher.forceId!, slot: 0 });
        const result = attempt.officers.find(o => o.id === target.id)!;
        joined = result.status === 'active' && result.forceId === searcher.forceId;
      }
      expect(joined, fix.name).toBe(true);
    }
  });
});

describe('旧存档登场数据迁移', () => {
  it.each(['2', '4'])('剧本%s兼容旧文件和旧ID，保留正常进度、RNG，且不会重复迁移', period => {
    const s = newGame(period, selectable(period)[0].id, 42);
    for (const fix of officerCorrections.filter(f => f.period === period)) {
      const original = raw[period][String(fix.id)];
      let o = s.officers.find(o => o.id === fix.id);
      if (!o && 'duplicateOf' in fix) {
        o = { ...structuredClone(s.officers.find(o => o.id === fix.duplicateOf)!), id: fix.id };
        s.officers.push(o);
      }
      Object.assign(o!, { status: 'hidden', cityId: null, forceId: null, birthYear: original.birth_year,
        age: original.age, appearCity: original.appear_city_id1 ? original.appear_city_id1 - 1 : null });
    }
    s.year += 2;
    const affected = new Set(officerCorrections.filter(f => f.period === period).map(f => Number(f.id)));
    const unaffected = s.officers.filter(o => !affected.has(o.id));
    const next = parseSave(serializeSave(s));
    expect(validGame(next)).toBe(true);
    expect(next.rngState).toBe(s.rngState);
    expect(next.year).toBe(s.year);
    expect(next.officers.filter(o => !affected.has(o.id))).toEqual(unaffected);
    for (const fix of officerCorrections.filter(f => f.period === period)) {
      const o = next.officers.find(o => o.id === fix.id)!;
      expect(o.status).toBe('duplicateOf' in fix ? 'dead' : 'free');
      if (!('duplicateOf' in fix)) expect(o.age).toBe(s.year - fix.birthYear);
    }
    expect(parseSave(serializeSave(next))).toEqual(next);
  });

  it.each(['active', 'free', 'captive', 'dead'] as const)('不重置旧档中已经%s的武将', status => {
    const s = newGame('2', 1, 42);
    const o = s.officers.find(o => o.name === '诸葛亮')!;
    o.status = status;
    o.cityId = 0;
    o.age = 30;
    o.forceId = status === 'active' ? s.playerForceId : null;
    expect(parseSave(serializeSave(s))).toEqual(s);
  });
});
