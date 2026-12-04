import { afterEach, describe, expect, it, vi } from 'vitest';
import { newGame, selectable } from './data';
import { applyCommand } from './strategy';
import { chooseSuccessor, finishBattle, inherit } from './turn';
import { startBattle } from './battle';
import { here } from './data';
import { load, loadResume, MAX_SAVE_BYTES, parseSave, save, serializeSave } from './save';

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


describe('战败存档保护', () => {
  it('守城失败后仍可保存读取，最后一城失守时保留战前自动档和所有手动档', () => {
    const values = storage();
    const game = newGame('1', 0, 42);
    const city = game.cities.find(c => c.forceId === 0)!;
    const from = game.cities.find(c => c.forceId !== null && c.forceId !== 0 && here(game, c).length)!;
    const attacker = here(game, from)[0];
    const order = { kind: 'battle' as const, cityId: from.id, targetId: city.id, officerId: attacker.id, forceId: from.forceId!, slot: 0, food: 1000 };
    save(game);
    for (const slot of [1, 2, 3]) save(game, slot);
    const original = new Map(values);
    game.battle = startBattle(game, order);
    game.phase = 'battle';
    game.battle.result = { winner: 0, reason: '守城失败' };
    let finished = finishBattle(game);
    if (finished.phase === 'succession') finished = chooseSuccessor(finished, finished.succession[0]);
    expect(finished.cities[city.id].forceId).toBe(from.forceId);
    expect(save(finished)).toBeNull();
    expect(load(0)).not.toBeNull();
    // 通过真实战斗结算触发最后一城失守。
    const lastStand = structuredClone(game);
    for (const other of lastStand.cities) if (other.id !== city.id && other.forceId === 0) other.forceId = from.forceId;
    const lost = finishBattle(lastStand);
    expect(lost.over).toBe('lose');
    expect(save(lost)).not.toBeNull(); // 月末执行态禁止覆盖。
    expect(save({ ...lost, phase: 'orders' })).toBeNull();
    expect(load(0)?.over).toBe('playing');
    for (const slot of [1, 2, 3]) expect(values.get('sgby.v2.' + slot)).toBe(original.get('sgby.v2.' + slot));
  });

  it('无效进度不会覆盖已有档位，自动档损坏可恢复上一份备份', () => {
    const values = storage();
    const game = newGame('1', 1, 42);
    save(game);
    save(game, 1);
    const original = values.get('sgby.v2.1');
    const next = structuredClone(game);
    next.month++;
    expect(save(next)).toBeNull();
    expect(save({ ...next, cities: [] }, 1)).toContain('存档失败');
    expect(values.get('sgby.v2.1')).toBe(original);
    values.set('sgby.v2.0', '{');
    expect(load(0)).toEqual(game);
    values.delete('sgby.v2.0.backup');
    expect(loadResume()).toEqual(game);
    values.delete('sgby.v2.1');
    save(next, 3);
    expect(loadResume()).toEqual(next);
  });

  it('旧君主转投后继位不会制造重复势力编号，兼容修复同君主重复记录的旧档', () => {
    storage();
    const game = newGame('1', 1, 42);
    const oldRuler = game.officers.find(o => o.id === 0)!;
    oldRuler.forceId = game.playerForceId;
    inherit(game, oldRuler.id);
    expect(new Set(game.forces.map(f => f.id)).size).toBe(game.forces.length);
    expect(game.forces.find(f => f.id === game.playerForceId)?.rulerId).toBe(oldRuler.id);
    expect(save(game)).toBeNull();
    expect(load(0)).toEqual(game);
    game.forces.push({ ...game.forces[0] });
    expect(parseSave(JSON.stringify(game)).forces).toHaveLength(game.forces.length - 1);
    game.forces[game.forces.length - 1].rulerId = 2;
    expect(() => parseSave(JSON.stringify(game))).toThrow('存档无效');
  });
});
