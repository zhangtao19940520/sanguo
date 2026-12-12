export type Status = 'active' | 'free' | 'hidden' | 'captive' | 'dead';
export interface Officer {
  id: number;
  name: string;
  forceId: number | null;
  oldForceId: number | null;
  cityId: number | null;
  status: Status;
  level: number;
  war: number;
  iq: number;
  devotion: number;
  character: number;
  experience: number;
  thew: number;
  armsType: number;
  arms: number;
  equip: number[];
  birthYear: number;
  age: number;
  bole: number | null;
  appearCity: number | null;
  specialty: number;
  acted: boolean;
}
export interface City {
  id: number;
  name: string;
  x: number;
  y: number;
  neighbors: number[];
  forceId: number | null;
  satrapId: number | null;
  farming: number;
  farmingLimit: number;
  commerce: number;
  commerceLimit: number;
  devotion: number;
  avoid: number;
  population: number;
  populationLimit: number;
  /** Optional only for compatibility with saves made before population rules. */
  populationMonth?: PopulationMonth;
  money: number;
  food: number;
  reserve: number;
  state: number;
  mapId: number;
  goods: { id: number; found: boolean }[];
}
export interface PopulationMonth {
  start: number;
  recruited: number;
  inspectGains: number;
  arrivals: number;
}
export interface Force {
  id: number;
  name: string;
  rulerId: number;
  character: number;
  color: string;
}
export type OrderKind =
  | 'assart'
  | 'business'
  | 'search'
  | 'govern'
  | 'inspect'
  | 'surrender'
  | 'kill'
  | 'banish'
  | 'reward'
  | 'confiscate'
  | 'trade'
  | 'treat'
  | 'transport'
  | 'move'
  | 'alienate'
  | 'canvass'
  | 'subvert'
  | 'induce'
  | 'recon'
  | 'recruit'
  | 'allocate'
  | 'plunder'
  | 'battle';
export interface Command {
  kind: OrderKind;
  cityId: number;
  officerId: number;
  targetId?: number;
  amount?: number;
  money?: number;
  food?: number;
  arms?: number;
  goodsId?: number;
  officerIds?: number[];
  sell?: boolean;
}
export interface Order extends Command {
  forceId: number;
  slot: number;
  remainingMonths?: number;
}
export type CorpsPolicy = 'balanced' | 'devotion' | 'prevention' | 'farming' | 'commerce' | 'population';
export type DefenseMode = 'manual' | 'auto';
export interface Corps {
  id: number;
  commanderId: number | null;
  policy: CorpsPolicy;
  defense: DefenseMode;
  cities: { id: number; defense?: DefenseMode }[];
}
export interface Log {
  details?: string[];
  year: number;
  month: number;
  text: string;
}
export type Difficulty = 'easy' | 'normal' | 'hard';
export interface Game {
  version: 2;
  difficulty?: Difficulty;
  officerLifespan?: true;
  successionAfterMonth?: true;
  /** 每对势力最近一次劝降；缺省以兼容旧档。month 为 year * 12 + month。 */
  induceAttempts?: { forceId: number; targetForceId: number; month: number; failed: boolean }[];
  corps?: Corps[];
  period: string;
  year: number;
  month: number;
  rngState: number;
  playerForceId: number;
  officers: Officer[];
  cities: City[];
  forces: Force[];
  orders: Order[];
  logs: Log[];
  phase: 'orders' | 'execution' | 'battle' | 'succession';
  cursor: number;
  battle: Battle | null;
  over: 'playing' | 'win' | 'lose';
  succession: number[];
}
export interface Unit {
  officerId: number;
  side: 0 | 1;
  x: number;
  y: number;
  arms: number;
  initialArms: number;
  war: number;
  iq: number;
  level: number;
  experience: number;
  type: number;
  mp: number;
  maxMp: number;
  hp: number;
  move: number;
  state: number;
  acted: boolean;
  origin: { x: number; y: number } | null;
  name: string;
  specialty: number;
  ruler: boolean;
}
export interface Battle {
  cityId: number;
  fromCityId: number;
  attackerForceId: number;
  defenderForceId: number | null;
  playerSide: 0 | 1;
  units: Unit[];
  mapId: number;
  day: number;
  weather: number;
  weatherChangeDay?: Partial<Record<0 | 1, number>>;
  food: [number, number];
  rngState: number;
  result: { winner: 0 | 1; reason: string } | null;
  logs: string[];
  intelligence: boolean;
}
export type BattleCommand =
  | { kind: 'move'; id: number; x: number; y: number }
  | { kind: 'undo'; id: number }
  | { kind: 'wait'; id: number }
  | { kind: 'attack' | 'skill'; id: number; target?: number; skill?: number }
  | { kind: 'end' }
  | { kind: 'retreat' };
/* 月初收税收粮：settleMonth 的瞬态收集器出参，纯表现层，不入存档。 */
export interface IncomeEntry {
  cityId: number;
  cityName: string;
  tax: number;
  grain: number;
}
/* 月初灾难：settleMonth 的瞬态收集器出参，纯表现层，不入存档。 */
export interface DisasterEntry {
  cityId: number;
  cityName: string;
  state: number;
  text: string;
}
/* 月末延迟指令结果回报：execute 的瞬态收集器出参，纯表现层，不入存档、不影响数值与 RNG。 */
export interface OrderReport {
  event?: 'forceEliminated' | 'officerDebut' | 'officerServiceDebut' | 'officerDeath' | 'cityLost' | 'cityTransferred';
  ownership?: { from: string; to: string };
  officerId: number;
  officerName: string;
  kind: OrderKind;
  cityId: number;
  cityName: string;
  text: string;
  tone: 'good' | 'bad' | 'info';
}
/* 战斗演出事件：applyBattle 的瞬态返回值，纯表现层，不入存档、不影响数值与 RNG。 */
export type BattleEvent =
  | {
      kind: 'attack';
      actor: number;
      target: number;
      damage: number;
      killed: boolean;
      actorType: number;
      targetType: number;
      targetLand: number;
    }
  | {
      kind: 'skill';
      actor: number;
      skill: number;
      target?: number;
      stateChanges?: { id: number; from: number; to: number }[];
      foodLoss?: { side: number; amount: number };
      weather?: number;
      intelligence?: boolean;
      failed: boolean;
      deltas: { id: number; amount: number; heal: boolean }[];
    }
  | { kind: 'levelup'; unit: number; from: number; to: number }
  | { kind: 'defeat'; unit: number }
  /* 原版仅玩家方行动后弹「获得经验：N」（player_turn.c:332-337），敌方不产出。 */
  | { kind: 'exp'; unit: number; amount: number }
  | {
      kind: 'move';
      unit: number;
      from: { x: number; y: number };
      to: { x: number; y: number };
    };
