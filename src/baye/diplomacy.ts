import type { Game } from './types';

export const SUBVERT_DEVOTION_LIMIT = 40;

/** 举国归附需要城池、兵力均处于明显劣势；不允许无城势力参与。 */
export function induceStrength(s: Game, force: number, target: number | null) {
  const cities = (id: number | null) => s.cities.filter(c => c.forceId === id).length;
  const troops = (id: number | null) => s.officers.reduce((sum, o) =>
    sum + (o.forceId === id && o.status === 'active' ? o.arms : 0), 0);
  const ownCities = cities(force), enemyCities = cities(target);
  const ownTroops = troops(force), enemyTroops = troops(target);
  return { ownCities, enemyCities, ownTroops, enemyTroops,
    eligible: target !== null && target !== force && enemyCities > 0 &&
      ownCities >= enemyCities * 3 && ownTroops > 0 && ownTroops >= enemyTroops * 2 };
}
