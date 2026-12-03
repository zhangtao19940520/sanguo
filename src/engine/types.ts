export type ID = number;

export type OfficerStatus = 'active' | 'free' | 'hidden' | 'captive' | 'dead';

export type UnitType = 'infantry' | 'archer' | 'cavalry' | 'navy';

export interface Officer {
  id: ID;
  name: string;
  leadership: number;
  war: number;
  intelligence: number;
  politics: number;
  charm: number;
  loyalty: number;
  status: OfficerStatus;
  forceId: ID | null;
  cityId: ID;
  acted: boolean;
  unitType: UnitType; // 将领兵种（GDD §2A）；旧存档无此字段时各处按步兵兜底
  troops: number; // 部曲：分配给该将统带的城内驻兵（Σ ≤ 城池兵力；出征时整队带走）
  birthYear: number;
  deathYear: number;
}

export interface City {
  id: ID;
  name: string;
  x: number;
  y: number;
  neighbors: ID[];
  forceId: ID | null;
  agriculture: number;
  commerce: number;
  security: number;
  defense: number;
  troops: number;
  gold: number;
  food: number;
  recruited: boolean; // 本月是否已征兵（每城每月限 1 次）
}

export interface Force {
  id: ID;
  name: string;
  rulerId: ID;
  color: string;
}

export type LogKind = 'battle' | 'event' | 'tax' | 'system';

export interface LogEntry {
  year: number;
  month: number;
  kind: LogKind;
  text: string;
}

export type GameOver = 'playing' | 'win' | 'lose';

/** 本次实际入库的收入，按结算时的城池归属统计。 */
export interface IncomeReport {
  kind: 'tax' | 'harvest';
  year: number;
  month: number;
  cities: { cityId: ID; name: string; amount: number }[];
  total: number;
}

export interface GameState {
  scenarioId: string;
  year: number;
  month: number;
  rngState: number;
  playerForceId: ID;
  cities: City[];
  officers: Officer[];
  forces: Force[];
  logs: LogEntry[];
  over: GameOver;
}

export interface ScenarioOfficer {
  name: string;
  leadership: number;
  war: number;
  intelligence: number;
  politics: number;
  charm: number;
  birthYear: number;
  deathYear: number;
  city: string;
  status: OfficerStatus;
}

export interface ScenarioCity {
  name: string;
  x: number;
  y: number;
  neighbors: string[];
  force?: string;
  agriculture: number;
  commerce: number;
  security: number;
  defense: number;
  troops: number;
  gold: number;
  food: number;
}

export interface ScenarioForce {
  name: string;
  ruler: string;
  color: string;
}

export interface Scenario {
  id: string;
  name: string;
  startYear: number;
  startMonth: number;
  forces: ScenarioForce[];
  cities: ScenarioCity[];
  officers: ScenarioOfficer[];
}
