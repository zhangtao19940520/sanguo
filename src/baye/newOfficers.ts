import { randInt } from '../engine/rng';
import { original } from '../data/generated/baye';
import type { Officer } from './types';

const MAX_DEBUT_AGE = 70;

// IDs above the original 200 slots remain stable across scenarios and saves.
const additions = [
  { id: 200, name: '貂蝉', war: 26, iq: 81, armsType: 2, cityId: 15, birthYear: 176 },
  { id: 201, name: '大乔', war: 11, iq: 72, armsType: 3, cityId: 28, birthYear: 177 },
  { id: 202, name: '小乔', war: 12, iq: 73, armsType: 3, cityId: 28, birthYear: 178 },
  { id: 203, name: '黄月英', war: 31, iq: 88, armsType: 2, cityId: 26, birthYear: 186 },
  { id: 204, name: '甄氏', war: 4, iq: 71, armsType: 3, cityId: 11, birthYear: 182 },
  { id: 205, name: '马云禄', war: 88, iq: 53, armsType: 0, cityId: 0, birthYear: 183 },
  { id: 206, name: '张霸天', war: 99, iq: 99, armsType: 2, cityId: null, birthYear: 193 },
] as const;

// Keep original scenario IDs and reserve a separate range for missing officers.
const catalog = new Map<string, (typeof original.periods)['1']['persons']>();
for (const period of Object.values(original.periods)) {
  for (const person of period.persons) {
    if (person.empty_slot) continue;
    const records = catalog.get(person.name) ?? [];
    records.push(person);
    catalog.set(person.name, records);
  }
}

export function missingOfficers(officers: Officer[], year: number, seed: number, cityCount: number): Officer[] {
  const present = new Set(officers.map(o => o.name));
  const placementRng = { rngState: seed };
  const missing: Officer[] = [];
  let id = 207;
  for (const [name, records] of catalog) {
    const officerId = id++;
    if (present.has(name)) continue;
    const source = records.find(record => record.birth_year > 0) ?? records[0];
    const age = year - source.birth_year;
    if (age > MAX_DEBUT_AGE) continue;
    const cityId1 = records.find(record => record.appear_city_id1)?.appear_city_id1
      ?? records.find(record => record.in_city_id1)?.in_city_id1;
    const appearCity = cityId1 ? cityId1 - 1 : randInt(placementRng, 0, cityCount - 1);
    const appeared = age >= 16;
    missing.push({
      id: officerId, name, war: source.force, iq: source.iq, armsType: source.arms_type,
      birthYear: source.birth_year, age: Math.max(0, age), appearCity,
      cityId: appeared ? appearCity : null, status: appeared ? 'free' : 'hidden',
      forceId: null, oldForceId: null, level: source.level, devotion: source.devotion,
      character: source.character, experience: source.experience, thew: 100,
      arms: 100, equip: [], bole: null, specialty: source.specialty_skill_id, acted: false,
    });
  }
  return missing;
}

export function newOfficers(year: number, seed: number, cityCount: number): Officer[] {
  // A separate seeded draw makes the opening city reproducible without advancing
  // the game's subsequent random sequence.
  const placementRng = { rngState: seed };
  return additions.filter(spec => year - spec.birthYear <= MAX_DEBUT_AGE).map(({ cityId, ...spec }) => {
    const appearCity = cityId ?? randInt(placementRng, 0, cityCount - 1);
    const appeared = spec.birthYear + 16 <= year;
    return {
      ...spec, forceId: null, oldForceId: null,
      cityId: appeared ? appearCity : null, appearCity,
      status: appeared ? 'free' : 'hidden',
      level: 1, devotion: 100, character: 4, experience: 0, thew: 100,
      arms: 100, equip: [], age: Math.max(0, year - spec.birthYear),
      bole: null, specialty: 0, acted: false,
    };
  });
}
