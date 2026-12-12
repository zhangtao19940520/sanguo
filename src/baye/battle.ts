import { skillWeather } from './skillWeather';
import { chance, randInt } from "../engine/rng";
import { terrainCombatModifiers } from "./terrain";
import {
  data,
  T,
  armsType,
  capacity,
  here,
  ruler,
  sat,
  stateNames,
} from "./data";
import type { Game, Order, Battle, Unit, BattleCommand, BattleEvent } from "./types";
export function terrain(tile: number) {
  return tile === 1
    ? 1
    : tile === 2
    ? 0
    : tile === 3
    ? 5
    : tile === 4
    ? 4
    : tile === 5
    ? 3
    : tile >= 6 && tile <= 15
    ? 2
    : tile === 41
    ? 6
    : tile >= 16 && tile <= 45
    ? 7
    : -1;
}
export const grid = (b: Battle) => data.maps[b.mapId].tile_grid;
export const land = (b: Battle, u: { x: number; y: number }) =>
  terrain(grid(b)[u.y]?.[u.x] ?? 0);
export function skillIds(u: Unit) {
  const list = T.dFgtJNArray
    .slice(u.type * 10, u.type * 10 + 10)
    .filter(Boolean);
  return [
    ...new Set(
      [
        u.specialty,
        u.ruler ? 30 : 0,
        ...list.slice(0, Math.floor((list.length * u.level) / 21) + 1),
      ].filter(Boolean)
    ),
  ];
}
export function startBattle(s: Game, o: Order, defenderIds?: number[]): Battle {
  const dest = s.cities[o.targetId!],
    from = s.cities[o.cityId],
    defenders = here(s, dest)
      .sort((a, b) => b.arms - a.arms)
      .slice(0, 10);
  const map = data.maps[dest.mapId].tile_grid,
    idx = map.flat().indexOf(3),
    city = { x: idx % 32, y: Math.floor(idx / 32) };
  const dx = Math.sign(from.x - dest.x),
    dy = Math.sign(from.y - dest.y),
    dir = [
      [0, -1],
      [1, -1],
      [1, 0],
      [1, 1],
      [0, 1],
      [-1, 1],
      [-1, 0],
      [-1, -1],
    ].findIndex(([x, y]) => x === dx && y === dy);
  const way = dir < 0 ? 3 : dir,
    bases = [
      [14, 0],
      [27, 2],
      [27, 14],
      [27, 27],
      [14, 27],
      [2, 27],
      [2, 14],
      [0, 0],
    ],
    base = bases[way];
  const units: Unit[] = [];
  for (const side of [0, 1] as const) {
    const ids =
      side === 0
        ? o.officerIds ?? [o.officerId]
        : defenderIds ?? defenders.map((o) => o.id);
    ids.forEach((id, i) => {
      const p = s.officers.find((o) => o.id === id)!;
      const type = armsType(p),
        off = T.dFgtIntPos.slice((side === 0 ? way : 8) * 20);
      const mp = Math.floor(
        ((Math.floor(p.iq * 0.8) + Math.floor(Math.sqrt(p.war) / 2) + p.level) *
          p.thew) /
          100
      );
      units.push({
        officerId: id,
        name: p.name,
        side,
        x: (side === 0 ? base[0] : city.x - 2) + off[i * 2],
        y: (side === 0 ? base[1] : city.y - 2) + off[i * 2 + 1],
        arms: p.arms,
        initialArms: p.arms,
        war: p.war,
        iq: p.iq,
        level: p.level,
        experience: p.experience,
        type,
        mp,
        maxMp: mp,
        hp: Math.floor(
          ((Math.floor(p.war * 0.8) + Math.floor(p.iq * 0.3) + p.level) *
            p.thew) /
            100
        ),
        move: Math.min(
          8,
          data.constants.move[type] +
            p.equip.reduce(
              (v, id) => v + (data.goods.find((g) => g.id === id)?.move ?? 0),
              0
            )
        ),
        state: p.arms && p.thew ? 0 : 8,
        acted: false,
        origin: null,
        specialty: p.specialty,
        ruler: ruler(s, p.forceId)?.rulerId === p.id,
      });
    });
  }
  const b: Battle = {
    cityId: dest.id,
    fromCityId: from.id,
    attackerForceId: o.forceId,
    defenderForceId: dest.forceId,
    playerSide: o.forceId === s.playerForceId ? 0 : 1,
    units,
    mapId: dest.mapId,
    day: 0,
    weather: 3,
    food: [o.food ?? 0, dest.food],
    rngState: s.rngState,
    result: null,
    logs: [`${dest.name}之战 · 第一出征将为攻方主将`],
    intelligence: false,
  };
  beginDay(b);
  checkEnd(b);
  return b;
}
export function reachable(b: Battle, u: Unit): Map<string, number> {
  const out = new Map<string, number>([
      [`${u.x},${u.y}`, u.state === 3 ? 1 : u.move],
    ]),
    q = [{ x: u.x, y: u.y }];
  if (u.acted || u.origin || [1, 6, 8].includes(u.state)) return new Map();
  for (let i = 0; i < q.length; i++) {
    const p = q[i],
      power = out.get(`${p.x},${p.y}`)!;
    if (power < 2) continue;
    for (const [dx, dy] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ]) {
      const x = p.x + dx,
        y = p.y + dy;
      if (
        x < 0 ||
        x >= 32 ||
        y < 0 ||
        y >= 32 ||
        Math.abs(x - u.x) > 7 ||
        Math.abs(y - u.y) > 7
      )
        continue;
      if (
        b.units.some(
          (t) => t.side !== u.side && t.state !== 8 && t.x === x && t.y === y
        )
      )
        continue;
      const r = T.dFgtLandR[u.type * 46 + grid(b)[y][x]];
      if (!r) continue;
      const cost = r - 128;
      if (power <= cost) continue;
      const zoc =
          u.state !== 4 &&
          b.units.some(
            (t) =>
              t.side !== u.side &&
              t.state !== 8 &&
              Math.abs(t.x - x) + Math.abs(t.y - y) === 1
          ),
        left = zoc ? 1 : power - cost;
      const key = `${x},${y}`;
      if ((out.get(key) ?? 0) < left) {
        out.set(key, left);
        q.push({ x, y });
      }
    }
  }
  for (const t of b.units)
    if (t !== u && t.state !== 8) out.delete(`${t.x},${t.y}`);
  return out;
}
export function inRange(a: Unit, t: Unit, matrix: number[], size: number) {
  const dx = t.x - a.x,
    dy = t.y - a.y,
    r = Math.floor(size / 2);
  return (
    Math.abs(dx) <= r && Math.abs(dy) <= r && !!matrix[(dy + r) * size + dx + r]
  );
}
export const canAttack = (u: Unit, t: Unit) =>
  u.side !== t.side &&
  t.state !== 8 &&
  inRange(u, t, T.dFgtAtRange.slice(u.type * 25, u.type * 25 + 25), 5);
/** 普攻射程的全部有效格，包括空格；与结算共用原版射程表。 */
export function attackRangeCells(u: Pick<Unit, 'x' | 'y' | 'type'>) {
  const matrix = T.dFgtAtRange.slice(u.type * 25, u.type * 25 + 25);
  const cells: { x: number; y: number }[] = [];
  matrix.forEach((value, index) => {
    const x = u.x + index % 5 - 2, y = u.y + Math.floor(index / 5) - 2;
    if (value && x >= 0 && x < 32 && y >= 0 && y < 32) cells.push({ x, y });
  });
  return cells;
}
function attr(b: Battle, u: Unit, def = false) {
  const modifiers = terrainCombatModifiers(u.type, land(b, u));
  let n = Math.floor(
    (def ? u.iq : u.war) *
      (u.level + 10) *
      (def ? data.constants.defence[u.type] : data.constants.attack[u.type])
  );
  n = Math.floor(n * modifiers.attack);
  return def ? Math.floor(n * modifiers.terrainDefence) : n;
}
export const attackPower = (b: Battle, u: Unit) => attr(b, u);
export const defence = (b: Battle, u: Unit) => attr(b, u, true);
export function damage(b: Battle, u: Unit, t: Unit) {
  const base = Math.floor(
    (attackPower(b, u) / Math.max(1, defence(b, t))) * Math.floor(u.arms / 8)
  );
  return sat(Math.floor(base * data.constants.subdue[u.type][t.type]) + 10);
}
function exp(u: Unit, t: Unit, n: number, kill = false): number {
  let amount =
    Math.max(0, Math.floor(Math.sqrt(n) / 4) - (u.level - t.level)) + 2;
  if (kill) amount += u.level < t.level ? 24 : u.level === t.level ? 16 : 8;
  u.experience = (u.experience + amount) % 256;
  return amount;
}
/* 经验提示事件：原版仅玩家方行动后弹「获得经验：N」（9588 player_turn.c:332-337），
   且先于升级/击溃检查；敌方行动与自动战斗不产出。 */
function expEvent(b: Battle, u: Unit, amount: number, ev?: BattleEvent[]) {
  if (ev && amount > 0 && u.side === b.playerSide)
    ev.push({ kind: "exp", unit: u.officerId, amount });
}
function attack(b: Battle, u: Unit, t: Unit, ev?: BattleEvent[]) {
  const d = Math.min(t.arms, damage(b, u, t));
  t.arms -= d;
  const gained = exp(u, t, d, !t.arms);
  b.logs.push(`${u.name}攻击${t.name}，损兵${d}`);
  ev?.push({
    kind: "attack",
    actor: u.officerId,
    target: t.officerId,
    damage: d,
    killed: !t.arms,
    actorType: u.type,
    targetType: t.type,
    targetLand: land(b, t),
  });
  expEvent(b, u, gained, ev);
  if (!t.arms) {
    t.state = 8;
    ev?.push({ kind: "defeat", unit: t.officerId });
  }
}
export function skillError(
  b: Battle,
  u: Unit,
  id: number,
  t?: Unit
): string | null {
  const sk = data.skills.find((s) => s.id === id);
  if (!sk || !skillIds(u).includes(id)) return "尚未习得";
  if (u.state === 2) return "禁咒中";
  if (id === 22 && b.weatherChangeDay?.[u.side] === b.day) return "今日已天变";
  if (u.mp < sk.ef.useMp) return "技力不足";
  if (!Object.values(sk.ef.weather)[b.weather - 1]) return "天气不符";
  if (!Object.values(sk.ef.oland)[land(b, u)]) return "自身地形不符";
  if ([22, 30].includes(id)) return null;
  if (!t) return "请选择目标";
  if (t.state === 8 || (sk.ef.aim & 1 ? t.side !== u.side : t.side === u.side))
    return "目标阵营不符";
  if (
    !Object.values(sk.ef.eland)[land(b, t)] ||
    !Object.values(sk.ef.earm)[t.type]
  )
    return "目标地形或兵种不符";
  if (!inRange(u, t, sk.range_9x9.flat(), 9)) return "目标不在技能范围";
  return null;
}
type SkillStats = Pick<Unit, 'iq' | 'level'>;
export function baseSkillChance(u: SkillStats, t: SkillStats) {
  return Math.min(1, (Math.floor((u.iq + u.level + 5) / 2) + 1) / (t.iq + t.level + 25));
}

export function skillSuccessChance(u: SkillStats, t: SkillStats, id: number, weather: number) {
  if (id === 22 || id === 30) return 1;
  const { points, power } = skillWeather(id, weather);
  if (!power) return 0;
  return Math.max(.05, Math.min(.95, baseSkillChance(u, t) + points / 100));
}

export function skillAmounts(b: Battle, u: Unit, p: Unit, id: number) {
  const { ef } = data.skills.find(s => s.id === id)!;
  if (id === 27) {
    const hurt = b.units.filter(a => canJoinSiege(a, u, p))
      .reduce((sum, a) => sum + damage(b, a, p), 0);
    return { hurt, burn: 0 };
  }
  const factors = [
    Object.values(ef.weather)[b.weather - 1],
    Object.values(ef.earm)[p.type],
    Object.values(ef.eland)[land(b, p)],
    Object.values(ef.oland)[land(b, u)],
  ];
  const scale = (base: number) => factors.reduce((v, f) => Math.floor(v * f / 100), base);
  return { hurt: scale(ef.power), burn: scale(ef.destroy) };
}

export const formatSkillChance = (chance: number) => `${Math.round(chance * 1000) / 10}%`;

function canJoinSiege(a: Unit, u: Unit, t: Unit) {
  return a.side === u.side &&
        a.state !== 8 &&
        [
          [-1, 0],
          [-1, 1],
          [0, 1],
        ].some(([x, y]) => a.x === t.x + x && a.y === t.y + y);
}

function skill(b: Battle, u: Unit, id: number, t?: Unit, ev?: BattleEvent[]) {
  const sk = data.skills.find((s) => s.id === id)!;
  u.mp -= sk.ef.useMp;
  if (id === 22) {
    b.weather = (b.weather - 1 + randInt(b, 1, 4)) % 5 + 1;
    (b.weatherChangeDay ??= {})[u.side] = b.day;
    u.experience = (u.experience + 8) % 256;
    b.logs.push(`${u.name}施展天变`);
    ev?.push({ kind: "skill", actor: u.officerId, skill: id, failed: false, deltas: [], weather: b.weather });
    expEvent(b, u, 8, ev);
    return;
  }
  if (id === 30) {
    b.intelligence = true;
    u.experience = (u.experience + 8) % 256;
    b.logs.push(`${u.name}侦知敌军粮草`);
    ev?.push({ kind: "skill", actor: u.officerId, skill: id, failed: false, deltas: [], intelligence: true });
    expEvent(b, u, 8, ev);
    return;
  }
  if (!t) return;
  if (!chance(b, skillSuccessChance(u, t, id, b.weather))) {
    b.logs.push(`${u.name}施展${sk.name}失败`);
    ev?.push({ kind: "skill", actor: u.officerId, target: t.officerId, skill: id, failed: true, deltas: [] });
    return;
  }
  if (id === 27) {
    const before = u.experience,
      beforeArms = t.arms;
    let attackers = 0,
      gained = 0;
    for (const a of b.units)
      if (canJoinSiege(a, u, t)) {
        attackers++;
        const d = Math.min(t.arms, damage(b, a, t));
        t.arms -= d;
        gained += exp(u, t, d, !t.arms);
      }
    /* 围攻总经验减半；原版经验为 U8，减半后仍须 %256 回绕。 */
    const half = Math.floor(gained / 2);
    u.experience = (before + half) % 256;
    b.logs.push(
      `${u.name}施展围攻，${attackers}支部队合击${t.name}，损兵${
        beforeArms - t.arms
      }`
    );
    ev?.push({
      kind: "skill",
      actor: u.officerId,
      skill: id,
      target: t.officerId,
      failed: false,
      deltas: [{ id: t.officerId, amount: beforeArms - t.arms, heal: false }],
    });
    expEvent(b, u, half, ev);
    if (!t.arms) {
      t.state = 8;
      ev?.push({ kind: "defeat", unit: t.officerId });
    }
    return;
  }
  const targets = [t];
  if (sk.ef.aim & 2)
    for (const p of b.units)
      if (
        p !== t &&
        (sk.ef.aim & 4 ||
          (p.state !== 8 &&
            (sk.ef.aim & 1 ? p.side === u.side : p.side !== u.side) &&
            inRange(t, p, sk.range_9x9.flat(), 9) &&
            Object.values(sk.ef.eland)[land(b, p)] &&
            Object.values(sk.ef.earm)[p.type]))
      )
        targets.push(p);
  const deltas: { id: number; amount: number; heal: boolean }[] = [];
  const stateChanges: { id: number; from: number; to: number }[] = [];
  const foodSide = u.side === 0 ? 1 : 0;
  const foodBefore = b.food[foodSide];
  const defeated: number[] = [];
  let gained = 0;
  for (const p of targets) {
    const { hurt, burn } = skillAmounts(b, u, p, id),
      before = p.arms,
      beforeState = p.state;
    p.arms =
      sk.ef.aim & 1 ? Math.min(capacity(p), p.arms + hurt) : sat(p.arms - hurt);
    if (p.state !== 8) p.state = p.arms ? sk.ef.state : 8;
    if (p.state !== beforeState) stateChanges.push({ id: p.officerId, from: beforeState, to: p.state });
    if (p.state === 8 && beforeState !== 8) defeated.push(p.officerId);
    b.food[u.side === 0 ? 1 : 0] = sat(b.food[u.side === 0 ? 1 : 0] - burn);
    gained += exp(u, p, Math.abs(before - p.arms));
    deltas.push({
      id: p.officerId,
      amount: Math.abs(before - p.arms),
      heal: !!(sk.ef.aim & 1),
    });
    b.logs.push(
      `${u.name} · ${sk.name} → ${p.name} ${
        sk.ef.aim & 1 ? "+" : "−"
      }${Math.abs(before - p.arms)}${burn ? "，烧粮" + burn : ""} · 状态：${
        stateNames[p.state]
      }`
    );
  }
  ev?.push({ kind: "skill", actor: u.officerId, target: t.officerId, skill: id, failed: false, deltas,
    stateChanges, foodLoss: { side: foodSide, amount: foodBefore - b.food[foodSide] } });
  expEvent(b, u, gained, ev);
  for (const id of defeated) ev?.push({ kind: "defeat", unit: id });
}
export function checkEnd(b: Battle) {
  if (b.result) return;
  const main = b.units.find((u) => u.side === 0);
  if (!main || main.state === 8) {
    b.result = { winner: 1, reason: "攻方主将被击溃" };
    return;
  }
  for (const side of [0, 1] as const)
    if (!b.units.some((u) => u.side === side && u.state !== 8)) {
      b.result = { winner: side === 0 ? 1 : 0, reason: "全军击溃" };
      return;
    }
}
function finishAction(b: Battle, u: Unit, ev?: BattleEvent[]) {
  u.acted = true;
  u.origin = null;
  if (u.experience >= 100) {
    u.experience -= 100;
    const from = u.level;
    u.level = Math.min(20, u.level + 1);
    if (u.level > from)
      ev?.push({ kind: "levelup", unit: u.officerId, from, to: u.level });
  }
  for (const t of b.units)
    if ((!t.arms || !t.hp) && t.state !== 8) {
      t.state = 8;
      ev?.push({ kind: "defeat", unit: t.officerId });
    }
  checkEnd(b);
  if (!b.result && u.side === 0 && land(b, u) === 5)
    b.result = { winner: 0, reason: "攻方占领城池" };
}
// 用预计损兵或恢复量比较合法目标，状态效果折算为兵力价值。
export function bestBattleSkill(b: Battle, u: Unit) {
  let best: { id: number; target: Unit; score: number } | undefined;
  for (const id of skillIds(u)) {
    if (id === 22 || id === 30) continue;
    const { ef } = data.skills.find(s => s.id === id)!;
    for (const target of b.units) {
      if (skillError(b, u, id, target)) continue;
      const { hurt, burn } = skillAmounts(b, u, target, id);
      const troops = ef.aim & 1 ? Math.max(0, Math.min(hurt, capacity(target) - target.arms))
        : Math.min(hurt, target.arms);
      const status = ef.state && target.state !== ef.state ? Math.min(500, target.arms) : 0;
      const score = skillSuccessChance(u, target, id, b.weather) * (troops + status + burn);
      if (score > (best?.score ?? 0)) best = { id, target, score };
    }
  }
  return best;
}

function beginDay(b: Battle) {
  b.day++;
  if (b.day > 30) {
    b.result = { winner: 1, reason: "第31天守方胜" };
    return;
  }
  b.weather = randInt(b, 1, 5);
  b.intelligence = false;
  if (!b.food[1]) b.result = { winner: 0, reason: "守方粮尽" };
  if (!b.food[0]) b.result = { winner: 1, reason: "攻方粮尽" };
  // 双方同日断粮：按源码玩家方判负。
  if (!b.food[0] && !b.food[1])
    b.result = { winner: b.playerSide === 0 ? 1 : 0, reason: "双方粮尽" };
  for (const u of b.units) {
    u.acted = false;
    u.origin = null;
    if (u.state === 8) continue;
    const rec = randInt(b, 0, 59) < Math.floor(u.iq / 2);
    if (u.state === 6) u.arms -= Math.floor(u.arms / 8);
    if (
      ([1, 2, 3, 6].includes(u.state) && rec) ||
      ([4, 7].includes(u.state) && !rec)
    )
      u.state = 0;
  }
  b.logs.push(`第${b.day}天`);
}
export function aiSide(b: Battle, side: 0 | 1, ev?: BattleEvent[]) {
  const cityIdx = grid(b).flat().indexOf(3),
    city = { x: cityIdx % 32, y: Math.floor(cityIdx / 32) },
    main = b.units.find((u) => u.side === 0)!;
  const aim = side === 0 ? city : main;
  const list = b.units
    .filter((u) => u.side === side && !u.acted && ![1, 6, 8].includes(u.state))
    .sort(
      (a, c) =>
        Math.abs(a.x - aim.x) +
        Math.abs(a.y - aim.y) -
        (Math.abs(c.x - aim.x) + Math.abs(c.y - aim.y))
    );
  for (const u of list) {
    if (b.result) break;
    /* 原版 ai.c sango_battle_ai_choose_destination（0x81c01b68）三规则：
       ① 城格上的将不移动（据城而守）；② 攻城方可达城格直接进城（占城优先）；
       ③ 其余按可达格「最佳普攻预估伤害」选格（主将优先），全打不到才靠近目标点。
       评分临时置坐标预览（同原版 preview_skill_range），纯函数不耗 RNG；
       平分 tie-break 用确定性规则（原版 rand%10 的简化，见需求文档）。 */
    if (land(b, u) !== 5) {
      const moves = [...reachable(b, u).keys()].map((k) => {
        const [x, y] = k.split(",").map(Number);
        return { x, y };
      });
      let dest: { x: number; y: number } | undefined;
      if (side === 0 && moves.some((m) => m.x === city.x && m.y === city.y))
        dest = city;
      else {
        const ox = u.x,
          oy = u.y;
        let bestScore = -1,
          bestAim = Infinity,
          bestOrigin = Infinity;
        for (const m of moves) {
          u.x = m.x;
          u.y = m.y;
          let score = 0;
          for (const t of b.units) {
            if (t.side === u.side || t.state === 8 || !canAttack(u, t))
              continue;
            const s =
              side === 1 && t.officerId === main.officerId
                ? Number.MAX_SAFE_INTEGER
                : damage(b, u, t);
            if (s > score) score = s;
          }
          u.x = ox;
          u.y = oy;
          const dAim = Math.abs(m.x - aim.x) + Math.abs(m.y - aim.y),
            dOrigin = Math.abs(m.x - ox) + Math.abs(m.y - oy);
          if (
            score > bestScore ||
            (score === bestScore &&
              (score > 0
                ? dOrigin < bestOrigin ||
                  (dOrigin === bestOrigin && dAim < bestAim)
                : dAim < bestAim ||
                  (dAim === bestAim && dOrigin < bestOrigin)))
          ) {
            dest = m;
            bestScore = score;
            bestAim = dAim;
            bestOrigin = dOrigin;
          }
        }
      }
      if (dest && (dest.x !== u.x || dest.y !== u.y)) {
        const from = { x: u.x, y: u.y };
        u.x = dest.x;
        u.y = dest.y;
        ev?.push({ kind: "move", unit: u.officerId, from, to: { x: u.x, y: u.y } });
      }
    }
    let done = false;
    if (
      randInt(b, 0, 149) <= u.iq &&
      (u.type === 5 || randInt(b, 0, Math.max(1, u.arms) - 1) < capacity(u) / 2)
    ) {
      const choice = bestBattleSkill(b, u);
      if (choice) {
        skill(b, u, choice.id, choice.target, ev);
        done = true;
      }
    }
    if (!done) {
      const targets = b.units
        .filter((t) => canAttack(u, t))
        .sort((a, c) =>
          a.officerId === main.officerId
            ? -1
            : c.officerId === main.officerId
            ? 1
            : a.arms - c.arms
        );
      if (targets.length) attack(b, u, targets[0], ev);
      else u.mp = Math.min(u.maxMp, u.mp + 1);
    }
    finishAction(b, u, ev);
  }
}
export function applyBattle(
  b: Battle,
  c: BattleCommand
): { battle: Battle; error: string | null; events: BattleEvent[] } {
  const events: BattleEvent[] = [];
  if (b.result) return { battle: b, error: "战斗已结束", events };
  const n = structuredClone(b);
  let error: string | null = null;
  if (c.kind === "retreat") {
    n.result = { winner: n.playerSide === 0 ? 1 : 0, reason: "全军撤退" };
    return { battle: n, error: null, events };
  }
  if ("id" in c && n.units.some((u) => u.origin && u.officerId !== c.id))
    return { battle: b, error: "请先提交或撤销当前将领的移动", events };
  if (c.kind === "end") {
    for (const u of n.units)
      if (u.side === n.playerSide && !u.acted && ![1, 6, 8].includes(u.state)) {
        u.mp = Math.min(u.maxMp, u.mp + 1);
        finishAction(n, u, events);
      }
    if (!n.result) aiSide(n, n.playerSide === 0 ? 1 : 0, events);
    if (!n.result) {
      for (const side of [0, 1] as const)
        n.food[side] = sat(
          n.food[side] -
            Math.floor(
              Math.sqrt(
                n.units
                  .filter((u) => u.side === side && u.state !== 8)
                  .reduce((v, u) => v + u.arms, 0)
              ) / 3
            )
        );
      beginDay(n);
    }
  } else {
    const u = n.units.find((u) => u.officerId === c.id);
    if (!u || u.side !== n.playerSide || u.acted || [1, 6, 8].includes(u.state))
      return { battle: b, error: "该将无法行动", events: [] };
    if (c.kind === "move") {
      if (!reachable(n, u).has(`${c.x},${c.y}`))
        error = "无法到达或本次移动尚未提交";
      else {
        u.origin = { x: u.x, y: u.y };
        u.x = c.x;
        u.y = c.y;
      }
    } else if (c.kind === "undo") {
      if (u.origin) {
        u.x = u.origin.x;
        u.y = u.origin.y;
        u.origin = null;
      }
    } else if (c.kind === "wait") {
      u.mp = Math.min(u.maxMp, u.mp + 1);
      finishAction(n, u, events);
    } else {
      const t = n.units.find((u) => u.officerId === c.target);
      if (c.kind === "attack") {
        if (!t || !canAttack(u, t)) error = "目标不在普攻射程";
        else {
          attack(n, u, t, events);
          finishAction(n, u, events);
        }
      } else {
        error = skillError(n, u, c.skill!, t);
        if (!error) {
          skill(n, u, c.skill!, t, events);
          finishAction(n, u, events);
        }
      }
    }
  }
  n.logs = n.logs.slice(-150);
  return error ? { battle: b, error, events: [] } : { battle: n, error: null, events };
}
export function autoBattle(b: Battle): Battle {
  const n = structuredClone(b);
  while (!n.result) {
    aiSide(n, n.playerSide);
    if (!n.result) aiSide(n, n.playerSide === 0 ? 1 : 0);
    if (!n.result) {
      for (const side of [0, 1] as const)
        n.food[side] = sat(
          n.food[side] -
            Math.floor(
              Math.sqrt(
                n.units
                  .filter((u) => u.side === side && u.state !== 8)
                  .reduce((v, u) => v + u.arms, 0)
              ) / 3
            )
        );
      beginDay(n);
    }
  }
  return n;
}
