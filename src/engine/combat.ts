import type { City, GameState, ID, Officer, UnitType } from './types';
import { chance, rand, randInt } from './rng';
import { succeedRuler } from './turn';
import { WATER_CITIES, avgCounterMultiplier, dominantUnitType } from './units';

/* R6 战死：参战武将基础阵亡率；败方君主阵亡率（阵亡即触发继承） */
export const DEATH_RATE = 0.001;
export const RULER_LOSING_DEATH_RATE = 0.05;

export function log(state: GameState, kind: 'battle' | 'event' | 'tax' | 'system', text: string) {
  state.logs.push({ year: state.year, month: state.month, kind, text });
}

function avgTop(officers: Officer[], key: 'leadership' | 'war' | 'intelligence', fallback: number): number {
  if (officers.length === 0) return fallback;
  const vals = officers.map((o) => o[key]).sort((a, b) => b - a).slice(0, 4);
  return vals.reduce((a, b) => a + b, 0) / vals.length;
}

function fleeTarget(state: GameState, officer: Officer, fromCity: City): ID | null {
  const options = fromCity.neighbors.filter((id) => state.cities[id].forceId === officer.forceId);
  if (options.length === 0) return null;
  return options[randInt(state, 0, options.length - 1)];
}

export function resolveCombat(
  state: GameState,
  attackers: Officer[],
  attackTroops: number,
  fromCity: City,
  target: City,
): void {
  const atkNames = attackers.map((o) => o.name).join('、');
  const defenders = state.officers
    .filter((o) => o.status === 'active' && o.forceId === target.forceId && o.cityId === target.id)
    .sort((a, b) => b.leadership - a.leadership)
    .slice(0, 4);

  if (target.forceId === null || target.troops <= 0) {
    log(state, 'battle', `${atkNames}率军进驻空城${target.name}。`);
    if (target.forceId !== null) {
      settleCombat(state, attackers, fromCity, target, { attackerWins: true, atk: attackTroops, def: 0, bloodless: true });
    } else {
      occupy(state, attackers, attackTroops, target, attackers[0].forceId!);
      reconcileTroops(state, target);
    }
    return;
  }

  const defForceName = target.forceId !== null ? state.forces[target.forceId].name : '贼';
  log(state, 'battle', `${atkNames}率${attackTroops}兵攻打${defForceName}军据守的${target.name}（守军${target.troops}）。`);

  const startAtk = attackTroops;
  const startDef = target.troops;
  let atk = startAtk;
  let def = startDef;
  const defReduction = Math.min(0.5, target.defense / 200);
  const atkLead = avgTop(attackers, 'leadership', 50);
  const defLead = avgTop(defenders, 'leadership', 40);
  const atkInt = Math.max(...attackers.map((o) => o.intelligence));
  const defInt = defenders.length > 0 ? Math.max(...defenders.map((o) => o.intelligence)) : 30;
  const atkMul = atkInt - defInt >= 20 ? 1.2 : 1;
  const defMul = defInt - atkInt >= 20 ? 1.15 : 1.05;

  /* 兵种克制（GDD §2A）：水城战场水兵加成；三角克制混编取均值；旧存档 unitType 缺失按步兵 */
  const waterBattle = WATER_CITIES.has(target.name);
  const defType = dominantUnitType(defenders);
  const atkType = dominantUnitType(attackers);
  const atkUnitMul = avgCounterMultiplier(attackers, defType, waterBattle);
  const defUnitMul = avgCounterMultiplier(defenders, atkType, waterBattle);
  if (atkUnitMul !== 1 || defUnitMul !== 1) {
    const label: Record<UnitType, string> = { infantry: '步军', archer: '弓手', cavalry: '骑军', navy: '水军' };
    log(
      state,
      'battle',
      `兵种相克：${label[atkType]}遇${label[defType]}${waterBattle ? '（水城战场）' : ''}，攻方×${atkUnitMul.toFixed(2)} / 守方×${defUnitMul.toFixed(2)}。`,
    );
  }

  let round = 0;
  let attackerWins = false;
  while (atk > 0 && def > 0 && round < 8) {
    round += 1;
    const defLoss = Math.round(atk * (atkLead / 100) * 0.06 * (0.85 + rand(state) * 0.3) * atkMul * (1 - defReduction) * atkUnitMul);
    const atkLoss = Math.round(def * (defLead / 100) * 0.06 * (0.85 + rand(state) * 0.3) * defMul * defUnitMul);
    def = Math.max(0, def - defLoss);
    atk = Math.max(0, atk - atkLoss);
    log(state, 'battle', `第${round}回合：攻方损${atkLoss}，守方损${defLoss}（攻${atk} / 守${def}）。`);
    if (def <= startDef * 0.2) break;
    if (atk <= startAtk * 0.25) break;
  }
  attackerWins = def <= 0 || (def <= startDef * 0.2 && atk > startAtk * 0.25);

  settleCombat(state, attackers, fromCity, target, { attackerWins, atk, def });
}

export interface CombatOutcome {
  attackerWins: boolean;
  atk: number;
  def: number;
  capturedIds?: ID[];
  bloodless?: boolean;
}

/** 手操与自动共用战后处置；归属在阵亡/继承前固定。 */
export function settleCombat(state: GameState, attackers: Officer[], fromCity: City, target: City, outcome: CombatOutcome) {
  const { attackerWins, atk, def } = outcome;
  const atkForce = state.forces[attackers[0].forceId!];
  const defForceId = target.forceId;
  const defenders = state.officers.filter((o) => o.status === 'active' && o.forceId === defForceId && o.cityId === target.id);
  for (const a of attackers) a.acted = true;
  for (const id of outcome.capturedIds ?? []) {
    const o = state.officers[id];
    if (!o || o.status !== 'active') continue;
    const wasAttacker = attackers.some((a) => a.id === id);
    const formerForce = o.forceId!;
    o.status = 'captive';
    o.forceId = wasAttacker ? defForceId : atkForce.id;
    o.cityId = wasAttacker ? target.id : fromCity.id;
    o.troops = 0;
    o.loyalty = Math.max(10, o.loyalty - 30);
    log(state, 'battle', `${o.name}阵前被擒。`);
    if (state.forces[formerForce].rulerId === o.id) succeedRuler(state, formerForce);
  }
  /* R6 战死判定先于俘获/逃亡：阵亡者不参与后续处置（死人不当被俘或逃跑） */
  const rollDeaths = (participants: Officer[], sideLost: boolean) => {
    for (const o of participants) {
      if (o.forceId === null || o.status !== 'active') continue;
      const isRuler = state.forces[o.forceId].rulerId === o.id;
      const p = isRuler && sideLost ? RULER_LOSING_DEATH_RATE : DEATH_RATE;
      if (chance(state, p)) {
        o.status = 'dead';
        o.troops = 0;
        log(state, 'battle', `${o.name}战死沙场！`);
        if (isRuler) succeedRuler(state, o.forceId);
      }
    }
  };
  if (!outcome.bloodless) {
    rollDeaths(attackers, !attackerWins);
    rollDeaths(defenders.slice().sort((a, b) => b.leadership - a.leadership).slice(0, 4), attackerWins);
  }
  const atkSurvivors = attackers.filter((o) => o.status === 'active' && o.forceId === atkForce.id);
  const defSurvivors = defenders.filter((o) => o.status === 'active' && o.forceId === defForceId);

  if (attackerWins) {
    log(state, 'battle', `${target.name}城破！${atkForce.name}军占领${target.name}，余兵${atk}。`);
    for (const d of defSurvivors) {
      const captureP = 0.45 - d.war * 0.002;
      if (chance(state, captureP)) {
        d.status = 'captive';
        d.forceId = atkForce.id;
        d.cityId = target.id;
        d.troops = 0;
        d.loyalty = Math.max(10, d.loyalty - 30);
        log(state, 'battle', `${d.name}被俘虏。`);
      } else {
        const to = fleeTarget(state, d, target);
        d.troops = 0; // 部曲溃散归城
        if (to === null) {
          d.status = 'free';
          d.forceId = null;
          log(state, 'battle', `${d.name}逃亡下野。`);
        } else {
          d.cityId = to;
          log(state, 'battle', `${d.name}逃往${state.cities[to].name}。`);
        }
      }
    }
    if (!outcome.bloodless) target.defense = Math.max(0, target.defense - randInt(state, 10, 30));
    occupy(state, atkSurvivors, atk, target, atkForce.id);
    for (const id of outcome.capturedIds ?? []) {
      const rescued = attackers.find((o) => o.id === id && o.status === 'captive');
      if (!rescued) continue;
      rescued.status = 'active';
      rescued.forceId = atkForce.id;
      rescued.cityId = target.id;
      log(state, 'battle', `${rescued.name}于城破后获救，重归军中。`);
    }
  } else {
    log(state, 'battle', `攻方溃败，残兵${atk}退回${fromCity.name}。`);
    fromCity.troops += atk;
    for (const a of atkSurvivors) {
      a.acted = true;
      if (chance(state, 0.12)) {
        a.status = 'captive';
        a.forceId = defForceId;
        a.cityId = target.id;
        a.troops = 0;
        a.loyalty = Math.max(10, a.loyalty - 30);
        log(state, 'battle', `${a.name}兵败被俘。`);
      }
    }
    target.troops = def;
  }
  // 被俘君主不能继续统领旧势力。
  for (const forceId of [atkForce.id, defForceId]) {
    if (forceId === null) continue;
    const ruler = state.officers[state.forces[forceId].rulerId];
    if (ruler.status !== 'active' || ruler.forceId !== forceId) succeedRuler(state, forceId);
  }
  reconcileTroops(state, fromCity);
  reconcileTroops(state, target);
}

/** 战损后按比例缩减旧编制；归来的部曲作为预备兵，沿用一期重新分兵规则。 */
export function reconcileTroops(state: GameState, city: City) {
  const officers = state.officers.filter((o) => o.cityId === city.id);
  for (const o of officers) if (o.status !== 'active' || o.forceId !== city.forceId) o.troops = 0;
  const active = officers.filter((o) => o.status === 'active' && o.forceId === city.forceId);
  const assigned = active.reduce((n, o) => n + (o.troops ?? 0), 0);
  if (assigned > city.troops) {
    for (const o of active) o.troops = Math.floor((o.troops ?? 0) * city.troops / assigned);
  }

}

function occupy(state: GameState, attackers: Officer[], troops: number, target: City, forceId: ID) {
  target.forceId = forceId;
  target.troops = troops;
  for (const a of attackers) {
    a.cityId = target.id;
    a.acted = true;
  }
  // 破城接管牢狱：城中关押的俘虏（含原守方与被遗忘的"幽灵俘虏"）移交新主
  const taken: string[] = [];
  for (const o of state.officers) {
    if (o.status === 'captive' && o.cityId === target.id) {
      o.forceId = forceId;
      taken.push(o.name);
    }
  }
  if (taken.length > 0 && forceId === state.playerForceId) {
    log(state, 'event', `${state.forces[forceId].name}军接管${target.name}，俘虏${taken.join('、')}归入麾下看管。`);
  }
}
