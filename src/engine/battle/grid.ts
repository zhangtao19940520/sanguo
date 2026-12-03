import type { BattleState, BattleUnit, Point } from './types';
import { attackRange, movementBudget, movementCost, terrainAt } from './terrain';

export const WIDTH = 14;
export const HEIGHT = 10;
export const WALL_Y = 2;
export const GATES = [6, 7];
export const distance = (a: Point, b: Point) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
export const isGate = (p: Point) => p.y === WALL_Y && GATES.includes(p.x);
export const isWall = (p: Point) => p.y === WALL_Y && !GATES.includes(p.x);
export const inBounds = (p: Point) => Number.isInteger(p.x) && Number.isInteger(p.y) && p.x >= 0 && p.x < WIDTH && p.y >= 0 && p.y < HEIGHT;
export const key = (p: Point) => `${p.x},${p.y}`;
export const neighbors = (p: Point): Point[] => [
  { x: p.x, y: p.y - 1 }, { x: p.x - 1, y: p.y }, { x: p.x + 1, y: p.y }, { x: p.x, y: p.y + 1 },
].filter((q) => inBounds(q) && !isWall(q));
export const unitAt = (battle: BattleState, p: Point) => battle.units.find((u) => u.troops > 0 && u.x === p.x && u.y === p.y);

/** Dijkstra: movement points account for rivers, forests and cavalry mobility. */
export function reachable(battle: BattleState, unit: BattleUnit, limit = movementBudget(unit)): Point[] {
  const costs = new Map([[key(unit), 0]]);
  const queue = [{ x: unit.x, y: unit.y, cost: 0 }];
  const positions = new Map<string, Point>();
  while (queue.length) {
    queue.sort((a, b) => a.cost - b.cost);
    const at = queue.shift()!;
    if (at.cost !== costs.get(key(at))) continue;
    for (const p of neighbors(at)) {
      if (unitAt(battle, p)) continue;
      const cost = at.cost + movementCost(unit, terrainAt(battle, p));
      if (cost > limit || cost >= (costs.get(key(p)) ?? Infinity)) continue;
      costs.set(key(p), cost); positions.set(key(p), p);
      queue.push({ ...p, cost });
    }
  }
  return [...positions.values()];
}

/** A short clear path is also required for tactics; walls cannot be cast through. */
export function tacticRange(a: Point, b: Point, limit = 3): boolean {
  const visited = new Set([key(a)]);
  let frontier: Point[] = [a];
  for (let i = 0; i <= limit; i++) {
    if (frontier.some((p) => key(p) === key(b))) return true;
    frontier = frontier.flatMap(neighbors).filter((p) => {
      if (visited.has(key(p))) return false;
      visited.add(key(p));
      return true;
    });
  }
  return false;
}

/** Reverse Dijkstra accounts for the cost of entering the next tile. */
export function pathDistances(battle: BattleState, unit: BattleUnit, goals: Point[]): Map<string, number> {
  const result = new Map<string, number>();
  const queue = goals.filter((p) => inBounds(p) && !isWall(p) && (!unitAt(battle, p) || key(p) === key(unit)))
    .map((p) => ({ ...p, cost: 0 }));
  queue.forEach((p) => result.set(key(p), 0));
  while (queue.length) {
    queue.sort((a, b) => a.cost - b.cost);
    const p = queue.shift()!;
    if (p.cost !== result.get(key(p))) continue;
    for (const n of neighbors(p)) {
      if (unitAt(battle, n) && key(n) !== key(unit)) continue;
      const cost = p.cost + movementCost(unit, terrainAt(battle, p));
      if (cost >= (result.get(key(n)) ?? Infinity)) continue;
      result.set(key(n), cost); queue.push({ ...n, cost });
    }
  }
  return result;
}

export function canAttack(attacker: BattleUnit, target: Point): boolean {
  return distance(attacker, target) > 0 && tacticRange(attacker, target, attackRange(attacker));
}
export function firingPositions(unit: BattleUnit, target: Point): Point[] {
  const positions: Point[] = [];
  for (let y = target.y - attackRange(unit); y <= target.y + attackRange(unit); y++) {
    for (let x = target.x - attackRange(unit); x <= target.x + attackRange(unit); x++) {
      const p = { x, y };
      if (inBounds(p) && !isWall(p) && distance(p, target) > 0 && tacticRange(p, target, attackRange(unit))) positions.push(p);
    }
  }
  return positions;
}
