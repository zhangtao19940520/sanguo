import type { ID, UnitType } from '../types';

export type Side = 'attacker' | 'defender';
export interface Point { x: number; y: number }
export interface Encounter {
  attackerIds: ID[];
  attackTroops: number;
  fromCityId: ID;
  targetCityId: ID;
  attackerForceId: ID;
  defenderForceId: ID;
}
export interface BattleUnit extends Point {
  id: string;
  officerId: ID | null;
  name: string;
  side: Side;
  unitType: UnitType;
  leadership: number;
  war: number;
  intelligence: number;
  troops: number;
  initialTroops: number;
  morale: number;
  moraleTurns: number;
  moved: boolean;
  acted: boolean;
  guarding: boolean;
  confused: number;
  cooldown: number;
  duelUsed: boolean;
  captured: boolean;
}
export interface BattleResult {
  winner: Side;
  reason: 'annihilation' | 'gate' | 'timeout' | 'retreat';
}
export interface BattleState {
  encounter: Encounter;
  cityName: string;
  defense: number;
  water: boolean;
  playerSide: Side;
  phase: 'deployment' | 'combat' | 'finished';
  activeSide: Side;
  round: number;
  gateHold: number;
  rngState: number;
  units: BattleUnit[];
  logs: string[];
  result: BattleResult | null;
}
export type BattleAction =
  | { type: 'deploy'; unitId: string; x: number; y: number }
  | { type: 'start' }
  | { type: 'move'; unitId: string; x: number; y: number }
  | { type: 'attack' | 'fire' | 'confuse' | 'duel'; unitId: string; targetId: string }
  | { type: 'wait'; unitId: string }
  | { type: 'endPhase' }
  | { type: 'retreat' };
