import { describe, expect, it } from 'vitest';
import { capacity, CITY_RESOURCE_LIMIT, newGame } from './data';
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
    expect([enemy.food, enemy.money, enemy.reserve]).toEqual([600, CITY_RESOURCE_LIMIT, 65535]);
    expect(() => parseSave(JSON.stringify({ ...game, difficulty: 'invalid' }))).toThrow();
  });

  it.each<[Difficulty, number, number, number]>([['easy', 100, 300, 1], ['normal', 200, 400, 2], ['hard', 300, 500, 3]])(
    '%s 粮食保底后补给，并优先补兵力比例最低的驻将', (difficulty, bonus, floor, count) => {
      const game = newGame('1', 1, 42, difficulty);
      const city = game.cities.find(c => c.forceId !== null && c.forceId !== game.playerForceId)!;
      game.officers.forEach(o => { o.acted = true; if (o.cityId === city.id) o.cityId = null; });
      const people = game.officers.slice(0, 4);
      people.forEach((o, i) => Object.assign(o, { forceId: city.forceId, cityId: city.id, status: 'active', level: 1, war: 45, iq: 45, arms: (4 - i) * 100 }));
      Object.assign(city, { food: 99, reserve: 10000 });
      const population = city.population;
      strategyAI(game);
      expect(city.food).toBe(floor + bonus);
      expect(city.population).toBe(population);
      people.forEach((o, i) => expect(o.arms).toBe(i >= 4 - count ? capacity(o) : (4 - i) * 100));
      expect(city.reserve + people.reduce((sum, o) => sum + o.arms, 0)).toBe(10000 + bonus + 1000);
    },
  );

  it('预备役不足时只分配现有兵力，且粮食达到 100 时不触发保底', () => {
    const game = newGame('1', 1, 42, 'hard');
    const city = game.cities.find(c => c.forceId !== null && c.forceId !== game.playerForceId)!;
    game.officers.forEach(o => { o.acted = true; if (o.cityId === city.id) o.cityId = null; });
    const people = game.officers.slice(0, 2);
    people.forEach((o, i) => Object.assign(o, { forceId: city.forceId, cityId: city.id, status: 'active', level: 1, war: 45, iq: 45, arms: i * 100 }));
    Object.assign(city, { food: 100, reserve: 0 });
    strategyAI(game);
    expect(city.food).toBe(400);
    expect(people.map(o => o.arms)).toEqual([300, 100]);
    expect(city.reserve).toBe(0);
  });
});
