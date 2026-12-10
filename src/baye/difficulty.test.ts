import { describe, expect, it } from 'vitest';
import { CITY_RESOURCE_LIMIT, newGame } from './data';
import { parseSave, serializeSave } from './save';
import { strategyAI } from './turn';
import type { Difficulty } from './types';

describe('电脑难度补给', () => {
  it.each<[Difficulty, number]>([['easy', 100], ['normal', 200], ['hard', 300]])(
    '%s 每月只给电脑城池对应补给', (difficulty, bonus) => {
      const game = newGame('1', 1, 42, difficulty);
      const enemy = game.cities.find(c => c.forceId !== null && c.forceId !== game.playerForceId)!;
      const player = game.cities.find(c => c.forceId === game.playerForceId)!;
      const empty = game.cities.find(c => c.forceId === null)!;
      game.officers.forEach(o => { if (o.cityId === enemy.id) o.cityId = null; });
      Object.assign(enemy, { food: 1000, money: 11000, reserve: 1000 });
      const playerBefore = { ...player }, emptyBefore = { ...empty };
      strategyAI(game);
      expect([enemy.food, enemy.money, enemy.reserve]).toEqual([1000 + bonus, 11000 + bonus, 1000 + bonus]);
      expect([player.food, player.money, player.reserve]).toEqual([playerBefore.food, playerBefore.money, playerBefore.reserve]);
      expect([empty.food, empty.money, empty.reserve]).toEqual([emptyBefore.food, emptyBefore.money, emptyBefore.reserve]);
      expect(parseSave(serializeSave(game)).difficulty).toBe(difficulty);
    },
  );

  it('旧存档默认适中，补给遵守资源上限并保留粮食保底', () => {
    const game = newGame('1', 1, 42);
    delete game.difficulty;
    const loaded = parseSave(JSON.stringify(game));
    const enemy = loaded.cities.find(c => c.forceId !== null && c.forceId !== loaded.playerForceId)!;
    loaded.officers.forEach(o => { if (o.cityId === enemy.id) o.cityId = null; });
    Object.assign(enemy, { food: 0, money: CITY_RESOURCE_LIMIT - 10, reserve: 65530 });
    strategyAI(loaded);
    expect([enemy.food, enemy.money, enemy.reserve]).toEqual([700, CITY_RESOURCE_LIMIT, 65535]);
    expect(() => parseSave(JSON.stringify({ ...game, difficulty: 'invalid' }))).toThrow();
  });
});
