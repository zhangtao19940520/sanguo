import type { GameState, Officer } from '../types';
import { rand, randInt, chance } from '../rng';
import { counterMultiplier, WATER_CITIES } from '../units';
import { log, resolveCombat, settleCombat } from '../combat';
import { checkEnd } from '../turn';
import { canAttack, distance, firingPositions, GATES, inBounds, isGate, key, pathDistances, reachable, tacticRange, unitAt, WALL_Y } from './grid';
import { attackRange, terrainDamage } from './terrain';
import type { BattleAction, BattleState, BattleUnit, Encounter, Side } from './types';

export const MAX_ROUNDS = 15;
export const opposite = (side: Side): Side => side === 'attacker' ? 'defender' : 'attacker';
export const sideName = (side: Side) => side === 'attacker' ? '攻方' : '守方';
export const living = (b: BattleState, side: Side) => b.units.filter((u) => u.side === side && u.troops > 0);
export const totalTroops = (b: BattleState, side: Side) => living(b, side).reduce((sum, u) => sum + u.troops, 0);

export function createBattle(s: GameState, encounter: Encounter): BattleState {
  const city = s.cities[encounter.targetCityId];
  const attackers = encounter.attackerIds.map((id) => s.officers[id]);
  const defenders = s.officers.filter((o) => o.cityId === city.id && o.status === 'active' && o.forceId === city.forceId);
  const units: BattleUnit[] = [];
  const add = (officers: Officer[], troops: number, side: Side) => {
    const commanders: Array<Officer | null> = officers.slice().sort((a, b) => b.leadership - a.leadership || a.id - b.id).slice(0, Math.min(4, troops));
    if (commanders.length === 0) commanders.push(null);
    commanders.forEach((o, i) => {
      const count = Math.floor(troops / commanders.length) + (i < troops % commanders.length ? 1 : 0);
      units.push({
        id: `${side}-${i}`, officerId: o?.id ?? null, name: o?.name ?? '部将', side,
        unitType: o?.unitType ?? 'infantry', leadership: o?.leadership ?? 60, war: o?.war ?? 60, intelligence: o?.intelligence ?? 60,
        x: [6, 7, 5, 8][i], y: side === 'attacker' ? 8 : 1,
        troops: count, initialTroops: count, morale: 100, moraleTurns: 0,
        moved: false, acted: false, guarding: false, confused: 0, cooldown: 0, duelUsed: false, captured: false,
      });
    });
  };
  add(attackers, encounter.attackTroops, 'attacker');
  add(defenders, city.troops, 'defender');
  return {
    encounter, cityName: city.name, defense: city.defense, water: WATER_CITIES.has(city.name),
    playerSide: encounter.attackerForceId === s.playerForceId ? 'attacker' : 'defender',
    phase: 'deployment', activeSide: 'attacker', round: 1, gateHold: 0, rngState: s.rngState, units,
    logs: [`${city.name}之战：攻军 ${encounter.attackTroops}，守军 ${city.troops}。请部署己方部队。`], result: null,
  };
}

/** Scale the GDD base damage to the existing 10k–100k strategic army sizes. */
export function damage(b: BattleState, a: BattleUnit, d: BattleUnit, roll = 1): number {
  const base = Math.max(500, (a.initialTroops + d.initialTroops) / 2 * 0.6);
  const wall = d.side === 'defender' && d.y <= WALL_Y && a.y >= WALL_Y ? 1 - b.defense / 300 : 1;
  return Math.max(1, Math.round(base * a.troops / (a.troops + d.troops)
    * (a.leadership + 60) / (d.leadership + 60)
    * Math.max(0.85, Math.min(1.25, 1 + (a.war - d.war) * 0.004))
    * roll * wall * (a.morale < 40 ? 0.8 : 1) * (d.guarding ? 0.9 : 1)
    * counterMultiplier(a.unitType, d.unitType, b.water) * terrainDamage(b, a, d)));
}

function hit(b: BattleState, a: BattleUnit, d: BattleUnit, scale: number, label: string) {
  const loss = Math.min(d.troops, Math.round(damage(b, a, d, 0.85 + rand(b) * 0.3) * scale));
  d.troops -= loss;
  b.logs.push(`${a.name}${label}${d.name}，损兵 ${loss}${d.troops === 0 ? '，部队溃散' : ''}。`);
}
function finish(b: BattleState, winner: Side, reason: NonNullable<BattleState['result']>['reason']) {
  b.result = { winner, reason };
  b.phase = 'finished';
  const labels = { annihilation: '敌军全线溃败', gate: '城门失守，城池告破', timeout: '守满十五回合，攻军粮尽撤退', retreat: '攻军主动撤退' };
  b.logs.push(`${sideName(winner)}获胜：${labels[reason]}。`);
}
function checkAnnihilation(b: BattleState) {
  if (totalTroops(b, 'attacker') === 0) finish(b, 'defender', 'annihilation');
  else if (totalTroops(b, 'defender') === 0) finish(b, 'attacker', 'annihilation');
}
function resetSide(b: BattleState, side: Side) {
  for (const u of living(b, side)) {
    u.guarding = false;
    u.moved = u.acted = u.confused > 0;
    if (u.confused > 0) { u.confused--; b.logs.push(`${u.name}陷入混乱，本阶段无法行动。`); }
    u.cooldown = Math.max(0, u.cooldown - 1);
  }
}
function endPhase(b: BattleState) {
  for (const u of living(b, b.activeSide)) {
    if (!u.acted) u.guarding = true;
    u.acted = u.moved = true;
    if (u.moraleTurns > 0 && --u.moraleTurns === 0) u.morale = Math.min(100, u.morale + 30);
  }
  // Defenders get a complete phase to contest the gate before a hold is counted.
  if (b.activeSide === 'defender') {
    const control = living(b, 'attacker').some(isGate) && !living(b, 'defender').some(isGate);
    b.gateHold = control ? b.gateHold + 1 : 0;
    if (b.gateHold) b.logs.push(`攻方控制城门 ${b.gateHold}/2 轮。`);
    if (b.gateHold >= 2) { finish(b, 'attacker', 'gate'); return; }
    if (b.round >= MAX_ROUNDS) { finish(b, 'defender', 'timeout'); return; }
    b.round++;
  }
  b.activeSide = opposite(b.activeSide);
  resetSide(b, b.activeSide);
  b.logs.push(`第 ${b.round} 回合 · ${sideName(b.activeSide)}行动。`);
}

/** All human and AI commands go through this validator; rejected commands are mutation-free. */
export function executeBattleAction(b: BattleState, action: BattleAction, side: Side): string | null {
  if (b.phase === 'finished') return '战斗已结束';
  if (action.type === 'deploy') {
    if (b.phase !== 'deployment') return '部署阶段已结束';
    const u = b.units.find((v) => v.id === action.unitId && v.side === side);
    if (!u || u.troops <= 0) return '部队不可用';
    if (!inBounds(action) || (side === 'attacker' ? action.y < 8 : action.y > 1)) return '只能部署在己方底线两行';
    const occupant = unitAt(b, action);
    if (occupant && occupant.id !== u.id) {
      if (occupant.side !== side) return '位置已占用';
      occupant.x = u.x; occupant.y = u.y;
    }
    u.x = action.x; u.y = action.y;
    return null;
  }
  if (action.type === 'start') {
    if (b.phase !== 'deployment') return '战斗已经开始';
    b.phase = 'combat';
    b.logs.push('战斗开始，攻方先行。');
    return null;
  }
  if (b.phase !== 'combat') return '请先完成部署';
  if (side !== b.activeSide) return '尚未轮到该方行动';
  if (action.type === 'retreat') {
    if (side !== 'attacker') return '守方只能坚守';
    finish(b, 'defender', 'retreat'); return null;
  }
  if (action.type === 'endPhase') { endPhase(b); return null; }
  const u = b.units.find((v) => v.id === action.unitId);
  if (!u || u.troops <= 0 || u.side !== side) return '部队不可用';
  if (u.acted) return '该部队本阶段已行动';
  if (action.type === 'move') {
    if (u.moved) return '该部队本阶段已移动';
    if (!reachable(b, u).some((p) => key(p) === key(action))) return '无法到达该位置';
    u.x = action.x; u.y = action.y; u.moved = true;
    if (living(b, 'defender').some(isGate) || !living(b, 'attacker').some(isGate)) b.gateHold = 0;
    return null;
  }
  if (action.type === 'wait') {
    u.guarding = true; u.acted = u.moved = true;
    b.logs.push(`${u.name}列阵待机，受到伤害降低 10%。`);
    return null;
  }
  const target = b.units.find((v) => v.id === action.targetId);
  if (!target || target.troops <= 0 || target.side === side) return '请选择敌军';
  if (action.type === 'attack' || action.type === 'duel') {
    if (action.type === 'duel' ? distance(u, target) !== 1 : !canAttack(u, target)) return action.type === 'duel' ? '目标必须与部队相邻' : `目标须在 ${attackRange(u)} 格射程内且不能隔墙`;
    if (action.type === 'duel') {
      if (u.duelUsed || target.duelUsed) return '双方武将每场只能参与一次单挑';
      if (u.officerId === null || target.officerId === null) return '部将不能参与单挑';
      u.duelUsed = target.duelUsed = true;
      let aWins = 0, dWins = 0;
      while (aWins < 2 && dWins < 2) {
        const aPower = u.war + randInt(b, 0, 30), dPower = target.war + randInt(b, 0, 30);
        if (aPower > dPower || (aPower === dPower && chance(b, 0.5))) aWins++; else dWins++;
      }
      const winner = aWins === 2 ? u : target, loser = aWins === 2 ? target : u;
      const loss = Math.min(loser.troops, Math.ceil(loser.troops * 0.08));
      loser.troops -= loss; loser.morale = Math.max(0, loser.morale - 30); loser.moraleTurns = 3;
      b.logs.push(`${u.name}叫阵${target.name}，${aWins} : ${dWins}，${winner.name}单挑获胜！${loser.name}损兵 ${loss}、士气 -30。`);
      if (winner.war - loser.war > 30 && chance(b, 0.3)) {
        loser.captured = true; loser.troops = 0;
        b.logs.push(`${loser.name}阵前被擒，部队溃散！`);
      }
    } else hit(b, u, target, 1, '攻击');
  } else {
    if (u.intelligence < 85) return '施放计谋需要智力至少 85';
    if (u.cooldown > 0) return `计谋还需冷却 ${u.cooldown} 回合`;
    if (!tacticRange(u, target)) return '计谋目标超出三格可达范围';
    if (action.type === 'fire') {
      for (const enemy of living(b, target.side)) {
        if (Math.abs(enemy.x - target.x) <= 1 && Math.abs(enemy.y - target.y) <= 1 && tacticRange(target, enemy, 2)) hit(b, u, enemy, 0.5, '火攻');
      }
    } else {
      target.confused = 1;
      b.logs.push(`${u.name}施计使${target.name}混乱，将跳过下一个行动阶段。`);
    }
    u.cooldown = 3;
  }
  u.acted = u.moved = true;
  if (living(b, 'defender').some(isGate) || !living(b, 'attacker').some(isGate)) b.gateHold = 0;
  checkAnnihilation(b);
  return null;
}

export function runBattleAi(b: BattleState) {
  if (b.phase !== 'combat') return;
  const side = b.activeSide;
  for (const u of living(b, side)) {
    if (b.result) break;
    if (u.acted) continue;
    const enemies = () => living(b, opposite(side)).sort((a, c) => a.troops - c.troops);
    const act = () => {
      if (u.morale < 40) return false;
      const targets = enemies();
      if (u.intelligence >= 90 && u.cooldown === 0 && b.round >= 3) {
        const fire = targets.filter((e) => tacticRange(u, e)).sort((a, c) => {
          const score = (t: BattleUnit) => targets.filter((e) => distance(e, t) <= 2).length;
          return score(c) - score(a);
        })[0];
        if (fire) return executeBattleAction(b, { type: 'fire', unitId: u.id, targetId: fire.id }, side) === null;
      }
      const target = targets.find((e) => canAttack(u, e));
      return !!target && executeBattleAction(b, { type: 'attack', unitId: u.id, targetId: target.id }, side) === null;
    };
    if (act()) continue;
    if (!u.moved) {
      const foes = enemies();
      const sorties = side === 'attacker' || totalTroops(b, side) >= totalTroops(b, opposite(side)) * 1.5 || foes.some((e) => e.y <= WALL_Y);
      let goals = sorties ? foes.flatMap((enemy) => firingPositions(u, enemy)) : GATES.map((x) => ({ x, y: WALL_Y }));
      if (side === 'attacker') {
        const emptyGates = GATES.map((x) => ({ x, y: WALL_Y })).filter((p) => !unitAt(b, p));
        if (isGate(u) && !living(b, 'defender').some(isGate)) goals = [{ x: u.x, y: u.y }];
        else if (emptyGates.length) goals = emptyGates;
      }
      const field = pathDistances(b, u, goals);
      const points = [{ x: u.x, y: u.y }, ...reachable(b, u)];
      points.sort((a, c) => (field.get(key(a)) ?? Infinity) - (field.get(key(c)) ?? Infinity));
      const best = points[0];
      if (key(best) !== key(u) && field.has(key(best))) executeBattleAction(b, { type: 'move', unitId: u.id, ...best }, side);
    }
    if (!act() && !b.result) executeBattleAction(b, { type: 'wait', unitId: u.id }, side);
  }
  if (!b.result) executeBattleAction(b, { type: 'endPhase' }, side);
}

export function applyBattleAction(battle: BattleState, action: BattleAction): { battle: BattleState; error: string | null } {
  const b = structuredClone(battle);
  const error = executeBattleAction(b, action, b.playerSide);
  if (error) return { battle, error };
  if (b.phase === 'combat' && b.activeSide !== b.playerSide) runBattleAi(b);
  return { battle: b, error: null };
}

/** Resolve a prepared encounter exactly once at the store's commit boundary. */
export function settleEncounter(s: GameState, encounter: Encounter, battle?: BattleState) {
  const attackers = encounter.attackerIds.map((id) => s.officers[id]);
  const from = s.cities[encounter.fromCityId], target = s.cities[encounter.targetCityId];
  if (battle) {
    if (!battle.result) throw new Error('战斗尚未结束');
    s.rngState = battle.rngState;
    for (const line of battle.logs) log(s, 'battle', line);
    const retention = battle.result.reason === 'retreat' ? 0.7 : battle.result.reason === 'timeout' ? 0.8 : 1;
    settleCombat(s, attackers, from, target, {
      attackerWins: battle.result.winner === 'attacker',
      atk: Math.floor(totalTroops(battle, 'attacker') * retention), def: totalTroops(battle, 'defender'),
      capturedIds: battle.units.filter((u) => u.captured && u.officerId !== null).map((u) => u.officerId!),
    });
  } else resolveCombat(s, attackers, encounter.attackTroops, from, target);
  checkEnd(s);
}
