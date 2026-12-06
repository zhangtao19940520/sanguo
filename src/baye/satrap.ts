import type { Game } from './types';

/** 君主在城时兼任；其余在任武将按忠诚、智力、武力依次择优。 */
export function updateSatraps(s: Game) {
  for (const city of s.cities) {
    if (city.forceId === null) {
      city.satrapId = null;
      continue;
    }
    const rulerId = s.forces.find(f => f.id === city.forceId)?.rulerId;
    const officers = s.officers.filter(o => o.status === 'active' &&
      o.cityId === city.id && o.forceId === city.forceId);
    city.satrapId = (officers.find(o => o.id === rulerId) ??
      officers.sort((a, b) => b.devotion - a.devotion || b.iq - a.iq || b.war - a.war)[0])?.id ?? null;
  }
}
