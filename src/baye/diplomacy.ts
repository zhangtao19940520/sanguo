import type { Game, Officer } from './types';

export const SUBVERT_DEVOTION_LIMIT = 40;

export const INDUCE_MAX_CHANCE = 5;
export const INDUCE_COOLDOWN_MONTHS = 3;
export const diplomacyMonth = (s: Game) => s.year * 12 + s.month;

/** 残余势力在君主所在城受到直接军事威胁时，才可举国归附。 */
export function induceStrength(s: Game, force: number, target: number | null) {
  const cities = (id: number | null) => s.cities.filter(c => c.forceId === id).length;
  const troops = (id: number | null) => s.officers.reduce((sum, o) =>
    sum + (o.forceId === id && o.status === 'active' ? o.arms : 0), 0) +
    s.cities.reduce((sum, c) => sum + (c.forceId === id ? c.reserve : 0), 0);
  const ownCities = cities(force), enemyCities = cities(target);
  const ownTroops = troops(force), enemyTroops = troops(target);
  const leader = s.officers.find(o => o.id === s.forces.find(f => f.id === target)?.rulerId);
  const capital = s.cities.find(c => c.id === leader?.cityId && c.forceId === target);
  const threatened = !!capital && capital.neighbors.some(id => s.cities[id]?.forceId === force);
  const month = diplomacyMonth(s);
  const attempts = s.induceAttempts ?? [];
  const last = attempts.find(a => a.forceId === force && a.targetForceId === target);
  const cooldown = last?.failed ? Math.max(0, last.month + INDUCE_COOLDOWN_MONTHS + 1 - month) : 0;
  const reason = target === null || target === force || !leader || leader.status !== 'active' || leader.forceId !== target
    ? '目标须为其他势力的在任君主'
    : enemyCities < 1 || enemyCities > 2 ? '劝降目标须只剩1至2城'
    : !threatened ? '目标君主所在城须与己方城池接壤'
    : ownCities < enemyCities * 3 || ownTroops <= 0 || ownTroops < enemyTroops * 2
      ? '劝降须城数达到对方3倍、总兵力（含预备役）达到2倍'
    : attempts.some(a => a.forceId === force && a.month === month) ? '本势力本月已尝试劝降，每月限一次'
    : cooldown > 0 ? `对该势力劝降失败后须冷却3个月，距可再次尝试还有${cooldown}个月`
    : null;
  return { ownCities, enemyCities, ownTroops, enemyTroops, threatened, cooldown, reason,
    eligible: reason === null };
}

/** 智力差与目标性格共同影响概率，负智力门归零，不再发生整数回绕。 */
export function induceChance(s: Game, actor: Officer, target: Officer): number {
  const intelligence = Math.max(0, Math.min(100, actor.iq - target.iq + 51));
  const character = s.forces.find(f => f.id === target.forceId)?.character ?? 0;
  const willingness = [11, 2, 21, 6, 16][character] ?? 11;
  return Math.min(INDUCE_MAX_CHANCE, intelligence * willingness / 100);
}

export function recordInduceAttempt(s: Game, forceId: number, targetForceId: number, failed: boolean) {
  s.induceAttempts = (s.induceAttempts ?? []).filter(a => a.forceId !== forceId || a.targetForceId !== targetForceId);
  s.induceAttempts.push({ forceId, targetForceId, month: diplomacyMonth(s), failed });
}
