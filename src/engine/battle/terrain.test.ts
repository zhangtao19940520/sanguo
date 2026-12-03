import { describe, expect, it } from 'vitest';
import { createBattle, damage, executeBattleAction } from './battle';
import { canAttack, key, reachable } from './grid';
import { movementCost, terrainAt } from './terrain';
import { prepareWar } from '../../../tests/war-fixture';

function fixture() {
  const { state, encounter } = prepareWar();
  const battle = createBattle(state, encounter);
  executeBattleAction(battle, { type: 'start' }, 'attacker');
  return battle;
}

describe('彩绘战场的地形与兵种', () => {
  it('图中城墙、双门、木桥、林地与河流对应可查询地形', () => {
    const b = fixture();
    expect(terrainAt(b, { x: 5, y: 2 })).toBe('wall');
    expect(terrainAt(b, { x: 6, y: 2 })).toBe('gate');
    expect(terrainAt(b, { x: 7, y: 3 })).toBe('bridge');
    expect(terrainAt(b, { x: 5, y: 3 })).toBe('water');
    expect(terrainAt(b, { x: 2, y: 5 })).toBe('forest');
    expect(terrainAt(b, { x: 0, y: 6 })).toBe('hill');
  });
  it('骑兵平地四点移动，步兵三点；不允许借地形跨越预算', () => {
    const b = fixture(), a = b.units[0];
    const cells = () => new Set(reachable(b, a).map(key));
    expect(cells().has('6,4')).toBe(false);
    a.unitType = 'cavalry';
    expect(cells().has('6,4')).toBe(true);
    expect(cells().has('6,3')).toBe(false);
  });
  it('水兵可以沿河机动，步骑涉水受到移动限制', () => {
    const b = fixture(), a = b.units[0]; a.x = 1; a.y = 3;
    a.unitType = 'navy';
    expect(reachable(b, a).some((p) => key(p) === '4,3')).toBe(true);
    a.unitType = 'infantry';
    expect(reachable(b, a).some((p) => key(p) === '4,3')).toBe(false);
    expect(movementCost(a, 'water')).toBe(3);
    a.unitType = 'cavalry';
    expect(movementCost(a, 'forest')).toBe(3);
  });
  it('弓兵可射两格，普通近战不可，且不能隔城墙射击', () => {
    const b = fixture(), [a, d] = b.units;
    a.x = 6; a.y = 4; d.x = 6; d.y = 2;
    expect(canAttack(a, d)).toBe(false);
    a.unitType = 'archer';
    expect(canAttack(a, d)).toBe(true);
    const before = d.troops;
    expect(executeBattleAction(b, { type: 'attack', unitId: a.id, targetId: d.id }, 'attacker')).toBeNull();
    expect(d.troops).toBeLessThan(before);
    a.x = 4; a.y = 3; d.x = 4; d.y = 1;
    expect(canAttack(a, d)).toBe(false);
  });
  it('林地提供掩护，非水兵在河中输出降低；水兵不受此惩罚', () => {
    const b = fixture(), [a, d] = b.units;
    a.x = 6; a.y = 5; d.x = 5; d.y = 5;
    const plain = damage(b, a, d);
    d.x = 2;
    expect(damage(b, a, d)).toBeCloseTo(plain * .85, -1);
    d.x = 5; a.x = 5; a.y = 3;
    expect(damage(b, a, d)).toBeCloseTo(plain * .8, -1);
    a.unitType = 'navy';
    expect(damage(b, a, d)).toBe(plain);
  });
});
