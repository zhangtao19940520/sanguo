import type { GameState, ID, IncomeReport, LogEntry } from './types';
import { log } from './combat';
import { chance, randInt } from './rng';
import { runAiTurn, resumeAiTurn, type AiContinuation } from './ai';
import { officersDebut } from '../data/officersDebut';
import { inferUnitType } from './units';
import type { Encounter } from './battle/types';

const TAX_MONTH = 7;
const HARVEST_MONTH = 10;
const MAX_LOGS = 300;
/* 人才补充阀：在编+在野武将低于此数时，每年年初生成 1-2 名随机在野武将，防超长局人才枯竭 */
const TALENT_FLOOR = 120;
const RANDOM_SURNAMES = '赵钱孙李周吴郑王冯陈褚卫蒋沈韩杨朱秦尤许何吕施张孔曹严华金魏陶姜戚谢邹喻柏水窦章';
const RANDOM_GIVEN = '龙虎威雄杰豪毅刚强勇忠义智信仁德睿博文韬武略安邦栋梁骏逸';

export function forceAlive(s: GameState, forceId: ID): boolean {
  return s.cities.some((c) => c.forceId === forceId);
}

export function endTurn(state: GameState, allAi = false): GameState {
  return endTurnWithReport(state, allAi).state;
}

/* 在裁剪历史日志前收集本回合事件，避免历史记录达到上限后漏掉战报。 */
export function endTurnWithReport(state: GameState, allAi = false): { state: GameState; events: LogEntry[]; income: IncomeReport | null } {
  const s = structuredClone(state);
  const previousLogCount = s.logs.length;
  for (const force of s.forces) {
    if ((allAi || force.id !== s.playerForceId) && forceAlive(s, force.id)) runAiTurn(s, force.id);
  }
  return finishMonth(s, previousLogCount, allAi);
}

export interface TurnProgress { nextForce: number; logStart: number; redeploy?: AiContinuation | null }

/** Advance each force once, yielding at a player defense without settling the month. */
export function advanceInteractiveTurn(state: GameState, progress?: TurnProgress): {
  state: GameState; progress: TurnProgress | null; encounter: Encounter | null; events: LogEntry[]; income: IncomeReport | null;
} {
  if (state.over !== 'playing') return { state, progress: null, encounter: null, events: [], income: null };
  const s = structuredClone(state);
  const cursor: TurnProgress = progress ? { ...progress } : { nextForce: 0, logStart: s.logs.length };
  if (cursor.redeploy) { resumeAiTurn(s, cursor.redeploy); cursor.redeploy = null; }
  for (; cursor.nextForce < s.forces.length;) {
    const force = s.forces[cursor.nextForce++];
    let encounter: Encounter | null = null;
    if (force.id !== s.playerForceId && forceAlive(s, force.id)) cursor.redeploy = runAiTurn(s, force.id, (request) => { encounter = request; });
    if (encounter) return { state: s, progress: cursor, encounter, events: [], income: null };
    checkEnd(s);
    if (s.over !== 'playing') break;
  }
  const result = finishMonth(s, cursor.logStart, false);
  return { ...result, progress: null, encounter: null };
}

function finishMonth(s: GameState, previousLogCount: number, allAi: boolean): { state: GameState; events: LogEntry[]; income: IncomeReport | null } {
  const income = settleMonth(s);
  s.month += 1;
  if (s.month > 12) {
    s.month = 1;
    s.year += 1;
  }
  for (const o of s.officers) o.acted = false;
  for (const c of s.cities) c.recruited = false;
  if (!allAi) checkEnd(s);
  const events = s.logs.slice(previousLogCount);
  s.logs = s.logs.slice(-MAX_LOGS);
  return { state: s, events, income };
}

/* 人才注入：史实武将按年登场（hidden 隐居，需搜索）+ 低水位随机补充 */
function spawnRandomTalent(s: GameState): void {
  const city = s.cities[randInt(s, 0, s.cities.length - 1)];
  let name = '';
  do {
    const sn = RANDOM_SURNAMES[randInt(s, 0, RANDOM_SURNAMES.length - 1)];
    const len = randInt(s, 1, 2);
    let gn = '';
    for (let i = 0; i < len; i++) gn += RANDOM_GIVEN[randInt(s, 0, RANDOM_GIVEN.length - 1)];
    name = sn + gn;
  } while (s.officers.some((o) => o.name === name));
  s.officers.push({
    id: s.officers.length,
    name,
    forceId: null,
    cityId: city.id,
    status: 'free',
    loyalty: 50,
    acted: false,
    leadership: randInt(s, 40, 85),
    war: randInt(s, 40, 85),
    intelligence: randInt(s, 40, 85),
    politics: randInt(s, 40, 85),
    charm: randInt(s, 40, 85),
    unitType: inferUnitType({ name, war: 50, intelligence: 50, politics: 50 }),
    troops: 0,
    birthYear: s.year - 17,
    deathYear: s.year - 17 + randInt(s, 50, 75),
  });
  log(s, 'event', `${name}投奔${city.name}。`);
}

function settleDebut(s: GameState): void {
  for (const d of officersDebut) {
    if (s.year >= d.year && !s.officers.some((o) => o.name === d.name)) {
      const city = s.cities.find((c) => c.name === d.city);
      if (!city) continue;
      s.officers.push({
        id: s.officers.length,
        name: d.name,
        forceId: null,
        cityId: city.id,
        status: 'hidden',
        loyalty: 50,
        acted: false,
        leadership: d.leadership,
        war: d.war,
        intelligence: d.intelligence,
        politics: d.politics,
        charm: d.charm,
        unitType: inferUnitType({ name: d.name, war: d.war, intelligence: d.intelligence, politics: d.politics }),
        troops: 0,
        birthYear: d.year - 17,
        deathYear: d.year - 17 + 65,
      });
      log(s, 'event', `听闻${d.name}隐居于${city.name}。`);
    }
  }
  // 补充阀在每年 1 月结算检查（月结时月份尚未推进，故见 1 即年初）
  if (s.month === 1) {
    const talent = s.officers.filter((o) => o.status === 'active' || o.status === 'free').length;
    if (talent < TALENT_FLOOR) {
      const n = randInt(s, 1, 2);
      for (let i = 0; i < n; i++) spawnRandomTalent(s);
    }
  }
}

function settleMonth(s: GameState): IncomeReport | null {
  const income: IncomeReport | null = s.month === TAX_MONTH || s.month === HARVEST_MONTH
    ? { kind: s.month === TAX_MONTH ? 'tax' : 'harvest', year: s.year, month: s.month, cities: [], total: 0 }
    : null;
  settleDebut(s);
  for (const c of s.cities) {
    if (c.forceId === null) continue;
    c.food -= Math.ceil(c.troops * 0.06);
    if (c.food < 0) {
      const deserters = Math.min(c.troops, Math.ceil(-c.food / 2));
      c.troops -= deserters;
      c.food = 0;
      if (deserters > 0) log(s, 'event', `${c.name}粮草耗尽，${deserters}名士兵逃亡。`);
    }
  }

  for (const o of s.officers) {
    if (o.status === 'active' && o.forceId !== null) {
      if (s.cities[o.cityId].security < 40 && o.loyalty > 0) o.loyalty -= 1;
      if (o.loyalty < 25 && !isRuler(s, o.id) && chance(s, 0.12)) {
        log(s, 'event', `${o.name}对${s.forces[o.forceId].name}心灰意冷，挂印而去。`);
        o.status = 'free';
        o.forceId = null;
        o.loyalty = 50;
        o.troops = 0;
      }
    } else if (o.status === 'captive') {
      o.loyalty = Math.max(5, o.loyalty - 3);
      // 低忠诚俘虏概率脱走：引擎不记录俘虏出身势力，统一逃亡为在野（越狱流亡叙事）
      if (o.loyalty < 15 && chance(s, 0.1)) {
        o.status = 'free';
        o.forceId = null;
        o.loyalty = 50;
        o.troops = 0;
        log(s, 'event', `${o.name}寻机脱走，流亡于${s.cities[o.cityId].name}。`);
      }
    }
  }

  if (s.month === TAX_MONTH) {
    for (const c of s.cities) {
      if (c.forceId === null) continue;
      const amount = Math.round(c.commerce * 2);
      c.gold += amount;
      if (income && c.forceId === s.playerForceId) {
        income.cities.push({ cityId: c.id, name: c.name, amount });
        income.total += amount;
      }
    }
    log(s, 'tax', '七月征税：各城按商业入库税金。');
  }
  if (s.month === HARVEST_MONTH) {
    for (const c of s.cities) {
      if (c.forceId === null) continue;
      const harvest = Math.round(c.agriculture * 6);
      c.food += harvest;
      if (income && c.forceId === s.playerForceId) {
        income.cities.push({ cityId: c.id, name: c.name, amount: harvest });
        income.total += harvest;
      }
    }
    log(s, 'tax', '十月秋收：各城按农业入库粮草。');
  }

  if (income && income.cities.length > 0) {
    const resource = income.kind === 'tax' ? '税金' : '粮草';
    log(s, 'tax', `我方${resource}入库 +${income.total.toLocaleString('zh-CN')}（${income.cities.map((c) => `${c.name} +${c.amount.toLocaleString('zh-CN')}`).join('、')}）。`);
  }

  for (const o of s.officers) {
    if (o.status === 'dead') continue;
    const age = s.year - o.birthYear;
    let p = 0;
    if (age >= 55) p += (age - 55) * 0.004;
    if (s.year >= o.deathYear) p += 0.02;
    if (p > 0 && chance(s, Math.min(p, 0.15))) {
      o.status = 'dead';
      o.troops = 0;
      log(s, 'event', `${o.name}病逝。`);
      if (o.forceId !== null) {
        const force = s.forces[o.forceId];
        if (force.rulerId === o.id) succeedRuler(s, force.id);
      }
    }
  }

  for (const f of s.forces) {
    if (!forceAlive(s, f.id)) continue;
    const hasOfficers = s.officers.some((o) => o.status === 'active' && o.forceId === f.id);
    if (!hasOfficers) {
      for (const c of s.cities) if (c.forceId === f.id) c.forceId = null;
      log(s, 'system', `${f.name}群龙无首，各地自立。`);
    }
  }

  for (const f of s.forces) {
    if (forceAlive(s, f.id)) continue;
    let hadMembers = false;
    for (const o of s.officers) {
      if (o.forceId === f.id && (o.status === 'active' || o.status === 'captive')) {
        o.status = 'free';
        o.forceId = null;
        o.loyalty = 50;
        hadMembers = true;
      }
    }
    if (hadMembers) log(s, 'system', `${f.name}势力灭亡。`);
  }
  return income;
}

function isRuler(s: GameState, officerId: ID): boolean {
  const o = s.officers[officerId];
  return o.forceId !== null && s.forces[o.forceId].rulerId === o.id;
}

/* 君主继承：在编武将中按 统率+魅力 最高者继任；无嗣则势力瓦解（城池尽数自立）。
   战斗阵亡与自然病故共用此入口 */
export function succeedRuler(s: GameState, forceId: ID): void {
  const force = s.forces[forceId];
  const heirs = s.officers.filter((o) => o.status === 'active' && o.forceId === forceId);
  if (heirs.length === 0) {
    for (const c of s.cities) if (c.forceId === forceId) c.forceId = null;
    log(s, 'system', `${force.name}君主驾崩且无继承人，势力瓦解，城池尽数自立。`);
    return;
  }
  heirs.sort((a, b) => b.leadership + b.charm - (a.leadership + a.charm));
  force.rulerId = heirs[0].id;
  log(s, 'event', `${heirs[0].name}继任${force.name}君主。`);
}

export function checkEnd(s: GameState) {
  if (s.over !== 'playing') return;
  if (!forceAlive(s, s.playerForceId)) {
    s.over = 'lose';
    log(s, 'system', '你的势力灭亡了。');
    return;
  }
  const rivals = s.forces.filter((f) => f.id !== s.playerForceId && forceAlive(s, f.id));
  if (rivals.length === 0) {
    s.over = 'win';
    log(s, 'system', '天下一统！');
  }
}
