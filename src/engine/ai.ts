import { execCommand, DEVELOP_COST, type BattleHandler } from './commands';
import type { City, GameState, ID, Officer } from './types';

function idleOfficers(s: GameState, forceId: ID, cityId: ID): Officer[] {
  return s.officers.filter(
    (o) => o.status === 'active' && o.forceId === forceId && o.cityId === cityId && !o.acted,
  );
}

function isBorder(s: GameState, city: City, forceId: ID): boolean {
  return city.neighbors.some((n) => s.cities[n].forceId !== forceId);
}

export interface AiContinuation { forceId: ID; cityIds: ID[] }

export function runAiTurn(s: GameState, forceId: ID, onBattle?: BattleHandler): AiContinuation | null {
  let paused = false;
  const cities = s.cities.filter((c) => c.forceId === forceId);
  if (cities.length === 0) return null;

  for (const city of cities) {
    const targets = s.officers.filter(
      (o) =>
        o.cityId === city.id &&
        (o.status === 'free' || (o.status === 'captive' && o.forceId === forceId)),
    );
    for (const target of targets.slice(0, 2)) {
      const recruiter = idleOfficers(s, forceId, city.id).sort((a, b) => b.charm - a.charm)[0];
      if (!recruiter) break;
      execCommand(s, { type: 'employ', officerId: recruiter.id, targetId: target.id }, forceId);
    }
  }

  for (const city of cities) {
    const hasHidden = s.officers.some((o) => o.status === 'hidden' && o.cityId === city.id);
    if (!hasHidden) break;
    const seeker = idleOfficers(s, forceId, city.id).sort((a, b) => b.intelligence - a.intelligence)[0];
    if (seeker) execCommand(s, { type: 'search', cityId: city.id, officerId: seeker.id }, forceId);
    break;
  }

  for (const city of cities) {
    // 每回合开头均分部曲：兵员归编制，出征时按部曲成军
    execCommand(s, { type: 'allocateAll', cityId: city.id }, forceId);
    const border = isBorder(s, city, forceId);
    for (const o of idleOfficers(s, forceId, city.id)) {
      if (city.gold < DEVELOP_COST) break;
      let stat: 'agriculture' | 'commerce' | 'security' | 'defense' | null = null;
      if (city.security < 60) stat = 'security';
      else if (city.agriculture < 800) stat = 'agriculture';
      else if (city.commerce < 800) stat = 'commerce';
      else if (border && city.defense < 60) stat = 'defense';
      if (stat) execCommand(s, { type: 'develop', cityId: city.id, officerId: o.id, stat }, forceId);
    }
    if (border && city.gold > 1500) {
      const threat = Math.max(
        0,
        ...city.neighbors
          .filter((n) => s.cities[n].forceId !== forceId && s.cities[n].forceId !== null)
          .map((n) => s.cities[n].troops),
      );
      if (city.troops < threat * 1.2) {
        const officer = idleOfficers(s, forceId, city.id)[0];
        if (officer) {
          const count = Math.min(3000, Math.floor((city.gold - 1500) * 2));
          if (count >= 500) {
            execCommand(s, { type: 'recruit', cityId: city.id, officerId: officer.id, count }, forceId);
          }
        }
      }
    }
  }

  const borderCities = cities.filter((c) => isBorder(s, c, forceId)).sort((a, b) => b.troops - a.troops);
  for (const city of borderCities) {
    const prey = city.neighbors
      .map((n) => s.cities[n])
      .filter((n) => n.forceId !== forceId)
      .sort((a, b) => a.troops - b.troops)[0];
    if (!prey) continue;
    const officers = idleOfficers(s, forceId, city.id)
      .sort((a, b) => b.leadership - a.leadership)
      .slice(0, 5);
    const marchTroops = officers.reduce((sum, o) => sum + (o.troops ?? 0), 0);
    if (officers.length === 0 || marchTroops < 500) continue;
    if (marchTroops <= prey.troops * 1.4 + 1000) continue;
    if (city.food < marchTroops * 0.4) continue;
    execCommand(s, { type: 'march', officerIds: officers.map((o) => o.id), fromCityId: city.id, toCityId: prey.id }, forceId,
      prey.forceId === s.playerForceId && onBattle ? (encounter) => { paused = true; onBattle(encounter); } : undefined);
    break;
  }

  const continuation = { forceId, cityIds: cities.map((c) => c.id) };
  if (paused) return continuation;
  resumeAiTurn(s, continuation);
  return null;
}

export function resumeAiTurn(s: GameState, { forceId, cityIds }: AiContinuation) {
  const cities = cityIds.map((id) => s.cities[id]).filter((c) => c.forceId === forceId);
  const interior = cities.filter((c) => !isBorder(s, c, forceId));
  for (const city of interior) {
    const spare = idleOfficers(s, forceId, city.id).slice(2);
    if (spare.length === 0) continue;
    const adjacentBorder = city.neighbors
      .map((n) => s.cities[n])
      .filter((n) => n.forceId === forceId && isBorder(s, n, forceId))
      .sort((a, b) => a.troops - b.troops)[0];
    if (!adjacentBorder) continue;
    execCommand(s, { type: 'move', officerIds: spare.map((o) => o.id), toCityId: adjacentBorder.id }, forceId);
  }
}
