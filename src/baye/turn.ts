import { randInt, pick, chance } from '../engine/rng';
import { CITY_RESOURCE_LIMIT, addLog, here, ruler, sat, T, capacity, colors } from './data';
import { make, execute, DIPLOMACY_MIN_IQ } from './strategy';
import { induceStrength, SUBVERT_DEVOTION_LIMIT } from './diplomacy';
import { cityTravelMonths } from './travel';
import { delegateCorps, refreshCorps, automaticDefense } from './corps';
import { autoBattle, startBattle } from './battle';
import { ensurePopulationMonth, newPopulationMonth, naturalGrowth, populationIncomeFactor, disasterPopulationLoss, recruitMax, recruitPopulation } from './population';
import type { Game, Officer, Battle, OrderReport, IncomeEntry, DisasterEntry } from './types';
import { updateSatraps } from './satrap';
import { cityMonthlyUpkeep } from './upkeep';
import { officerDeath, oldAgeDeathChance } from './officerDeath';
export { updateSatraps } from './satrap';
const aiDifficulty = {
  easy: { bonus: 100, foodFloor: 300, officers: 1 },
  normal: { bonus: 200, foodFloor: 400, officers: 2 },
  hard: { bonus: 300, foodFloor: 500, officers: 3 },
} as const;
export function strategyAI(s: Game, includePlayer = false) {
  // 每势力每月最多一次携城策反或举国劝降，避免按城、按将叠加概率。
  const territorialDiplomacy = new Set<number>();
  for (const city of s.cities) {
    if (
      city.forceId === null ||
      (!includePlayer && city.forceId === s.playerForceId)
    )
      continue;
    city.avoid = sat(city.avoid + 1, 100);
    const { bonus, foodFloor, officers } = aiDifficulty[s.difficulty ?? 'normal'];
    if (city.food < 100) city.food = foodFloor;
    city.food = sat(city.food + bonus, CITY_RESOURCE_LIMIT);
    city.money = sat(city.money + bonus, CITY_RESOURCE_LIMIT);
    city.reserve = sat(city.reserve + bonus, 65535);
    // 补兵不占用行动，按带兵比例从低到高使用现有预备役。
    const understrength = here(s, city).filter(o => o.arms < capacity(o))
      .sort((a, b) => a.arms * capacity(b) - b.arms * capacity(a) || a.id - b.id);
    for (const officer of understrength.slice(0, officers)) {
      const amount = Math.min(city.reserve, capacity(officer) - officer.arms);
      officer.arms += amount;
      city.reserve -= amount;
      if (!city.reserve) break;
    }
    const force = city.forceId,
      ch = ruler(s, force)?.character ?? 0,
      r = randInt(s, 0, 99),
      list = here(s, city, true);
    if (!list.length) continue;
    if (r < T.KingTacticOddsIH[ch]) {
      for (const o of list) {
        const k = randInt(s, 0, 4);
        if (k < 4)
          make(
            s,
            {
              kind: (['assart', 'business', 'search', 'inspect'] as const)[k],
              cityId: city.id,
              officerId: o.id,
            },
            force,
            true,
          );
      }
      for (const [i, o] of here(s, city, true).entries()) {
        const k = randInt(s, 0, 6);
        if (k === 0)
          make(
            s,
            { kind: 'govern', cityId: city.id, officerId: o.id },
            force,
            true,
          );
        if (k === 5 && i >= 3) {
          const front = s.cities.filter(
            (c) =>
              c.forceId === force &&
              c.id !== city.id &&
              cityTravelMonths(s, city.id, c.id) !== null &&
              c.neighbors.some(
                (id) =>
                  s.cities[id].forceId !== force &&
                  s.cities[id].forceId !== null,
              ),
          );
          if (front.length)
            make(
              s,
              {
                kind: 'move',
                cityId: city.id,
                officerId: o.id,
                targetId: pick(s, front).id,
              },
              force,
              true,
            );
        }
      }
    } else if (r < T.KingTacticOddsD[ch]) {
      for (const o of list) {
        const caps = s.officers.filter(
          (o) => o.status === 'captive' && o.cityId === city.id,
        );
        if (caps.length) {
          const p = pick(s, caps);
          p.status = 'active';
          p.forceId = force;
          continue;
        }
        if (o.iq < DIPLOMACY_MIN_IQ) continue;
        const k = randInt(s, 0, 7);
        if (k < 3 || k === 7) continue;
        const kind = (['alienate', 'canvass', 'subvert', 'induce'] as const)[
          k - 3
        ];
        const territorial = kind === 'subvert' || kind === 'induce';
        if (territorial && territorialDiplomacy.has(force)) continue;
        if (kind === 'induce' && s.orders.some(order => order.kind === 'induce' && order.forceId === force)) continue;
        const targets = s.officers.filter(
          (o) =>
            o.status === 'active' &&
            o.forceId !== null &&
            o.forceId !== force &&
            o.cityId !== null &&
            !o.acted &&
            (kind === 'induce'
              ? ruler(s, o.forceId)?.rulerId === o.id
              : ruler(s, o.forceId)?.rulerId !== o.id) &&
            (kind !== 'subvert' || (o.devotion <= SUBVERT_DEVOTION_LIMIT &&
              s.cities.some((c) => c.satrapId === o.id && c.forceId === o.forceId))) &&
            (kind !== 'induce' || induceStrength(s, force, o.forceId).eligible),
        );
        if (targets.length) {
          make(
            s,
            {
              kind,
              cityId: city.id,
              officerId: o.id,
              targetId: pick(s, targets).id,
            },
            force,
            true,
          );
          if (territorial) territorialDiplomacy.add(force);
        }
      }
    } else {
      const selected = pick(s, list);
      // 原版 tactic.c ComputerTacticArmament：每季仅在军备分支随机一将直升一级，
      // 不消耗经验；不是全体 AI 每季升级。用户选择保留此节奏。
      if (s.month % 3 === 0) selected.level = Math.min(20, selected.level + 1);
      for (const [i] of list.entries()) {
        const k = randInt(s, 0, 8);
        if (k >= 1 && k <= 5) {
          const need = Math.max(0, capacity(selected) - selected.arms);
          const amount = Math.min(recruitMax(city), Math.max(0, need - city.reserve));
          if (amount > 0) recruitPopulation(city, amount);
          const allocated = Math.min(need, city.reserve);
          selected.arms += allocated;
          city.reserve -= allocated;
          continue;
        }
        if (k !== 7 || i > 0) continue;
        const targets = city.neighbors
          .map((id) => s.cities[id])
          .filter((c) => c.forceId !== force);
        if (!targets.length || randInt(s, 0, 1)) continue;
        const troops = here(s, city, true)
          .filter((o) => o.arms > 0)
          .sort((a, b) => b.arms - a.arms);
        if (troops.length < 4 || troops[0].arms < 1000) continue;
        targets.sort(
          (a, b) =>
            here(s, a).reduce((v, o) => v + o.arms, 0) -
            here(s, b).reduce((v, o) => v + o.arms, 0),
        );
        const ids = troops
          .slice(0, Math.min(10, troops.length - 1))
          .map((o) => o.id);
        make(
          s,
          {
            kind: 'battle',
            cityId: city.id,
            officerId: ids[0],
            officerIds: ids,
            targetId: targets[0].id,
            food: city.food,
          },
          force,
          true,
        );
        break;
      }
    }
  }
}
export function checkGame(s: Game) {
  if (!s.cities.some((c) => c.forceId === s.playerForceId)) s.over = 'lose';
  else if (
    !s.cities.some((c) => c.forceId !== null && c.forceId !== s.playerForceId)
  )
    s.over = 'win';
}
// 保留势力对象引用：继位会修改同一对象的 id，不应算作旧势力灭亡。
function activeForces(s: Game) {
  return s.forces.flatMap((force) => {
    const city = s.cities.find((c) => c.forceId === force.id);
    return city ? [{ force, cityId: city.id, cityName: city.name }] : [];
  });
}
function reportEliminations(s: Game, before: ReturnType<typeof activeForces>, reports?: OrderReport[]) {
  for (const { force, cityId, cityName } of before) {
    if (s.cities.some((c) => c.forceId === force.id)) continue;
    const leader = s.officers.find((o) => o.id === force.rulerId);
    const text = `${force.name}已失去全部城池，势力灭亡。`;
    addLog(s, text);
    reports?.push({
      event: 'forceEliminated', kind: 'battle',
      officerId: force.rulerId, officerName: leader?.name ?? force.name,
      cityId, cityName, text,
      tone: force.id === s.playerForceId ? 'bad' : 'info',
    });
  }
}
export function settleMonth(s: Game, income?: IncomeEntry[], disasters?: DisasterEntry[], reports?: OrderReport[]) {
  // ConditionUpdate increments the date before CitiesUpDataDate.
  s.month++;
  let deaths = false;
  const before = s.month > 12 && s.officerLifespan ? activeForces(s) : [];
  if (s.month > 12) {
    s.month = 1;
    s.year++;
    for (const o of s.officers) {
      if (o.status === 'dead') continue;
      o.age++;
      const deathChance = s.officerLifespan && o.status !== 'hidden' ? oldAgeDeathChance(o.age) : 0;
      if (deathChance === 1 || (deathChance > 0 && chance(s, deathChance))) {
        const cityId = o.cityId ?? s.orders.find(order => order.kind === 'move' && order.officerId === o.id)?.cityId;
        officerDeath(s, o, 'oldAge', cityId === undefined ? undefined : s.cities[cityId], reports);
        deaths = true;
        continue;
      }
      if (o.status === 'hidden' && o.birthYear + 16 === s.year) {
        // infdeal.c PersonUpDatadate -> AddPerson only places the officer;
        // it preserves Belong, so officers with a preset force enter service.
        o.status = o.forceId === null ? 'free' : 'active';
        o.cityId = o.appearCity ?? randInt(s, 0, 37);
        o.age = 16;
        addLog(s, `${o.name}于${s.cities[o.cityId].name}登场。`);
        const city = s.cities[o.cityId];
        const free = o.status === 'free';
        reports?.push({
          event: free ? 'officerDebut' : 'officerServiceDebut',
          kind: free ? 'search' : 'move',
          officerId: o.id, officerName: o.name,
          cityId: city.id, cityName: city.name,
          text: free
            ? `${o.name}于${city.name}登场，现为在野武将，可派人搜索寻访。`
            : `${o.name}于${city.name}登场，已归属${ruler(s, o.forceId)?.name ?? '原属势力'}，无需搜索招揽。`,
          tone: (free ? city.forceId : o.forceId) === s.playerForceId ? 'good' : 'info',
        });
      }
    }
  }
  for (const o of s.officers) {
    o.thew = sat(o.thew + 4, 100);
    o.acted = false;
  }
  for (const c of s.cities) {
    const populationRecord = ensurePopulationMonth(c);
    const incomeFactor = populationIncomeFactor(c);
    let tax = 0,
      grain = 0;
    if ([6, 10].includes(s.month) && c.food < CITY_RESOURCE_LIMIT) {
      grain = Math.min(CITY_RESOURCE_LIMIT - c.food, Math.floor(c.farming / 4 * incomeFactor));
      c.food = sat(c.food + grain, CITY_RESOURCE_LIMIT);
    }
    if (s.month % 3 === 0 && c.money < CITY_RESOURCE_LIMIT) {
      tax = Math.min(CITY_RESOURCE_LIMIT - c.money, Math.floor(c.commerce / 2 * incomeFactor));
      c.money = sat(c.money + tax, CITY_RESOURCE_LIMIT);
    }
    if (c.forceId === null) {
      c.populationMonth = newPopulationMonth(c.population);
      continue;
    }
    if (c.forceId === s.playerForceId && (tax || grain)) {
      addLog(s, `${c.name}：收税${tax}，收粮${grain}。`);
      income?.push({ cityId: c.id, cityName: c.name, tax, grain });
    }
    if (s.month % 3 === 0) {
      const reduction = randInt(s, 1, 4);
      if (c.avoid > reduction) c.avoid -= reduction;
    }
    c.money = sat(c.money, CITY_RESOURCE_LIMIT);
    const list = here(s, c);
    for (const o of list) {
      if (c.state === 2 || c.state === 3) o.arms -= Math.floor(o.arms / 4);
      if (c.state === 4) o.arms = Math.floor(o.arms / 2);
    }
    const upkeep = cityMonthlyUpkeep(s, c);
    c.money = Math.max(0, c.money - upkeep.money);
    const need = upkeep.food;
    if (c.food >= need) c.food -= need;
    else {
      c.food = 0;
      c.state = 1;
      for (const o of list) o.arms = Math.floor(o.arms / 2);
      if (c.forceId === s.playerForceId) {
        const text = `${c.name}粮草不足，发生饥荒。`;
        addLog(s, text);
        disasters?.push({ cityId: c.id, cityName: c.name, state: 1, text });
      }
    }
    for (const o of s.officers)
      if (
        o.status === 'captive' &&
        o.cityId === c.id &&
        o.oldForceId === c.forceId
      ) {
        o.status = 'active';
        o.forceId = c.forceId;
      }
    const loss = (v: number, n: number) => v - Math.floor(v / n);
    if (c.state === 1) {
      c.commerce = loss(c.commerce, 20);
      c.devotion = loss(c.devotion, 20);
      c.reserve = Math.floor(c.reserve / 2);
    }
    if (c.state === 2 || c.state === 3) {
      c.food = loss(c.food, 20);
      c.reserve = loss(c.reserve, 4);
    }
    if (c.state === 3) {
      c.commerce = loss(c.commerce, 10);
      c.money = loss(c.money, 10);
    }
    if (c.state === 4) {
      c.food = loss(c.food, 20);
      c.commerce = loss(c.commerce, 20);
      c.money = loss(c.money, 20);
      c.devotion = loss(c.devotion, 10);
      c.reserve = Math.floor(c.reserve / 2);
    }
    if (c.state) c.farming = loss(c.farming, 20);
    // Existing disasters and newly detected famine apply now. Random new
    // disasters are rolled below, giving the player one month to govern.
    const populationLoss = disasterPopulationLoss(c);
    const growth = naturalGrowth(c);
    c.population += growth - populationLoss;
    if (c.forceId === s.playerForceId) {
      const net = c.population - populationRecord.start;
      addLog(s, `${c.name}人口：自然增长+${growth}，出巡迁入+${populationRecord.arrivals}，征兵转出−${populationRecord.recruited}，灾害损失−${populationLoss}；净变化${net >= 0 ? '+' : ''}${net}，现有${c.population} / ${c.populationLimit}。`);
    }
    c.populationMonth = newPopulationMonth(c.population);
    const r = randInt(s, 0, 99);
    if (c.state === 0 && r > c.avoid) {
      const k = randInt(s, 0, 4);
      if (k < 2) c.state = k + 2;
      else if (k === 2 && randInt(s, 0, 99) > c.devotion) c.state = 4;
      if (c.state && c.forceId === s.playerForceId) {
        const text = `${c.name}发生${
          ['', '饥荒', '旱灾', '水灾', '暴动'][c.state]
        }，请及时治理。`;
        addLog(s, text);
        disasters?.push({ cityId: c.id, cityName: c.name, state: c.state, text });
      }
    } else if (c.state === 1 && c.food > 0) c.state = 0;
    else if ((c.state === 2 || c.state === 3) && r < c.avoid) c.state = 0;
    else if (c.state === 4 && r < c.devotion) c.state = 0;
  }
  const deadIds = deaths ? new Set(s.officers.filter(o => o.status === 'dead').map(o => o.id)) : undefined;
  s.orders = s.orders.filter(order => order.kind === 'move' && (order.remainingMonths ?? 0) > 0 && !deadIds?.has(order.officerId));
  s.cursor = 0;
  s.phase = 'orders';
  if (deaths) {
    if (resolveSuccession(s)) {
      s.phase = 'succession';
      s.successionAfterMonth = true;
    }
    reportEliminations(s, before, reports);
  }
  s.logs = s.logs.slice(-800);
  updateSatraps(s);
  refreshCorps(s);
  if (s.phase !== 'succession') checkGame(s);
}
/* 原版 ShowTacticNote（tactic.c）/ sango_ui_show_ai_progress（9588）：
   策略结束后、电脑执行前，按城池扫描顺序列出持有城池的非玩家势力君主，
   逐个提示「XX 策略中……」。去重、排除玩家与空城，取君主本名（非「XX军」）。 */
export function aiNoteRulers(s: Game): string[] {
  const seen = new Set<number>(),
    names: string[] = [];
  for (const c of s.cities) {
    const id = c.forceId;
    if (id === null || id === s.playerForceId || seen.has(id)) continue;
    seen.add(id);
    const f = ruler(s, id),
      o = f && s.officers.find((p) => p.id === f.rulerId);
    if (o) names.push(o.name);
  }
  return names;
}
export function endMonth(s: Game, reports?: OrderReport[], income?: IncomeEntry[], disasters?: DisasterEntry[]): Game {
  if (s.phase !== 'orders' || s.over !== 'playing') return s;
  const n = structuredClone(s);
  delegateCorps(n);
  strategyAI(n);
  n.orders.sort((a, b) => a.slot - b.slot);
  n.phase = 'execution';
  return resume(n, reports, income, disasters);
}
export function resume(s: Game, reports?: OrderReport[], income?: IncomeEntry[], disasters?: DisasterEntry[]): Game {
  while (s.cursor < s.orders.length && s.over === 'playing') {
    const o = s.orders[s.cursor++];
    if (o.kind !== 'battle') {
      const before = activeForces(s);
      execute(s, o, reports);
      refreshCorps(s);
      reportEliminations(s, before, reports);
      continue;
    }
    const first = s.officers.find((p) => p.id === o.officerId);
    if (!first || first.status !== 'active' || first.forceId !== o.forceId)
      continue;
    const c = s.cities[o.targetId!];
    if (c.forceId === null) {
      c.forceId = o.forceId;
      for (const id of o.officerIds ?? [o.officerId])
        s.officers.find((p) => p.id === id)!.cityId = c.id;
      const playerCapture = o.forceId === s.playerForceId;
      const text = playerCapture
        ? `${first.name}率军进驻空城${c.name}，已将${c.name}纳入我方版图。本次未发生战斗，无战斗损失。`
        : `${ruler(s, o.forceId)?.name}进驻空城${c.name}。`;
      addLog(s, text);
      reports?.push({
        officerId: first.id, officerName: first.name, kind: 'battle',
        cityId: c.id, cityName: c.name, text, tone: playerCapture ? 'good' : 'info',
      });
      continue;
    }
    if (c.forceId === o.forceId) {
      for (const id of o.officerIds ?? []) {
        const p = s.officers.find((p) => p.id === id)!;
        p.cityId = c.id;
      }
      continue;
    }
    const automated = automaticDefense(s, c);
    // 原版 BattleDrv 在战斗前调用 ShowAttackNote，AI 互战也会提示。
    if (o.forceId !== s.playerForceId) {
      const text = `${ruler(s, o.forceId)?.name ?? first.name}自${s.cities[o.cityId].name}出兵，进攻${c.name}（${ruler(s, c.forceId)?.name ?? '守军'}据守）${automated ? '，军团自动守城。' : c.forceId === s.playerForceId ? '，请部署守城武将！' : '。'}`;
      addLog(s, text);
      reports?.push({
        officerId: first.id, officerName: first.name, kind: 'battle',
        cityId: c.id, cityName: c.name, text,
        tone: c.forceId === s.playerForceId ? 'bad' : 'info',
      });
    }
    const b = startBattle(s, o);
    if (automated) {
      const result = autoBattle(b);
      const loss = result.units.filter(u => u.side === 1).reduce((sum, u) => sum + Math.max(0, u.initialArms - u.arms), 0);
      addLog(s, `${c.name}自动守城结束，守军损兵${loss}。`);
      postBattle(s, result, reports);
      if (s.phase === 'succession') return s;
      continue;
    }
    if (o.forceId === s.playerForceId || c.forceId === s.playerForceId) {
      s.battle = b;
      s.phase = 'battle';
      return s;
    }
    probabilityBattle(b);
    postBattle(s, b, reports);
    if (s.phase === 'succession') return s;
  }
  if (s.over === 'playing') settleMonth(s, income, disasters, reports);
  return s;
}
export function probabilityBattle(b: Battle) {
  const a = b.units.filter((u) => u.side === 0).reduce((v, u) => v + u.arms, 0),
    d = b.units.filter((u) => u.side === 1).reduce((v, u) => v + u.arms, 0);
  const p =
    a > 2 * d
      ? 70
      : a > d
      ? b.food[0] > b.food[1]
        ? 60
        : 40
      : a < d / 2
      ? 2
      : b.food[0] > b.food[1]
      ? 30
      : 10;
  const winner: 0 | 1 = !d ? 0 : !a ? 1 : randInt(b, 0, 99) < p ? 0 : 1;
  b.result = { winner, reason: 'AI互战概率结算' };
}
function capture(_s: Game, o: Officer, city: number) {
  o.oldForceId = o.forceId;
  o.forceId = null;
  o.status = 'captive';
  o.cityId = city;
  o.arms = 0;
}
export function postBattle(s: Game, b: Battle, reports?: OrderReport[]) {
  const before = activeForces(s);
  const ownedBefore = s.cities.filter(c => c.forceId === s.playerForceId).map(c => c.id);
  const playerName = ruler(s, s.playerForceId)?.name ?? '我方';
  const city = s.cities[b.cityId],
    winner = b.result!.winner,
    winForce = winner === 0 ? b.attackerForceId : b.defenderForceId,
    loseForce = winner === 0 ? b.defenderForceId : b.attackerForceId;
  s.rngState = b.rngState;
  if (winner === 0) {
    city.forceId = winForce;
    city.satrapId = b.units.find((u) => u.side === 0)?.officerId ?? null;
    for (const p of here(s, { ...city, forceId: loseForce }))
      if (!b.units.some((u) => u.officerId === p.id)) {
        if (ruler(s, loseForce)?.rulerId === p.id) capture(s, p, city.id);
        else {
          p.status = 'free';
          p.forceId = null;
          p.arms = 0;
        }
      }
  }
  for (const u of b.units) {
    const o = s.officers.find((p) => p.id === u.officerId)!;
    o.arms = u.arms;
    o.level = u.level;
    o.experience = u.experience;
    if (u.side === winner) {
      o.cityId = city.id;
      continue;
    }
    const r = randInt(s, 0, 99),
      retreat = s.cities.filter((c) => c.forceId === o.forceId);
    if (r <= o.iq && retreat.length) {
      o.cityId = pick(s, retreat).id;
      addLog(s, `${o.name}溃散回${s.cities[o.cityId].name}。`);
    } else if (r === 0 && !retreat.length) {
      officerDeath(s, o, 'battle', city, reports);
    } else capture(s, o, city.id);
  }
  city.farming -= Math.floor(city.farming / 20);
  city.commerce -= Math.floor(city.commerce / 20);
  city.money -= Math.floor(city.money / 20);
  city.devotion -= Math.floor(city.devotion / 10);
  city.food = sat(b.food[0] + b.food[1], CITY_RESOURCE_LIMIT);
  addLog(
    s,
    `${city.name}之战：${ruler(s, winForce)?.name ?? '守方'}获胜（${
      b.result!.reason
    }）。`,
  );
  // 原版 ShowFightWinNote：互战结算与玩家守城结束均补充可确认的战报。
  if (b.attackerForceId !== s.playerForceId) {
    const leader = b.units.find((u) => u.side === winner);
    if (leader) reports?.push({
      officerId: leader.officerId, officerName: leader.name, kind: 'battle',
      cityId: city.id, cityName: city.name,
      text: `${city.name}之战：${ruler(s, b.attackerForceId)?.name ?? '攻方'}进攻${ruler(s, b.defenderForceId)?.name ?? '守方'}，${ruler(s, winForce)?.name ?? '守方'}获胜，${winner === 0 ? '攻占' : '守住'}${city.name}。`,
      tone: b.defenderForceId === s.playerForceId ? (winner === 1 ? 'good' : 'bad') : 'info',
    });
  }
  s.battle = null;
  s.phase = 'execution';
  if (resolveSuccession(s)) s.phase = 'succession';
  for (const id of ownedBefore) {
    const lost = s.cities[id];
    if (lost.forceId === s.playerForceId) continue;
    const newOwner = ruler(s, lost.forceId)?.name ?? '空城';
    const reason = id === b.cityId
      ? `守城战败（${b.result!.reason}）`
      : '君主失位后无人继任，势力解散';
    const text = `${lost.name}已脱离我方：${reason}。原属${playerName}，现归属${newOwner}。`;
    addLog(s, text);
    reports?.push({
      event: 'cityLost', ownership: { from: playerName, to: newOwner },
      officerId: b.units.find(u => u.side === winner)?.officerId ?? 0,
      officerName: b.units.find(u => u.side === winner)?.name ?? '军情急报',
      kind: 'battle', cityId: lost.id, cityName: lost.name, text, tone: 'bad',
    });
  }
  reportEliminations(s, before, reports);
  checkGame(s);
  updateSatraps(s);
  refreshCorps(s);
}

function resolveSuccession(s: Game) {
  let playerSuccession = false;
  for (const f of s.forces) {
    const leader = s.officers.find(o => o.id === f.rulerId);
    if (leader && leader.status !== 'dead' && leader.status !== 'captive') continue;
    const cities = s.cities.filter(c => c.forceId === f.id);
    const candidates = s.officers.filter(o => o.status === 'active' && o.forceId === f.id && o.cityId !== null);
    if (!cities.length || !candidates.length) {
      for (const city of cities) city.forceId = null;
      for (const o of s.officers) {
        if (o.forceId !== f.id) continue;
        o.forceId = null;
        if (o.status === 'active') o.status = 'free';
      }
    } else if (f.id === s.playerForceId) {
      s.succession = candidates.map(o => o.id);
      playerSuccession = true;
    } else {
      inherit(s, candidates.sort((a, b) => b.iq - a.iq)[0].id, f.id);
    }
  }
  return playerSuccession;
}

export function inherit(s: Game, id: number, old = s.playerForceId) {
  const o = s.officers.find((o) => o.id === id)!;
  const f = ruler(s, old)!;
  // 旧君主的势力记录会保留；俘虏获释后继位不能复用其他势力的编号。
  const forceId = s.forces.some(other => other !== f && other.id === id)
    ? Math.max(...s.forces.map(force => force.id)) + 1 : id;
  f.id = forceId;
  f.rulerId = id;
  f.name = o.name + '军';
  f.character = o.character;
  for (const c of s.cities) if (c.forceId === old) c.forceId = forceId;
  for (const p of s.officers) {
    if (p.forceId === old) p.forceId = forceId;
    if (p.oldForceId === old) p.oldForceId = forceId;
  }
  for (const c of s.orders) if (c.forceId === old) c.forceId = forceId;
  for (const attempt of s.induceAttempts ?? []) {
    if (attempt.forceId === old) attempt.forceId = forceId;
    if (attempt.targetForceId === old) attempt.targetForceId = forceId;
  }
  if (s.playerForceId === old) s.playerForceId = forceId;
  o.devotion = 100;
  updateSatraps(s);
  addLog(s, `${o.name}继任君主。`);
}
export function chooseSuccessor(s: Game, id: number, reports?: OrderReport[], income?: IncomeEntry[], disasters?: DisasterEntry[]) {
  if (!s.succession.includes(id)) return s;
  const n = structuredClone(s);
  inherit(n, id);
  n.succession = [];
  if (n.successionAfterMonth) {
    delete n.successionAfterMonth;
    n.phase = 'orders';
    refreshCorps(n);
    checkGame(n);
    return n;
  }
  n.phase = 'execution';
  return resume(n, reports, income, disasters);
}
export function finishBattle(s: Game, reports?: OrderReport[], income?: IncomeEntry[], disasters?: DisasterEntry[]): Game {
  if (!s.battle?.result) return s;
  const n = structuredClone(s);
  postBattle(n, n.battle!, reports);
  return n.phase === 'succession' ? n : resume(n, reports, income, disasters);
}
export const forceColor = (s: Game, id: number | null) =>
  ruler(s, id)?.color ?? colors[0];
