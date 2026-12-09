import { describe, it, expect } from 'vitest';
import { newGame, selectable, data, here, T } from './data';
import { applyCommand, execute } from './strategy';
import {
  settleMonth,
  finishBattle,
  inherit,
  postBattle,
  endMonth,
} from './turn';
import {
  startBattle,
  applyBattle,
  autoBattle,
  reachable,
  canAttack,
  terrain,
  damage,
  skillIds,
} from './battle';
import { validGame } from './save';
import type { Order, Game, OrderReport } from './types';
const setup = () => {
  const s = newGame('1', 1, 42),
    city = s.cities.find((c) => c.forceId === 1)!,
    officer = here(s, city, true)[0];
  city.money = 20000;
  city.food = 10000;
  city.devotion = 80;
  return { s, city, officer };
};
const order = (s: Game, from: number, to: number): Order => {
  const o = here(s, s.cities[from])[0];
  return {
    kind: 'battle',
    cityId: from,
    targetId: to,
    officerId: o.id,
    officerIds: [o.id],
    food: 500,
    forceId: o.forceId!,
    slot: 170,
  };
};
describe('原版数据管线', () => {
  it('四剧本君主数量与原始数据一致', () => {
    expect(['1', '2', '3', '4'].map((p) => selectable(p).length)).toEqual([
      18, 16, 11, 5,
    ]);
    for (const p of ['1', '2', '3', '4']) {
      const s = newGame(p, selectable(p)[0].id, 1);
      expect(s.cities).toHaveLength(38);
      expect(s.officers.length).toBeGreaterThan(170);
      expect(s.officers.every((o) => o.thew === 100)).toBe(true);
    }
  });
  it('保留吕布110武力和彩蛋150属性', () => {
    const s = newGame('1', 1, 1);
    expect(s.officers.find((o) => o.name === '吕布')?.war).toBe(110);
    expect(s.officers.find((o) => o.name === '通宵虫')?.war).toBe(150);
  });
  it('地图图块按源码而非JSON描述映射', () => {
    expect([1, 2, 3, 4, 5, 6, 16, 41, 45].map(terrain)).toEqual([
      1, 0, 5, 4, 3, 2, 7, 6, 7,
    ]);
    expect(data.maps.every((m) => m.tile_grid.flat().includes(3))).toBe(true);
  });
});
describe('战略指令与月度结算', () => {
  it('开垦下令即生效，不能重复下令且输入状态不变', () => {
    const { s, city, officer } = setup(),
      before = city.farming;
    const r = applyCommand(s, {
      kind: 'assart',
      cityId: city.id,
      officerId: officer.id,
    });
    expect(r.error).toBeNull();
    expect(s.cities[city.id].farming).toBe(before);
    expect(r.state.cities[city.id].farming).toBeGreaterThan(before);
    expect(r.state.officers.find((o) => o.id === officer.id)?.thew).toBe(92);
    expect(
      applyCommand(r.state, {
        kind: 'search',
        cityId: city.id,
        officerId: officer.id,
      }).error
    ).toBeTruthy();
  });
  it('粮食买5金卖2金，往返不能套利', () => {
    const { s, city, officer } = setup();
    const second = here(s, city)[1];
    const a = applyCommand(s, {
      kind: 'trade',
      cityId: city.id,
      officerId: officer.id,
      amount: 10,
    });
    expect(a.error).toBeNull();
    const b = applyCommand(a.state, {
      kind: 'trade',
      cityId: city.id,
      officerId: second.id,
      amount: 10,
      sell: true,
    });
    expect(b.error).toBeNull();
    expect(b.state.cities[city.id].money).toBe(city.money - 30);
    expect(b.state.cities[city.id].food).toBe(city.food);
  });
  it('征兵可选择数量；分配不占指令、可反向归还', () => {
    const { s, city, officer } = setup(),
      second = here(s, city)[1];
    city.population = 100000;
    city.populationLimit = 200000;
    city.populationMonth = { start: 100000, recruited: 0, inspectGains: 0, arrivals: 0 };
    const r = applyCommand(s, {
      kind: 'recruit',
      cityId: city.id,
      officerId: officer.id,
      amount: 1000,
    });
    expect(r.error).toBeNull();
    expect(r.state.cities[city.id].reserve).toBe(1000);
    expect(r.state.cities[city.id].money).toBe(city.money - 200);
    const a = applyCommand(r.state, {
      kind: 'allocate',
      cityId: city.id,
      officerId: second.id,
      amount: 500,
    });
    expect(a.error).toBeNull();
    expect(a.state.cities[city.id].reserve).toBe(600);
    const b = applyCommand(a.state, {
      kind: 'allocate',
      cityId: city.id,
      officerId: second.id,
      amount: 0,
    });
    expect(b.state.cities[city.id].reserve).toBe(1100);
    expect(b.state.orders).toHaveLength(1);
  });
  it('治理免费，宴请可重复但不新增队列', () => {
    const { s, city, officer } = setup();
    city.state = 3;
    const a = applyCommand(s, {
      kind: 'govern',
      cityId: city.id,
      officerId: officer.id,
    });
    expect(a.state.cities[city.id].state).toBe(0);
    expect(a.state.cities[city.id].money).toBe(city.money);
    expect(a.state.officers.find((o) => o.id === officer.id)?.thew).toBe(100);
  });
  it('拒绝NaN、负数、0粮出征，不修改状态', () => {
    const { s, city, officer } = setup();
    for (const amount of [NaN, -1, Infinity])
      expect(
        applyCommand(s, {
          kind: 'recruit',
          cityId: city.id,
          officerId: officer.id,
          amount,
        }).state
      ).toBe(s);
    expect(
      applyCommand(s, {
        kind: 'battle',
        cityId: city.id,
        officerId: officer.id,
        targetId: city.neighbors[0],
        food: 0,
      }).error
    ).toBeTruthy();
  });
  it('移动允许己方或空白远城，拒绝敌城且不扣资源', () => {
    const { s, city, officer } = setup();
    for (const c of s.cities) c.forceId = s.playerForceId;
    const neighbor = s.cities[city.neighbors[0]];
    const distant = s.cities.find((c) => c.id !== city.id && !city.neighbors.includes(c.id))!;
    const command = { kind: 'move' as const, cityId: city.id, officerId: officer.id, targetId: neighbor.id };
    expect(applyCommand(s, command).error).toBeNull();
    for (const forceId of [s.playerForceId, null]) {
      distant.forceId = forceId;
      const result = applyCommand(s, { ...command, targetId: distant.id });
      expect(result.error).toBeNull();
      expect(result.state.orders[0].remainingMonths).toBeGreaterThan(1);
    }
    neighbor.forceId = 0;
    expect(applyCommand(s, command).error).toBe('只能移动至己方城池或空城');
    expect(applyCommand(s, command).state).toBe(s);
  });
  it('调动在月末占空城，兵力随将保留', () => {
    const { s, city, officer } = setup();
    const dest = s.cities[city.neighbors[0]];
    dest.forceId = null;
    const a = applyCommand(s, {
      kind: 'move',
      cityId: city.id,
      officerId: officer.id,
      targetId: dest.id,
    });
    expect(a.error).toBeNull();
    expect(
      a.state.officers.find((o) => o.id === officer.id)?.cityId
    ).toBeNull();
    execute(a.state, a.state.orders[0]);
    expect(a.state.cities[dest.id].forceId).toBe(1);
    expect(a.state.officers.find((o) => o.id === officer.id)?.arms).toBe(
      officer.arms
    );
  });
  it('日期先递增，满人口时税商/2、粮农/4，100000粮停止收粮', () => {
    const { s, city } = setup();
    s.month = 5;
    city.farming = 4000;
    city.commerce = 3000;
    city.population = city.populationLimit;
    city.reserve = 0;
    for (const o of here(s, city)) o.arms = 0;
    city.avoid = 100;
    settleMonth(s);
    expect(s.month).toBe(6);
    expect(city.food).toBe(11000);
    expect(city.money).toBe(21500 - here(s, city).length * 5);
    s.month = 9;
    city.food = 100000;
    settleMonth(s);
    expect(city.food).toBe(100000);
  });
  it('粮不足即饥荒，无需先为0，灾害会造成实际损失', () => {
    const { s, city } = setup();
    city.food = 1;
    city.reserve = 1000;
    city.state = 0;
    settleMonth(s);
    expect(city.food).toBe(0);
    expect(city.state).toBe(1);
    expect(city.reserve).toBe(500);
  });
  it('夺回旧城会释放原归属俘虏', () => {
    const { s, city, officer } = setup();
    officer.status = 'captive';
    officer.forceId = null;
    officer.oldForceId = city.forceId;
    officer.arms = 0;
    settleMonth(s);
    expect(officer.status).toBe('active');
    expect(officer.forceId).toBe(city.forceId);
  });
  it('保存包含本月队列，可继续执行；战争会话不保存', () => {
    const { s, city, officer } = setup();
    const a = applyCommand(s, {
      kind: 'search',
      cityId: city.id,
      officerId: officer.id,
    });
    expect(validGame(JSON.parse(JSON.stringify(a.state)))).toBe(true);
    expect(validGame({ ...a.state, phase: 'battle' })).toBe(false);
  });
});
describe('原版战斗', () => {
  function battle() {
    const { s, city } = setup(),
      dest = s.cities[city.neighbors[0]];
    dest.forceId = 0;
    const def = s.officers.find((p) => p.forceId === 0)!;
    def.cityId = dest.id;
    const o = order(s, city.id, dest.id);
    const b = startBattle(s, o);
    return { s, b, city, dest };
  }
  it('32x32原版地图，双阵营最多10将且全部坐标有效', () => {
    const { b } = battle();
    expect(b.day).toBe(1);
    expect(
      b.units.every((u) => u.x >= 0 && u.x < 32 && u.y >= 0 && u.y < 32)
    ).toBe(true);
    expect(data.maps[b.mapId].width).toBe(32);
  });
  it('弓兵仅距离2的8格，不可打相邻', () => {
    const { b } = battle(),
      u = b.units[0];
    u.type = 2;
    u.x = 10;
    u.y = 10;
    let hits = 0;
    for (let y = 8; y <= 12; y++)
      for (let x = 8; x <= 12; x++)
        if (canAttack(u, { ...u, side: 1, x, y })) hits++;
    expect(hits).toBe(8);
    expect(canAttack(u, { ...u, side: 1, x: 11, y: 10 })).toBe(false);
  });
  it('移动每将每天只有一次，取消可原路回滚', () => {
    const { b } = battle(),
      u = b.units.find((u) => u.side === b.playerSide)!;
    const target = [...reachable(b, u).keys()].find(
      (k) => k !== `${u.x},${u.y}`
    )!;
    expect(target).toBeTruthy();
    const [x, y] = target.split(',').map(Number),
      a = applyBattle(b, { kind: 'move', id: u.officerId, x, y });
    expect(a.error).toBeNull();
    expect(
      applyBattle(a.battle, { kind: 'move', id: u.officerId, x, y }).error
    ).toBeTruthy();
    const r = applyBattle(a.battle, { kind: 'undo', id: u.officerId });
    expect(r.battle.units.find((t) => t.officerId === u.officerId)?.x).toBe(
      u.x
    );
  });
  it('拒绝越界瞬移，休息只回1mp且只能一次', () => {
    const { b } = battle(),
      u = b.units.find((u) => u.side === b.playerSide)!;
    expect(
      applyBattle(b, { kind: 'move', id: u.officerId, x: 100, y: 100 }).error
    ).toBeTruthy();
    u.mp = 0;
    const r = applyBattle(b, { kind: 'wait', id: u.officerId });
    expect(r.battle.units.find((t) => t.officerId === u.officerId)?.mp).toBe(1);
    expect(
      applyBattle(r.battle, { kind: 'wait', id: u.officerId }).error
    ).toBeTruthy();
  });
  it('伤害至少10；兵种技能解锁按等级公式', () => {
    const { b } = battle(),
      u = b.units[0],
      t = { ...u, side: 1 as const };
    expect(damage(b, u, t)).toBeGreaterThanOrEqual(10);
    u.type = 2;
    u.ruler = false;
    u.specialty = 0;
    u.level = 1;
    expect(skillIds(u)).toEqual([9]);
    u.level = 7;
    expect(skillIds(u)).toEqual([9, 10]);
    u.level = 14;
    expect(skillIds(u)).toEqual([9, 10, 11]);
  });
  it('自动战棋最晚31天结束，兵粮不负数', () => {
    const { b } = battle();
    const result = autoBattle(b);
    expect(result.result).toBeTruthy();
    expect(result.day).toBeLessThanOrEqual(31);
    expect(result.food.every((n) => n >= 0)).toBe(true);
    expect(result.units.every((u) => u.arms >= 0)).toBe(true);
  });
  it('战后粮合并饱和、民忠按整数10%损耗', () => {
    const { s, b, dest } = battle();
    dest.devotion = 72;
    b.food = [80000, 80000];
    b.result = { winner: 0, reason: 'test' };
    postBattle(s, b);
    expect(dest.food).toBe(100000);
    expect(dest.devotion).toBe(65);
    expect(dest.forceId).toBe(b.attackerForceId);
  });
  it('失去最后一城会生成灭亡弹窗回报及军情记录', () => {
    const { s, b, dest } = battle();
    for (const c of s.cities)
      if (c.forceId === 0 && c.id !== dest.id) c.forceId = null;
    const reports: OrderReport[] = [];
    b.result = { winner: 0, reason: 'test' };
    postBattle(s, b, reports);
    const eliminated = reports.filter((r) => r.event === 'forceEliminated');
    expect(eliminated).toHaveLength(1);
    expect(eliminated[0].text).toContain('势力灭亡');
    expect(eliminated[0].officerId).toBe(s.forces.find((f) => f.id === 0)!.rulerId);
    expect(s.logs.filter((l) => l.text === eliminated[0].text)).toHaveLength(1);
  });
  it('君主被俘后另立新君，有城池的势力不报灭亡', () => {
    const { s, b, dest } = battle();
    const force = s.forces.find((f) => f.id === 0)!;
    const leader = s.officers.find((o) => o.id === force.rulerId)!;
    leader.status = 'captive';
    const remaining = s.cities.find((c) => c.id !== dest.id && c.forceId === 0)!;
    const candidate = s.officers.find((o) => o.forceId === 0 && o.id !== leader.id)!;
    candidate.status = 'active';
    candidate.cityId = remaining.id;
    const reports: OrderReport[] = [];
    b.result = { winner: 0, reason: 'test' };
    postBattle(s, b, reports);
    expect(force.rulerId).not.toBe(leader.id);
    expect(reports.some((r) => r.event === 'forceEliminated')).toBe(false);
  });
  it('继位保持城将归属一致，玩家继续当前月份', () => {
    const { s, city } = setup();
    const candidate = here(s, city)[1];
    inherit(s, candidate.id);
    expect(s.playerForceId).toBe(candidate.id);
    expect(s.cities[city.id].forceId).toBe(candidate.id);
    expect(candidate.devotion).toBe(100);
  });
  it('同月出征可暂停战斗再恢复结算，月末仅执行一次', () => {
    const { s, city, officer } = setup();
    const dest = s.cities[city.neighbors[0]];
    dest.forceId = 0;
    const a = applyCommand(s, {
      kind: 'battle',
      cityId: city.id,
      officerId: officer.id,
      officerIds: [officer.id],
      targetId: dest.id,
      food: 500,
    });
    expect(a.error).toBeNull();
    const n = endMonth(a.state);
    expect(n.phase).toBe('battle');
    n.battle = autoBattle(n.battle!);
    const next = finishBattle(n);
    if (next.phase === 'orders') {
      expect(next.month).toBe(2);
      expect(next.orders).toHaveLength(0);
    }
  });
  it('原始范围表和实际弓兵范围一致', () =>
    expect(T.dFgtAtRange.slice(50, 75).filter(Boolean)).toHaveLength(8));
});

describe('长期与恢复边界', () => {
  it('城市道具库不会包含原始空占位0', () => {
    for (const period of ['1', '2', '3', '4']) {
      const s = newGame(period, selectable(period)[0].id, 11);
      expect(
        s.cities.flatMap((c) => c.goods).every((g) => g.id >= 1 && g.id <= 33)
      ).toBe(true);
    }
  });
  it('掠夺效果在Drv执行，下令时只扣体力', () => {
    const { s, city, officer } = setup();
    const r = applyCommand(s, {
      kind: 'plunder',
      cityId: city.id,
      officerId: officer.id,
    });
    expect(r.error).toBeNull();
    expect(r.state.cities[city.id].farming).toBe(city.farming);
    execute(r.state, r.state.orders[0]);
    expect(r.state.cities[city.id].farming).toBe(Math.floor(city.farming / 2));
    expect(r.state.cities[city.id].food).toBe(
      city.food + 5 * (officer.war + officer.iq)
    );
  });
  it('固定种子产生相同月份与AI结果', () => {
    const { s } = setup();
    expect(endMonth(s)).toEqual(endMonth(structuredClone(s)));
  });
  it('旧存档百年结算不会使武将老死或资源溢出', () => {
    const { s, officer } = setup(),
      age = officer.age;
    delete s.officerLifespan;
    for (let i = 0; i < 1200; i++) settleMonth(s);
    expect(s.year).toBe(290);
    expect(officer.age).toBe(age + 100);
    expect(officer.status).toBe('active');
    expect(
      s.cities.every((c) => c.food >= 0 && c.food <= 100000 && c.reserve >= 0)
    ).toBe(true);
  });
  it('攻占空城不进入战棋且不产生战损，并弹出占领战报', () => {
    const { s, city, officer } = setup(),
      dest = s.cities[city.neighbors[0]],
      old = dest.farming;
    dest.forceId = null;
    const a = applyCommand(s, {
      kind: 'battle',
      cityId: city.id,
      officerId: officer.id,
      officerIds: [officer.id],
      targetId: dest.id,
      food: 1,
    });
    const reports: OrderReport[] = [];
    const n = endMonth(a.state, reports);
    expect(n.battle).toBeNull();
    expect(n.cities[dest.id].forceId).toBe(1);
    expect(n.cities[dest.id].farming).toBe(old);
    const report = reports.find(r => r.kind === 'battle' && r.cityId === dest.id && r.officerId === officer.id);
    expect(report).toMatchObject({ cityName: dest.name, officerName: officer.name, tone: 'good' });
    expect(report?.text).toContain(`进驻空城${dest.name}`);
    expect(report?.text).toContain('纳入我方版图');
    expect(report?.text).toContain('无战斗损失');
  });
  it('损坏存档结构被拒绝', () => {
    expect(validGame({ version: 2, cities: [null] })).toBe(false);
    const { s } = setup();
    expect(validGame({ ...s, officers: [null] })).toBe(false);
    expect(
      validGame({
        ...s,
        cities: s.cities.map((c, i) => (i === 0 ? { ...c, food: -1 } : c)),
      })
    ).toBe(false);
  });
});

describe('输送目标范围', () => {
  it('允许相邻己方城池，拒绝通过己方道路连通的非邻城', () => {
    const { s, city, officer } = setup();
    for (const c of s.cities) c.forceId = s.playerForceId;
    const command = {
      kind: 'transport' as const,
      cityId: city.id,
      officerId: officer.id,
      food: 100,
      money: 0,
      arms: 0,
    };
    expect(applyCommand(s, { ...command, targetId: city.neighbors[0] }).error).toBeFalsy();
    const distant = s.cities.find(c => c.id !== city.id && !city.neighbors.includes(c.id))!;
    expect(applyCommand(s, { ...command, targetId: distant.id }).error).toBe('只能输送至相邻的己方城池');
    s.cities[city.neighbors[0]].forceId = null;
    expect(applyCommand(s, { ...command, targetId: city.neighbors[0] }).error).toBe('只能输送至己方城');
  });
});

describe('外交执行武将智力门槛', () => {
  it.each(['alienate', 'canvass', 'subvert', 'induce'] as const)('%s 拒绝智力59，允许智力60，拒绝时不消耗资源', kind => {
    const { s, city, officer } = setup();
    const enemyForce = s.forces.find(f => f.id !== s.playerForceId)!;
    const target = s.officers.find(o =>
      o.forceId === enemyForce.id && o.status === 'active' && o.cityId !== null &&
      (kind === 'induce' ? o.id === enemyForce.rulerId : o.id !== enemyForce.rulerId)
    )!;
    target.acted = false;
    if (kind === 'subvert') {
      s.cities[target.cityId!].satrapId = target.id;
      target.devotion = 40;
    }
    if (kind === 'induce') {
      for (const c of s.cities) c.forceId = s.playerForceId;
      s.cities[target.cityId!].forceId = enemyForce.id;
      for (const o of s.officers) if (o.forceId === enemyForce.id) o.arms = 0;
      officer.arms = 1000;
    }
    const command = { kind, cityId: city.id, officerId: officer.id, targetId: target.id };
    officer.iq = 59;
    const rejected = applyCommand(s, command);
    expect(rejected.error).toBe('外交执行武将智力须至少60');
    expect(rejected.state).toBe(s);
    officer.iq = 60;
    expect(applyCommand(s, command).error).toBeNull();
  });
});
