import { afterEach, describe, expect, it, vi } from 'vitest';
import { newGame, selectable } from './data';
import { applyCommand } from './strategy';
import { load, MAX_SAVE_BYTES, parseSave, save, serializeSave } from './save';

function storage() {
  const values = new Map<string, string>();
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => values.set(key, value),
  });
  return values;
}
afterEach(() => vi.unstubAllGlobals());

describe('存档文件导入导出', () => {
  it.each(['1', '2', '3', '4'])('时期%s的文件可跨浏览器导入手动档，保留进度且不改自动档', period => {
    storage();
    const game = newGame(period, selectable(period)[0].id, 42);
    game.logs.push({ year: game.year, month: game.month, text: '备份往返验证', details: ['保留日志'] });
    expect(save(game, 0)).toBeNull();
    const imported = parseSave(serializeSave(game));
    expect(imported).toEqual(game);
    expect(imported).not.toBe(game);
    imported.month = imported.month % 12 + 1;
    expect(save(imported, 2)).toBeNull();
    expect(load(2)).toEqual(imported);
    expect(load(0)).toEqual(game);
    // 全新浏览器只需文件即可恢复。
    storage();
    expect(save(parseSave(serializeSave(game)), 1)).toBeNull();
    expect(load(1)).toEqual(game);
  });

  it('保留月内延迟指令与随机数状态', () => {
    const game = newGame('1', 1, 42);
    const city = game.cities.find(c => c.forceId === game.playerForceId)!;
    const officer = game.officers.find(o => o.cityId === city.id && o.forceId === game.playerForceId)!;
    const result = applyCommand(game, { kind: 'search', cityId: city.id, officerId: officer.id });
    expect(result.error).toBeNull();
    expect(result.state.orders.length).toBeGreaterThan(0);
    expect(parseSave(serializeSave(result.state))).toEqual(result.state);
  });

  it('兼容带 BOM 和缺少人口月记录的旧 v2 文件', () => {
    const game = newGame('1', 1, 42);
    for (const city of game.cities) delete city.populationMonth;
    const imported = parseSave('\uFEFF' + JSON.stringify(game));
    expect(imported.cities.every(c => c.populationMonth?.start === c.population)).toBe(true);
  });

  it('拒绝损坏、错误版本、错误字段和战斗文件，不改已有存档', () => {
    const values = storage();
    const game = newGame('1', 1, 42);
    save(game, 1);
    const original = values.get('sgby.v2.1');
    const broken = [null, [], {}, { ...game, version: 1 }, { ...game, phase: 'battle' },
      { ...game, forces: [null] }, { ...game, officers: [null] },
      { ...game, cities: game.cities.map(c => ({ ...c, farming: 'invalid' })) },
      { ...game, forces: game.forces.map(f => ({ ...f, rulerId: -1 })) },
      { ...game, orders: [{ kind: 'bad' }] }];
    for (const value of broken) expect(() => parseSave(JSON.stringify(value))).toThrow();
    expect(() => parseSave('{')).toThrow('无法解析');
    expect(() => parseSave(' '.repeat(MAX_SAVE_BYTES + 1))).toThrow('过大');
    expect(() => serializeSave({ ...game, phase: 'battle' })).toThrow();
    expect(values.get('sgby.v2.1')).toBe(original);
  });

  it('存储不可用时明确返回错误', () => {
    vi.stubGlobal('localStorage', { setItem: () => { throw new Error('quota'); } });
    const game = parseSave(serializeSave(newGame('1', 1, 42)));
    expect(save(game, 1)).toContain('存档失败');
  });
});
