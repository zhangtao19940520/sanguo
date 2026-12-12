import { weatherPower } from './skillWeather';
import { original } from '../data/generated/baye';
import type { Game, Officer, City, Difficulty } from './types';
import { newPopulationMonth } from './population';
import { assignForceColors } from './forceColors';
import { updateSatraps } from './satrap';
import { missingOfficers, newOfficers } from './newOfficers';
export { colors } from './forceColors';
// Gameplay corrections live outside generated resources so regeneration keeps them.
const skills = original.skills.map(skill => {
  if (skill.id === 11) return { ...skill,
    description: '以火箭攻击敌军，并焚烧敌方粮草。',
    ef: { ...skill.ef, power: 1000 } };
  if (skill.id === 24) return { ...skill,
    description: '利用地形设置陷阱，对目标敌军造成伤害。',
    ef: { ...skill.ef, aim: 0, aim_name: '敌方' } };
  if (skill.id === 25) return { ...skill,
    description: '利用天籁之音迷惑目标敌军，使其陷入混乱。',
    ef: { ...skill.ef, aim: 0, aim_name: '敌方' } };
  if (skill.id === 30) return { ...skill,
    description: '侦知敌军粮草与主将身份，情报持续至当日结束。' };
  if (skill.id === 22) return { ...skill, description: '随机切换至另一种天气，直到次日或对方再次改变天气。每方每日限用一次。' };
  return skill;
}).map(skill => ({ ...skill, ef: { ...skill.ef, weather: weatherPower(skill.id) } }));
export const data = { ...original, skills };
export const T = data.constants.tables as Record<string, number[]>;
export const armsNames = ['骑兵', '步兵', '弓兵', '水军', '极兵', '玄兵'];
export const terrainNames = [
  '草地',
  '平原',
  '山地',
  '森林',
  '村庄',
  '城池',
  '营寨',
  '河流',
];
export const weatherNames = ['晴', '阴', '风', '雨', '冰雹'];
export const stateNames = [
  '正常',
  '混乱',
  '禁咒',
  '定身',
  '奇门',
  '遁甲',
  '石阵',
  '潜踪',
  '击溃',
];
export const cityStates = ['正常', '饥荒', '旱灾', '水灾', '暴动'];
export const CITY_RESOURCE_LIMIT = 100000;
export const sat = (n: number, max = 65535) =>
  Math.max(0, Math.min(max, Math.floor(n)));
export const here = (s: Game, c: City, idle = false) =>
  s.officers.filter(
    (o) =>
      o.status === 'active' &&
      o.cityId === c.id &&
      o.forceId === c.forceId &&
      (!idle || !o.acted),
  );
/** 已入城且尚未任职的武将；未登场、俘虏及死亡武将不计入在野人数。 */
export const freeOfficersHere = (s: Game, cityId: number) =>
  s.officers.filter((o) => o.status === 'free' && o.cityId === cityId);
export const capacity = (o: Pick<Officer, 'level' | 'war' | 'iq'>) =>
  Math.min(65534, o.level * 100 + o.war * 10 + o.iq * 10);
export function armsType(o: Officer) {
  let a = o.armsType;
  for (const id of o.equip) {
    const g = data.goods.find((g) => g.id === id);
    if (g?.arm_code)
      a =
        g.arm_code === 1
          ? 3
          : g.arm_code === 2
          ? 5
          : g.arm_code === 3
          ? 4
          : g.arm_code - 4;
  }
  return a;
}
export const ruler = (s: Game, id: number | null) =>
  s.forces.find((f) => f.id === id);
export function addLog(s: Game, text: string) {
  s.logs.push({ year: s.year, month: s.month, text });
}
export function newGame(period: string, forceId: number, seed: number, difficulty: Difficulty = 'normal'): Game {
  const p = data.periods[period as keyof typeof data.periods];
  if (!p) throw Error('剧本不存在');
  const officers: Officer[] = p.persons
    .filter((o) => !o.empty_slot)
    .map((o) => ({
      id: o.id,
      name: o.name,
      forceId: o.belong ? o.belong - 1 : null,
      oldForceId: null,
      cityId: o.in_city_id1 ? o.in_city_id1 - 1 : null,
      status: o.in_city_id1 ? (o.belong ? 'active' : 'free') : 'hidden',
      level: o.level,
      war: o.force,
      iq: o.iq,
      devotion: o.devotion,
      character: o.character,
      experience: o.experience,
      thew: 100,
      armsType: o.arms_type,
      arms: o.belong && o.belong - 1 !== forceId ? 800 : 100,
      equip: o.equip.filter(Boolean),
      birthYear: o.birth_year,
      age: o.age,
      bole: o.bole_person_id1 ? o.bole_person_id1 - 1 : null,
      appearCity: o.appear_city_id1 ? o.appear_city_id1 - 1 : null,
      specialty: o.specialty_skill_id,
      acted: false,
    }));
  officers.push(...newOfficers(p.start_year, seed, data.cities.length));
  officers.push(...missingOfficers(officers, p.start_year, seed, data.cities.length));
  const cities: City[] = data.cities.map((c) => {
    const d = c.periods[period as keyof typeof c.periods];
    return {
      id: c.id - 1,
      name: c.name,
      x: c.map_x,
      y: c.map_y,
      neighbors: c.links_right.neighbors_id1
        .filter(Boolean)
        .map((id) => id - 1),
      forceId: d.belong_king_id1 ? d.belong_king_id1 - 1 : null,
      satrapId: d.satrap_id1 ? d.satrap_id1 - 1 : null,
      farming: d.farming,
      farmingLimit: d.farming_limit,
      commerce: d.commerce,
      commerceLimit: d.commerce_limit,
      devotion: d.people_devotion,
      avoid: d.avoid_calamity,
      population: d.population,
      populationLimit: d.population_limit,
      populationMonth: newPopulationMonth(d.population),
      money: d.money,
      food:
        d.food +
        (d.belong_king_id1 && d.belong_king_id1 - 1 !== forceId ? 1000 : 0),
      reserve: d.mothball_arms,
      state: 0,
      mapId: c.fight_map_index,
      goods: d.tool_ids1.filter(Boolean).map((id) => ({ id, found: false })),
    };
  });
  const leaders = officers.filter((o) => o.forceId === o.id);
  const forceColors = assignForceColors(leaders.map(o => o.name));
  const forces = leaders.map((o, i) => ({
      id: o.id,
      name: o.name + '军',
      rulerId: o.id,
      character: o.character,
      color: forceColors[i],
    }));
  if (!cities.some((c) => c.forceId === forceId)) throw Error('该君主没有城池');
  const s: Game = {
    version: 2,
    difficulty,
    officerLifespan: true,
    period,
    year: p.start_year,
    month: 1,
    rngState: seed,
    playerForceId: forceId,
    officers,
    cities,
    forces,
    orders: [],
    logs: [],
    phase: 'orders',
    cursor: 0,
    battle: null,
    over: 'playing',
    succession: [],
  };
  updateSatraps(s);
  addLog(
    s,
    `${p.period_name} · ${
      officers.find((o) => o.id === forceId)!.name
    }新君登基。`,
  );
  return s;
}
export function selectable(period: string) {
  const p = data.periods[period as keyof typeof data.periods];
  return p.persons.filter(
    (o) =>
      o.is_king &&
      data.cities.some(
        (c) =>
          c.periods[period as keyof typeof c.periods].belong_king_id1 ===
          o.id + 1,
      ),
  );
}
