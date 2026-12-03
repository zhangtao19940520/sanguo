import type { BattleState, BattleUnit, Point } from './types';

export type Terrain = 'plain' | 'road' | 'forest' | 'hill' | 'water' | 'bridge' | 'city' | 'wall' | 'gate';
export const TERRAIN_INFO: Record<Terrain, { name: string; description: string }> = {
  plain: { name: '草地', description: '开阔地面，适合骑兵机动。' },
  road: { name: '官道', description: '通往城门的主道，移动消耗 1 点。' },
  forest: { name: '树林', description: '受击伤害降低 15%；步军消耗 2 点移动，骑兵消耗 3 点。' },
  hill: { name: '丘陵', description: '受击伤害降低 15%；步军消耗 2 点移动，骑兵消耗 3 点。' },
  water: { name: '河流', description: '水兵消耗 1 点移动；其他兵种消耗 3 点，造成伤害降低 20%。' },
  bridge: { name: '木桥', description: '跨越护城河的通道，移动消耗 1 点。' },
  city: { name: '城内', description: '城内守军受到城防保护。' },
  wall: { name: '城墙', description: '不能通行，也不能隔墙攻击或施计。' },
  gate: { name: '城门', description: '攻方独占城门并守过两轮敌军反攻，即可破城。' },
};

/** The logical terrain matches the illustrated map's fixed 14 × 10 composition. */
export function terrainAt(_battle: Pick<BattleState, 'cityName'>, p: Point): Terrain {
  if (p.y < 2) return 'city';
  if (p.y === 2) return p.x === 6 || p.x === 7 ? 'gate' : 'wall';
  if (p.y === 3) return p.x === 6 || p.x === 7 ? 'bridge' : 'water';
  if (p.x >= 12 && p.y >= 4 && p.y <= 7) return 'water';
  if (p.x <= 1 && p.y >= 6 && p.y <= 7) return 'hill';
  if ((p.x <= 3 && p.y >= 5 && p.y <= 7) || (p.x === 11 && p.y >= 6 && p.y <= 7)) return 'forest';
  if (p.x === 6 || p.x === 7) return 'road';
  return 'plain';
}
export const movementBudget = (u: Pick<BattleUnit, 'unitType'>) => u.unitType === 'cavalry' ? 4 : 3;
export const attackRange = (u: Pick<BattleUnit, 'unitType'>) => u.unitType === 'archer' ? 2 : 1;
export function movementCost(u: Pick<BattleUnit, 'unitType'>, terrain: Terrain): number {
  if (terrain === 'wall') return Infinity;
  if (terrain === 'water') return u.unitType === 'navy' ? 1 : 3;
  if (terrain === 'forest' || terrain === 'hill') return u.unitType === 'cavalry' ? 3 : 2;
  return 1;
}
export function terrainDamage(b: BattleState, attacker: BattleUnit, defender: BattleUnit): number {
  const from = terrainAt(b, attacker), to = terrainAt(b, defender);
  const cover = to === 'forest' || to === 'hill' ? 0.85 : 1;
  const footing = from === 'water' && attacker.unitType !== 'navy' ? 0.8 : 1;
  return cover * footing;
}
