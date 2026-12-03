import { describe, expect, it } from 'vitest';
import { createBattle, damage, executeBattleAction, applyBattleAction, runBattleAi, settleEncounter, totalTroops } from './battle';
import { isGate, key, reachable } from './grid';
import { prepareWar, warFixture } from '../../../tests/war-fixture';
import { advanceInteractiveTurn, endTurnWithReport } from '../turn';
import { applyCommand } from '../commands';
import { settleCombat } from '../combat';
import type { BattleState } from './types';

function ready(): BattleState {
  const { state, encounter } = prepareWar();
  const b = createBattle(state, encounter);
  executeBattleAction(b, { type: 'start' }, 'attacker');
  return b;
}
function near(): BattleState {
  const b = ready();
  b.units[0].x = 6; b.units[0].y = 3;
  b.units[1].x = 6; b.units[1].y = 2;
  return b;
}

describe('战场编制与部署', () => {
  it('扣兵扣粮一次、标记行动，战场总兵力守恒', () => {
    const { state, encounter, initial } = prepareWar();
    expect(state.cities[0].troops).toBe(initial.cities[0].troops - 6000);
    expect(state.cities[0].food).toBe(initial.cities[0].food - 1800);
    expect(state.officers[0].acted).toBe(true);
    const b = createBattle(state, encounter);
    expect(totalTroops(b, 'attacker')).toBe(6000);
    expect(totalTroops(b, 'defender')).toBe(4000);
    expect(initial.officers[0].acted).toBe(false);
  });
  it('无将守城使用部将，多于四将仍保留全部兵力', () => {
    const { state, encounter } = prepareWar();
    state.officers[1].status = 'free';
    for (let i = 4; i < 10; i++) {
      state.officers.push({ ...state.officers[0], id: i }); encounter.attackerIds.push(i);
    }
    const b = createBattle(state, encounter);
    expect(b.units.filter((u) => u.side === 'attacker')).toHaveLength(4);
    expect(totalTroops(b, 'attacker')).toBe(6000);
    expect(b.units.find((u) => u.side === 'defender')).toMatchObject({ name: '部将', officerId: null, leadership: 60 });
  });
  it('允许部署和交换己方位置，拒绝越界部署与战斗中部署', () => {
    const { state, encounter } = prepareWar();
    state.officers.push({ ...state.officers[0], id: 4 });
    encounter.attackerIds.push(4);
    const b = createBattle(state, encounter);
    const [a, other] = b.units;
    const old = { x: a.x, y: a.y };
    const dest = { x: other.x, y: other.y };
    expect(executeBattleAction(b, { type: 'deploy', unitId: a.id, ...dest }, 'attacker')).toBeNull();
    expect(other).toMatchObject(old);
    expect(a).toMatchObject(dest);
    const snapshot = structuredClone(b);
    expect(executeBattleAction(b, { type: 'deploy', unitId: a.id, x: 6, y: 5 }, 'attacker')).toBeTruthy();
    expect(b).toEqual(snapshot);
    executeBattleAction(b, { type: 'start' }, 'attacker');
    expect(executeBattleAction(b, { type: 'deploy', unitId: a.id, x: 3, y: 8 }, 'attacker')).toBeTruthy();
  });
});

describe('路径和行动约束', () => {
  it('移动按路径计步，不穿墙、不穿单位、不越界', () => {
    const b = near(), a = b.units[0];
    a.x = 5;
    const cells = new Set(reachable(b, a).map(key));
    expect(cells.has('5,2')).toBe(false);
    expect(cells.has('6,2')).toBe(false);
    expect(cells.has('5,1')).toBe(false);
    expect(cells.has('7,2')).toBe(true);
    expect(executeBattleAction(b, { type: 'move', unitId: a.id, x: -1, y: 3 }, 'attacker')).toBeTruthy();
  });
  it('先移动后攻击；攻击后不能再移动或攻击，错误指令不改变 RNG', () => {
    const b = near(), [a, d] = b.units;
    a.y = 4;
    expect(executeBattleAction(b, { type: 'attack', unitId: a.id, targetId: d.id }, 'attacker')).toBeTruthy();
    expect(executeBattleAction(b, { type: 'move', unitId: a.id, x: 6, y: 3 }, 'attacker')).toBeNull();
    expect(executeBattleAction(b, { type: 'attack', unitId: a.id, targetId: d.id }, 'attacker')).toBeNull();
    const snapshot = structuredClone(b);
    expect(executeBattleAction(b, { type: 'move', unitId: a.id, x: 7, y: 3 }, 'attacker')).toBeTruthy();
    expect(executeBattleAction(b, { type: 'attack', unitId: a.id, targetId: d.id }, 'attacker')).toBeTruthy();
    expect(b).toEqual(snapshot);
    expect(executeBattleAction(b, { type: 'endPhase' }, 'defender')).toBeTruthy();
  });
  it('待机减伤、克制与城防在同一公式生效', () => {
    const b = near(), [a, d] = b.units;
    const base = damage(b, a, d);
    d.guarding = true;
    expect(damage(b, a, d)).toBeCloseTo(base * 0.9, -1);
    d.guarding = false; d.unitType = 'archer';
    expect(damage(b, a, d)).toBeCloseTo(base * 1.3, -1);
    d.unitType = 'infantry'; b.defense = 0;
    expect(damage(b, a, d)).toBeGreaterThan(base);
    a.unitType = 'navy'; const dry = damage(b, a, d); b.water = true;
    expect(damage(b, a, d)).toBeCloseTo(dry * 1.4, -1);
  });
});

describe('战场计谋与单挑', () => {
  it('火攻命中九宫范围内敌军，且不伤友军', () => {
    const b = near(), [a, d] = b.units;
    b.units.push({ ...d, id: 'defender-1', x: 7 });
    b.units.push({ ...a, id: 'attacker-1', x: 7 });
    const aTroops = a.troops;
    expect(executeBattleAction(b, { type: 'fire', unitId: a.id, targetId: d.id }, 'attacker')).toBeNull();
    expect(d.troops).toBeLessThan(d.initialTroops);
    expect(b.units[2].troops).toBeLessThan(d.initialTroops);
    expect(a.troops).toBe(aTroops);
    expect(b.units[3].troops).toBe(aTroops);
    expect(a.cooldown).toBe(3);
  });
  it('智力、距离、墙体与三回合冷却均受校验', () => {
    const b = near(), [a, d] = b.units;
    a.intelligence = 84;
    expect(executeBattleAction(b, { type: 'fire', unitId: a.id, targetId: d.id }, 'attacker')).toContain('85');
    a.intelligence = 90; a.x = 4; d.x = 4; d.y = 1;
    expect(executeBattleAction(b, { type: 'fire', unitId: a.id, targetId: d.id }, 'attacker')).toContain('范围');
    a.x = d.x = 6; d.y = 2;
    executeBattleAction(b, { type: 'fire', unitId: a.id, targetId: d.id }, 'attacker');
    for (let round = 0; round < 3; round++) {
      executeBattleAction(b, { type: 'endPhase' }, 'attacker');
      executeBattleAction(b, { type: 'endPhase' }, 'defender');
      expect(a.cooldown).toBe(2 - round);
      if (round < 2) expect(executeBattleAction(b, { type: 'confuse', unitId: a.id, targetId: d.id }, 'attacker')).toContain('冷却');
    }
    expect(executeBattleAction(b, { type: 'confuse', unitId: a.id, targetId: d.id }, 'attacker')).toBeNull();
  });
  it('混乱只跳过目标下一阶段，然后恢复', () => {
    const b = near(), [a, d] = b.units;
    executeBattleAction(b, { type: 'confuse', unitId: a.id, targetId: d.id }, 'attacker');
    executeBattleAction(b, { type: 'endPhase' }, 'attacker');
    expect(d.acted).toBe(true);
    expect(executeBattleAction(b, { type: 'attack', unitId: d.id, targetId: a.id }, 'defender')).toContain('已行动');
    executeBattleAction(b, { type: 'endPhase' }, 'defender');
    executeBattleAction(b, { type: 'endPhase' }, 'attacker');
    expect(d.acted).toBe(false);
  });
  it('单挑三局两胜、败军损兵与士气惩罚，并禁止重复叫阵', () => {
    const b = near(), [a, d] = b.units;
    a.war = 100; d.war = 70;
    const troops = d.troops;
    expect(executeBattleAction(b, { type: 'duel', unitId: a.id, targetId: d.id }, 'attacker')).toBeNull();
    expect(d.troops).toBe(troops - Math.ceil(troops * 0.08));
    expect(d.morale).toBe(70);
    expect(a.duelUsed && d.duelUsed).toBe(true);
    for (let i = 0; i < 3; i++) {
      executeBattleAction(b, { type: 'endPhase' }, 'attacker');
      executeBattleAction(b, { type: 'endPhase' }, 'defender');
    }
    expect(d.morale).toBe(100);
    expect(executeBattleAction(b, { type: 'duel', unitId: a.id, targetId: d.id }, 'attacker')).toContain('一次');
  });
});

describe('战斗结束与 AI', () => {
  it('连续两轮控制城门才破城，守方始终获得反夺阶段', () => {
    const b = near(), [a, d] = b.units;
    a.y = 2; d.x = 10; d.y = 0;
    executeBattleAction(b, { type: 'endPhase' }, 'attacker');
    expect(b.gateHold).toBe(0); expect(b.result).toBeNull();
    executeBattleAction(b, { type: 'endPhase' }, 'defender');
    expect(b.gateHold).toBe(1);
    executeBattleAction(b, { type: 'endPhase' }, 'attacker');
    expect(b.result).toBeNull();
    executeBattleAction(b, { type: 'endPhase' }, 'defender');
    expect(b.result).toEqual({ winner: 'attacker', reason: 'gate' });
  });
  it('守方进入另一城门立即清空占领进度', () => {
    const b = near(), [a, d] = b.units;
    a.y = 2; d.x = 7; d.y = 1;
    executeBattleAction(b, { type: 'endPhase' }, 'attacker');
    executeBattleAction(b, { type: 'endPhase' }, 'defender');
    expect(b.gateHold).toBe(1);
    executeBattleAction(b, { type: 'endPhase' }, 'attacker');
    executeBattleAction(b, { type: 'move', unitId: d.id, x: 7, y: 2 }, 'defender');
    expect(b.gateHold).toBe(0);
    executeBattleAction(b, { type: 'endPhase' }, 'defender');
    expect(b.result).toBeNull();
  });
  it('第十五轮守方行动结束才超时，撤退只允许攻方', () => {
    const b = ready();
    for (let i = 0; i < 14; i++) {
      executeBattleAction(b, { type: 'endPhase' }, 'attacker');
      executeBattleAction(b, { type: 'endPhase' }, 'defender');
    }
    expect(b.round).toBe(15); expect(b.result).toBeNull();
    executeBattleAction(b, { type: 'endPhase' }, 'attacker');
    expect(executeBattleAction(b, { type: 'retreat' }, 'defender')).toBeTruthy();
    executeBattleAction(b, { type: 'endPhase' }, 'defender');
    expect(b.result).toEqual({ winner: 'defender', reason: 'timeout' });
    const c = ready(); executeBattleAction(c, { type: 'retreat' }, 'attacker');
    expect(c.result?.reason).toBe('retreat');
  });
  it('守城手操开战时敌方先行动、随后交给玩家', () => {
    const { state, encounter } = prepareWar(1);
    const before = createBattle(state, encounter);
    const { battle: b, error } = applyBattleAction(before, { type: 'start' });
    expect(error).toBeNull(); expect(b.activeSide).toBe('defender');
    expect(b.units[0].y).toBeLessThan(before.units[0].y);
  });
  it('固定种子下 AI 可复现，100 场均在十五轮内结束且不重叠、不穿墙', () => {
    for (let seed = 0; seed < 100; seed++) {
      const b = ready(); b.rngState = seed;
      const copy = structuredClone(b);
      for (let i = 0; i < 30 && !b.result; i++) {
        runBattleAi(b); runBattleAi(copy);
        const active = b.units.filter((u) => u.troops > 0);
        expect(new Set(active.map(key)).size).toBe(active.length);
        expect(active.every((u) => u.y !== 2 || isGate(u))).toBe(true);
        expect(active.every((u) => u.troops <= u.initialTroops)).toBe(true);
      }
      expect(b.result).not.toBeNull(); expect(b.round).toBeLessThanOrEqual(15);
      expect(b).toEqual(copy);
    }
  });
  it('对称基础伤害无阵营偏置', () => {
    const b = near(), [a, d] = b.units;
    b.defense = 0;
    Object.assign(d, { troops: a.troops, initialTroops: a.initialTroops, leadership: a.leadership, war: a.war, unitType: a.unitType });
    for (let i = 0; i < 10; i++) expect(damage(b, a, d, .85 + i * .03)).toBe(damage(b, d, a, .85 + i * .03));
  });
});

describe('战略结算与月度暂停', () => {
  it('有将无兵的空城处置守将，攻军不凭空战死', () => {
    const state = warFixture(); state.cities[1].troops = 0;
    const result = applyCommand(state, { type: 'march', fromCityId: 0, toCityId: 1, officerIds: [0] });
    expect(result.error).toBeNull();
    expect(result.state.officers[0].status).toBe('active');
    expect(result.state.cities[1].forceId).toBe(0);
    const defender = result.state.officers[1];
    expect(defender.status !== 'active' || defender.cityId !== 1).toBe(true);
  });
  it('攻方单挑被擒后己方仍破城，可救回被擒武将', () => {
    const { state, encounter } = prepareWar();
    state.officers.push({ ...state.officers[0], id: 4 }); encounter.attackerIds.push(4);
    const b = createBattle(state, encounter);
    b.units[0].captured = true; b.units[0].troops = 0;
    b.result = { winner: 'attacker', reason: 'gate' }; b.phase = 'finished';
    settleEncounter(state, encounter, b);
    expect(state.officers[0]).toMatchObject({ status: 'active', forceId: 0, cityId: 1 });
    expect(state.logs.some((l) => l.text.includes('获救'))).toBe(true);
  });
  it.each([['retreat', .7], ['timeout', .8]] as const)('%s 按现存兵力比例返回，无二次扣粮', (reason, rate) => {
    const { state, encounter } = prepareWar();
    const b = createBattle(state, encounter); b.phase = 'finished'; b.result = { winner: 'defender', reason };
    const food = state.cities[0].food, troops = state.cities[0].troops;
    settleEncounter(state, encounter, b);
    expect(state.cities[0].troops).toBe(troops + Math.floor(encounter.attackTroops * rate));
    expect(state.cities[0].food).toBe(food);
    expect(state.officers[0].acted).toBe(true);
    expect(state.cities[1].forceId).toBe(1);
  });
  it('城破处置全部守将，俘虏移交，驻军分配不超额', () => {
    const { state, encounter } = prepareWar();
    for (let id = 4; id < 10; id++) state.officers.push({ ...state.officers[1], id, name: `守将${id}` });
    state.officers.push({ ...state.officers[1], id: 10, status: 'captive' });
    const b = createBattle(state, encounter); b.result = { winner: 'attacker', reason: 'gate' }; b.phase = 'finished';
    settleEncounter(state, encounter, b);
    expect(state.cities[1].forceId).toBe(0);
    expect(state.cities[1].troops).toBe(6000);
    expect(state.officers[0].cityId).toBe(1);
    expect(state.officers[10].forceId).toBe(0);
    expect(state.officers.filter((o) => o.status === 'active' && o.cityId === 1 && o.forceId !== 0)).toHaveLength(0);
    expect(state.officers.filter((o) => o.status === 'active' && o.cityId === 1).reduce((n, o) => n + o.troops, 0)).toBeLessThanOrEqual(state.cities[1].troops);
  });
  it('无存活攻将时仍可结算占领，不访问空数组', () => {
    const { state, encounter } = prepareWar();
    state.officers[0].status = 'dead';
    expect(() => settleCombat(state, [state.officers[0]], state.cities[0], state.cities[1], { attackerWins: true, atk: 500, def: 0 })).not.toThrow();
    expect(encounter.attackerIds).toHaveLength(1);
  });
  it('拒绝重复出征将、超额兵力与非法城池，且不扣资源', () => {
    const s = warFixture();
    for (const cmd of [
      { type: 'march', fromCityId: 0, toCityId: 1, officerIds: [0, 0] },
      { type: 'march', fromCityId: 0, toCityId: 999, officerIds: [0] },
    ] as const) {
      const result = applyCommand(s, { ...cmd, officerIds: [...cmd.officerIds] });
      expect(result.error).toBeTruthy(); expect(result.state).toBe(s);
    }
    s.officers[0].troops = 999999;
    expect(applyCommand(s, { type: 'march', fromCityId: 0, toCityId: 1, officerIds: [0] }).error).toContain('超过');
  });
  it('多场守城依次中断，同月自动选择与原自动回合结果一致', () => {
    const initial = warFixture(1);
    initial.rngState = 1;
    initial.cities[1].troops = initial.cities[3].troops = 7000;
    const auto = endTurnWithReport(initial);
    let result = advanceInteractiveTurn(initial), count = 0;
    while (result.encounter) {
      expect(result.state.month).toBe(1);
      expect(result.progress).not.toBeNull();
      settleEncounter(result.state, result.encounter);
      result = advanceInteractiveTurn(result.state, result.progress!);
      count++;
      if (count > 4) throw new Error('月度未继续');
    }
    expect(count).toBe(2);
    expect(result.state.month).toBe(2);
    expect(result.state).toEqual(auto.state);
    expect(result.events).toEqual(auto.events);
  });
});
