import type { GameState, Scenario } from './types';
import { inferUnitType } from './units';

export function validateScenario(sc: Scenario): string[] {
  const errors: string[] = [];
  const cityIdx = new Map(sc.cities.map((c, i) => [c.name, i]));
  for (const c of sc.cities) {
    for (const n of c.neighbors) {
      if (!cityIdx.has(n)) {
        errors.push(`${c.name} 的邻城 ${n} 不存在`);
      } else if (!sc.cities[cityIdx.get(n)!].neighbors.includes(c.name)) {
        errors.push(`${c.name} 与 ${n} 邻接关系不双向`);
      }
    }
    if (c.force && !sc.forces.some((f) => f.name === c.force)) {
      errors.push(`${c.name} 所属势力 ${c.force} 不存在`);
    }
  }
  const names = new Set<string>();
  for (const o of sc.officers) {
    if (names.has(o.name)) errors.push(`武将重名 ${o.name}`);
    names.add(o.name);
    if (!cityIdx.has(o.city)) errors.push(`武将 ${o.name} 所在城 ${o.city} 不存在`);
  }
  for (const f of sc.forces) {
    const ruler = sc.officers.find((o) => o.name === f.ruler);
    if (!ruler) {
      errors.push(`势力 ${f.name} 君主 ${f.ruler} 不存在`);
      continue;
    }
    if (ruler.status !== 'active') errors.push(`君主 ${f.ruler} 必须为 active`);
    else if (sc.cities[cityIdx.get(ruler.city)!].force !== f.name) {
      errors.push(`君主 ${f.ruler} 不在 ${f.name} 势力城池`);
    }
  }
  return errors;
}

export function newGame(sc: Scenario, playerForceName: string, seed: number): GameState {
  const errors = validateScenario(sc);
  if (errors.length > 0) throw new Error(errors.join('\n'));
  const forceId = new Map(sc.forces.map((f, i) => [f.name, i]));
  const cityId = new Map(sc.cities.map((c, i) => [c.name, i]));
  const cities = sc.cities.map((c, i) => ({
    id: i,
    name: c.name,
    x: c.x,
    y: c.y,
    neighbors: c.neighbors.map((n) => cityId.get(n)!),
    forceId: c.force ? forceId.get(c.force)! : null,
    agriculture: c.agriculture,
    commerce: c.commerce,
    security: c.security,
    defense: c.defense,
    troops: c.troops,
    gold: c.gold,
    food: c.food,
    recruited: false,
  }));
  const forces = sc.forces.map((f, i) => ({ id: i, name: f.name, color: f.color, rulerId: -1 }));
  const officers = sc.officers.map((o, i) => {
    const cid = cityId.get(o.city)!;
    const active = o.status === 'active';
    return {
      id: i,
      name: o.name,
      leadership: o.leadership,
      war: o.war,
      intelligence: o.intelligence,
      politics: o.politics,
      charm: o.charm,
      loyalty: active ? 75 : 50,
      status: o.status,
      forceId: active ? cities[cid].forceId : null,
      cityId: cid,
      acted: false,
      unitType: inferUnitType(o),
      troops: 0,
      birthYear: o.birthYear,
      deathYear: o.deathYear,
    };
  });
  /* 初始均分部曲：城内驻兵平分给在编武将（每人不超过统御上限，余数为预备兵） */
  const byCity = new Map<number, typeof officers>();
  for (const o of officers) {
    if (o.status !== 'active') continue;
    const list = byCity.get(o.cityId) ?? [];
    list.push(o);
    byCity.set(o.cityId, list);
  }
  for (const [cid, list] of byCity) {
    const base = Math.floor(cities[cid].troops / list.length);
    for (const o of list) o.troops = Math.min(base, o.leadership * 150);
  }
  for (const f of sc.forces) {
    forces[forceId.get(f.name)!].rulerId = sc.officers.findIndex((o) => o.name === f.ruler);
  }
  return {
    scenarioId: sc.id,
    year: sc.startYear,
    month: sc.startMonth,
    rngState: seed,
    playerForceId: forceId.get(playerForceName)!,
    cities,
    officers,
    forces,
    logs: [{ year: sc.startYear, month: sc.startMonth, kind: 'system', text: `${sc.name}。${playerForceName}起兵，逐鹿中原。` }],
    over: 'playing',
  };
}
