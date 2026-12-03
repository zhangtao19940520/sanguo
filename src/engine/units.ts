import type { Officer, UnitType } from './types';
import { officerUnitTypes } from '../data/officerUnitTypes';

/* 兵种克制系统（GDD §2A）。
   三角：步克弓、弓克骑、骑克步；水兵仅在水城战场对非水兵 ×1.4（一期地图无水路行军的诚实简化）。 */

/* 水城战场：沿江/沿海 12 城【占位，可按地图再校】 */
export const WATER_CITIES = new Set(['下邳', '寿春', '北海', '襄阳', '江陵', '江夏', '柴桑', '吴', '会稽', '建安', '南海', '交趾']);

/* 克制乘区：克制 ×1.3，被克 ×0.8，无关 1.0 */
const TRIANGLE: Record<string, number> = {
  'infantry>archer': 1.3,
  'archer>cavalry': 1.3,
  'cavalry>infantry': 1.3,
  'archer>infantry': 0.8,
  'cavalry>archer': 0.8,
  'infantry>cavalry': 0.8,
};

export function counterMultiplier(atk: UnitType, def: UnitType, waterBattle: boolean): number {
  if (waterBattle && atk === 'navy') return def === 'navy' ? 1.0 : 1.4;
  return TRIANGLE[`${atk}>${def}`] ?? 1.0;
}

/* 兵种归属：优先 RO11 适性查表；表外/随机武将按五维启发式兜底（武≥85 骑，智≥85 或 政≥80 弓，否则步） */
export function inferUnitType(o: Pick<Officer, 'name' | 'war' | 'intelligence' | 'politics'>): UnitType {
  const t = officerUnitTypes[o.name];
  if (t) return t;
  if (o.war >= 85) return 'cavalry';
  if (o.intelligence >= 85 || o.politics >= 80) return 'archer';
  return 'infantry';
}

/* 部队主兵种：参战将的兵种多数派；平票按 步>弓>骑>水；无将默认步兵 */
export function dominantUnitType(officers: Array<Pick<Officer, 'unitType'>>): UnitType {
  if (officers.length === 0) return 'infantry';
  const counts: Record<UnitType, number> = { infantry: 0, archer: 0, cavalry: 0, navy: 0 };
  for (const o of officers) counts[o.unitType ?? 'infantry'] += 1;
  const order: UnitType[] = ['infantry', 'archer', 'cavalry', 'navy'];
  let best: UnitType = 'infantry';
  for (const t of order) {
    if (counts[t] > counts[best]) best = t;
  }
  return best;
}

/* 部队平均克制乘区（混编时逐将取均值；旧存档 unitType 缺失按步兵） */
export function avgCounterMultiplier(
  attackers: Array<Pick<Officer, 'unitType'>>,
  defType: UnitType,
  waterBattle: boolean,
): number {
  if (attackers.length === 0) return 1;
  let sum = 0;
  for (const a of attackers) sum += counterMultiplier(a.unitType ?? 'infantry', defType, waterBattle);
  return sum / attackers.length;
}
