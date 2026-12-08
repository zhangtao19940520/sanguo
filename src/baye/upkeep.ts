import { here } from './data';
import type { City, Game } from './types';

export const OFFICER_MONTHLY_SALARY = 5;

/** 城内本势力在任武将（含君主、已行动武将）领取工资。 */
export function cityMonthlyUpkeep(state: Game, city: City) {
  if (city.forceId === null) return { money: 0, food: 0 };
  const officers = here(state, city);
  return {
    money: officers.length * OFFICER_MONTHLY_SALARY,
    food: Math.floor((city.reserve + officers.reduce((sum, o) => sum + o.arms, 0)) / 50),
  };
}
