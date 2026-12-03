import type { City, GameState, Officer } from '../src/engine/types';
import { applyCommand } from '../src/engine/commands';
import type { Encounter } from '../src/engine/battle/types';

export function warFixture(playerForceId = 0): GameState {
  const city = (id: number, name: string, forceId: number, neighbors: number[], troops: number): City => ({
    id, name, forceId, neighbors, troops, x: id * 100, y: 0,
    agriculture: 1000, commerce: 1000, security: 100, defense: 60, gold: 0, food: 100000, recruited: false,
  });
  const officer = (id: number, forceId: number, cityId: number, troops: number): Officer => ({
    id, name: `武将${id}`, forceId, cityId, troops, leadership: 90, war: 90, intelligence: 95, politics: 80, charm: 80,
    loyalty: 100, status: 'active', acted: false, unitType: 'infantry', birthYear: 160, deathYear: 240,
  });
  return {
    scenarioId: '194', year: 194, month: 1, playerForceId, rngState: 42, over: 'playing', logs: [],
    forces: [0, 1, 2].map((id) => ({ id, name: `势力${id}`, rulerId: id, color: '#888' })),
    cities: [city(0, '攻城军营', 0, [1], 12000), city(1, '守城前线', 1, [0, 3], 4000), city(2, '第二军营', 2, [3], 12000), city(3, '守城后方', 1, [1, 2], 4000)],
    officers: [officer(0, 0, 0, 6000), officer(1, 1, 1, 4000), officer(2, 2, 2, 10000), officer(3, 1, 3, 4000)],
  };
}
export function prepareWar(playerForceId = 0) {
  const initial = warFixture(playerForceId);
  // Preparation as the attacker's command, then restore the chosen human force.
  initial.playerForceId = 0;
  let encounter: Encounter | undefined;
  const result = applyCommand(initial, { type: 'march', fromCityId: 0, toCityId: 1, officerIds: [0] }, (request) => { encounter = request; });
  if (result.error || !encounter) throw new Error(result.error ?? '没有战斗请求');
  result.state.playerForceId = playerForceId;
  initial.playerForceId = playerForceId;
  return { state: result.state, encounter, initial };
}
