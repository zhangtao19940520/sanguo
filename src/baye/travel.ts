import type { Game } from './types';

/** 城池连接图上的最短距离；每经过一段相邻连接需要一个月。 */
export function cityTravelMonths(s: Game, from: number, to: number): number | null {
  if (!s.cities[from] || !s.cities[to] || from === to) return null;
  const distances = new Map([[from, 0]]);
  const queue = [from];
  for (const id of queue) {
    const months = distances.get(id)! + 1;
    for (const next of s.cities[id].neighbors) {
      if (!s.cities[next] || distances.has(next)) continue;
      if (next === to) return months;
      distances.set(next, months);
      queue.push(next);
    }
  }
  return null;
}
