import { randInt, pick } from "../engine/rng";
import { induceStrength, induceChance, recordInduceAttempt, SUBVERT_DEVOTION_LIMIT } from "./diplomacy";
import { cityTravelMonths } from "./travel";
import { INSPECT_MONTHLY_LIMIT, ensurePopulationMonth, inspectPopulationGain, recruitMax, recruitPopulation, recruitUnavailableReason } from "./population";
import {
  pickLine,
  searchJoinLines,
  searchRefuseLines,
  surrenderJoinLine,
} from "./officerLines";
import { CITY_RESOURCE_LIMIT, data, T, here, freeOfficersHere, ruler, sat, addLog, capacity, colors } from "./data";
import type { City, Game, Command, Order, Officer, OrderKind, OrderReport } from "./types";
import { officerDeath } from "./officerDeath";
export const orderIds: Record<OrderKind, number> = {
  assart: 1,
  business: 2,
  search: 3,
  govern: 4,
  inspect: 5,
  surrender: 6,
  kill: 7,
  banish: 8,
  reward: 9,
  confiscate: 10,
  trade: 11,
  treat: 12,
  transport: 13,
  move: 14,
  alienate: 15,
  canvass: 16,
  subvert: 17,
  induce: 19,
  recon: 23,
  recruit: 24,
  allocate: 25,
  plunder: 26,
  battle: 27,
};
export const labels: Record<OrderKind, string> = {
  assart: "开垦",
  business: "招商",
  search: "搜索",
  govern: "治理",
  inspect: "出巡",
  surrender: "招降",
  kill: "处斩",
  banish: "流放",
  reward: "赏赐",
  confiscate: "没收",
  trade: "交易",
  treat: "宴请",
  transport: "输送",
  move: "移动",
  alienate: "离间",
  canvass: "招揽",
  subvert: "策反",
  induce: "劝降",
  recon: "侦察",
  recruit: "征兵",
  allocate: "分配",
  plunder: "掠夺",
  battle: "出征",
};
const instant: OrderKind[] = [
  "kill",
  "banish",
  "reward",
  "confiscate",
  "treat",
  "allocate",
];
export function cost(k: OrderKind) {
  const id =
    k === "govern" ? 0 : k === "plunder" ? 24 : k === "move" ? 13 : orderIds[k];
  return {
    thew: T.ConsumeThew[id],
    money: k === "recruit" || k === "surrender" ? 0 : T.ConsumeMoney[id],
  };
}
export function connected(s: Game, from: number, to: number, force: number) {
  const seen = new Set([from]),
    q = [from];
  for (const id of q)
    for (const n of s.cities[id].neighbors) {
      if (
        n === to &&
        (s.cities[n].forceId === force || s.cities[n].forceId === null)
      )
        return true;
      if (!seen.has(n) && s.cities[n].forceId === force) {
        seen.add(n);
        q.push(n);
      }
    }
  return false;
}
export function domesticLimitReason(city: City, kind: OrderKind): string | null {
  if (kind === "assart" && city.farming >= city.farmingLimit)
    return "农业已达上限";
  if (kind === "business" && city.commerce >= city.commerceLimit)
    return "商业已达上限";
  if (kind === "govern" && city.avoid >= 100 && city.state === 0)
    return "防灾已达上限，且无灾情";
  if (
    kind === "inspect" &&
    city.devotion >= 100 &&
    inspectPopulationGain(city) === 0
  )
    return city.population >= city.populationLimit
      ? "民忠与人口已达上限"
      : city.state !== 0
      ? "民忠已满，灾害期间出巡不增加人口，请先治理"
      : `民忠已满，本月${INSPECT_MONTHLY_LIMIT}次出巡人口收益已用完`;
  if (kind === "recruit") return recruitUnavailableReason(city);
  return null;
}
export const DIPLOMACY_MIN_IQ = 60;
export function validate(
  s: Game,
  c: Command,
  force = s.playerForceId
): string | null {
  if (s.over !== "playing" || s.phase !== "orders") return "当前不能下令";
  const city = s.cities[c.cityId],
    o = s.officers.find((o) => o.id === c.officerId),
    t = s.officers.find((o) => o.id === c.targetId);
  if (!city || city.forceId !== force) return "非本势力城池";
  const disposal = c.kind === "kill" || c.kind === "banish";
  if (
    !o ||
    o.cityId !== city.id ||
    (!disposal && (o.status !== "active" || o.forceId !== force ||
      // 分兵不占用行动；本月已下令的驻城武将也可以调整兵力。
      (o.acted && c.kind !== "allocate")))
  )
    return c.kind === "allocate" ? "请选择本城在编武将" : "请选择本城待命武将";
  if (
    disposal &&
    !(
      o.status === "captive" ||
      (c.kind === "banish" &&
        o.status === "active" &&
        o.forceId === force &&
        o.id !== ruler(s, force)?.rulerId)
    )
  )
    return "该对象不可处置";
  if (
    Object.values(c).some(
      (v) => typeof v === "number" && !Number.isSafeInteger(v)
    )
  )
    return "指令参数无效";
  const co = cost(c.kind);
  if (["alienate", "canvass", "subvert", "induce"].includes(c.kind) && o.iq < DIPLOMACY_MIN_IQ)
    return `外交执行武将智力须至少${DIPLOMACY_MIN_IQ}`;
  if (c.kind === "treat" && (!Number.isInteger(c.amount ?? 1) || (c.amount ?? 1) < 1 || (c.amount ?? 1) > 10))
    return "宴请次数须为1至10次";
  if (!disposal && o.thew < co.thew) return "体力不足";
  if (city.money < co.money * (c.kind === "treat" ? c.amount ?? 1 : 1)) return "金钱不足";
  if (!instant.includes(c.kind) && s.orders.length >= 200)
    return "命令队列已满";
  const limitReason = domesticLimitReason(city, c.kind);
  if (limitReason) return limitReason;
  if (
    c.kind === "recruit" &&
    (!Number.isInteger(c.amount) ||
      c.amount! < 1 ||
      c.amount! > recruitMax(city))
  )
    return "征兵数量超出本月额度、可征人口、民忠、金钱或预备役容量上限";
  if (
    c.kind === "allocate" &&
    (!Number.isInteger(c.amount) ||
      c.amount! < 0 ||
      c.amount! > Math.min(capacity(o), city.reserve + o.arms))
  )
    return "分兵超出带兵上限或预备役";
  if (
    c.kind === "trade" &&
    (!Number.isInteger(c.amount) ||
      c.amount! < 1 ||
      (c.sell ? c.amount! > city.food : c.amount! * 5 > city.money))
  )
    return "交易数量或金粮不足";
  if (
    ["surrender", "alienate", "canvass", "subvert", "induce"].includes(c.kind)
  ) {
    if (!t) return "请选择目标武将";
    if (
      c.kind === "surrender" &&
      (t.status !== "captive" || t.cityId !== city.id)
    )
      return "请选择本城俘虏";
    if (
      c.kind !== "surrender" &&
      (t.status !== "active" ||
        t.forceId === force ||
        t.forceId === null ||
        t.acted)
    )
      return "目标不是可用敌将";
    if (
      ["alienate", "canvass", "subvert"].includes(c.kind) &&
      ruler(s, t.forceId)?.rulerId === t.id
    )
      return "不能对君主使用";
    if (c.kind === "subvert" && !s.cities.some((x) => x.satrapId === t.id))
      return "目标须为敌方太守";
    if (c.kind === "induce" && ruler(s, t.forceId)?.rulerId !== t.id)
      return "目标须为敌方君主";
    if (c.kind === "subvert" && t.devotion > SUBVERT_DEVOTION_LIMIT)
      return `太守忠诚须不高于${SUBVERT_DEVOTION_LIMIT}，可先离间`;
    if (c.kind === "induce") {
      const reason = induceStrength(s, force, t.forceId).reason;
      if (reason) return reason;
      if (s.orders.some(order => order.kind === "induce" && order.forceId === force))
        return "本势力本月已安排劝降，每月限一次";
    }
  }
  if (c.kind === "reward") {
    const g = data.goods.find((g) => g.id === c.goodsId);
    if (!g || !city.goods.some((x) => x.id === g.id && x.found))
      return "无可赏赐道具";
    if (o.equip.length >= 2) return "装备栏已满";
    if (g.arm_code === 2 && o.iq <= 105) return "太玄兵符需智力大于105";
    if (g.arm_code === 3 && o.war <= 105) return "铁骑兵符需武力大于105";
  }
  if (c.kind === "confiscate" && !o.equip.includes(c.goodsId!))
    return "未装备此道具";
  if (["move", "transport", "battle", "recon"].includes(c.kind)) {
    const dest = s.cities[c.targetId!];
    if (!dest || dest.id === city.id) return "请选择目标城";
    if (c.kind === "recon" && dest.forceId === force) return "无需侦察己方城";
    if (c.kind === "recon" && !city.neighbors.includes(dest.id))
      return "只能侦察相邻非己方城";
    if (c.kind === "move" &&
      dest.forceId !== null && dest.forceId !== force)
      return "只能移动至己方城池或空城";
    if (c.kind === "move" && cityTravelMonths(s, city.id, dest.id) === null)
      return "目标城池没有可达路线";
    if (
      c.kind === "transport" &&
      !city.neighbors.includes(dest.id)
    )
      return "只能输送至相邻的己方城池";
    if (c.kind === "transport" && dest.forceId !== force)
      return "只能输送至己方城";
    if (
      c.kind === "transport" &&
      [c.food, c.money, c.arms].some((n) => !Number.isInteger(n) || n! < 0)
    )
      return "物资数量无效";
    if (
      c.kind === "transport" &&
      (c.food! > city.food || c.money! > city.money || c.arms! > city.reserve)
    )
      return "物资不足";
    if (c.kind === "battle") {
      const ids = c.officerIds ?? [o.id];
      if (!city.neighbors.includes(dest.id) || dest.forceId === force)
        return "只能进攻相邻非己方城";
      if (
        !ids.length ||
        ids.length > 10 ||
        new Set(ids).size !== ids.length ||
        ids[0] !== c.officerId
      )
        return "每次出征1至10名不同武将";
      if (!ids.every((id) => here(s, city, true).some((o) => o.id === id)))
        return "出征武将不可用";
      if (!Number.isInteger(c.food) || c.food! < 1 || c.food! > city.food)
        return "须携带1至城内存粮数量的军粮";
      if (s.orders.filter((o) => o.kind === "battle").length >= 30)
        return "出征队列已满";
    }
  }
  return null;
}
export function applyCommand(
  s: Game,
  c: Command,
  reports?: OrderReport[],
): { state: Game; error: string | null } {
  const error = validate(s, c);
  if (error) return { state: s, error };
  const n = structuredClone(s);
  make(n, c, n.playerForceId, false, true, reports);
  return { state: n, error: null };
}
function enqueue(s: Game, c: Command, forceId: number) {
  const used = new Set(s.orders.map((o) => o.slot));
  let slot = c.kind === "battle" ? 170 : 0;
  while (used.has(slot)) slot++;
  s.orders.push({ ...c, forceId, slot,
    ...(c.kind === "move" ? { remainingMonths: cityTravelMonths(s, c.cityId, c.targetId!) ?? 1 } : {}),
  });
  s.officers.find((o) => o.id === c.officerId)!.acted = true;
}
export function make(s: Game, c: Command, forceId: number, ai = false, logCommand = true, reports?: OrderReport[]) {
  if ((ai || forceId !== s.playerForceId) && (c.kind === "kill" || c.kind === "banish")) return;
  const city = s.cities[c.cityId],
    o = s.officers.find((o) => o.id === c.officerId)!;
  const co = cost(c.kind);
  if (!ai) {
    city.money -= co.money * (c.kind === "treat" ? c.amount ?? 1 : 1);
    if (c.kind === "alienate") {
      const t = s.officers.find((o) => o.id === c.targetId)!;
      t.thew = (t.thew - co.thew + 256) % 256;
    } else o.thew -= co.thew;
  }
  const gain = () =>
    Math.floor(o.iq / 10) * randInt(s, 2, 5) + Math.floor(o.iq / 2);
  switch (c.kind) {
    case "assart":
      city.farming = Math.min(
        city.farmingLimit,
        city.farming + (ai ? 200 : gain())
      );
      break;
    case "business":
      city.commerce = Math.min(
        city.commerceLimit,
        city.commerce + (ai ? 200 : gain())
      );
      break;
    case "govern":
      city.state = 0;
      city.avoid = sat(city.avoid + (ai ? 4 : randInt(s, 1, 4)), 100);
      break;
    case "inspect": {
      const month = ensurePopulationMonth(city);
      const gain = inspectPopulationGain(city);
      city.devotion = sat(city.devotion + randInt(s, 2, 4), 100);
      city.population += gain;
      if (gain > 0) {
        month.inspectGains++;
        month.arrivals += gain;
      }
      break;
    }
    case "recruit":
      recruitPopulation(city, c.amount!);
      break;
    case "trade":
      if (c.sell) {
        city.food -= c.amount!;
        city.money = sat(city.money + c.amount! * 2, CITY_RESOURCE_LIMIT);
      } else {
        city.food = sat(city.food + c.amount!, CITY_RESOURCE_LIMIT);
        city.money -= c.amount! * 5;
      }
      break;
    case "treat":
      o.thew = sat(o.thew + 50 * (c.amount ?? 1), 100);
      o.devotion = sat(o.devotion + (c.amount ?? 1), 100);
      break;
    case "allocate":
      city.reserve = sat(city.reserve + o.arms - c.amount!);
      o.arms = c.amount!;
      break;
    case "reward": {
      const g = data.goods.find((g) => g.id === c.goodsId)!;
      city.goods.splice(
        city.goods.findIndex((x) => x.id === g.id),
        1
      );
      if (!g.useflag) o.equip.push(g.id);
      else if (g.arm_code)
        o.armsType = g.arm_code === 1 ? 3 : g.arm_code === 2 ? 5 : 4;
      o.war += g.at;
      o.iq += g.iq;
      if (o.id !== ruler(s, forceId)?.rulerId)
        o.devotion = sat(o.devotion + 8, 100);
      break;
    }
    case "confiscate": {
      const g = data.goods.find((g) => g.id === c.goodsId)!;
      o.equip = o.equip.filter((id) => id !== g.id);
      city.goods.push({ id: g.id, found: true });
      o.war -= g.at;
      o.iq -= g.iq;
      if (o.id !== ruler(s, forceId)?.rulerId)
        o.devotion = sat(o.devotion - 20, 100);
      break;
    }
    case "kill":
      officerDeath(s, o, 'execution', city, reports);
      break;
    case "banish":
      o.status = "free";
      o.forceId = null;
      o.cityId = randInt(s, 0, 37);
      break;
    case "transport":
      city.food -= c.food!;
      city.money -= c.money!;
      city.reserve -= c.arms!;
      break;
    case "battle":
      if (!ai) city.food -= c.food!;
      for (const id of c.officerIds ?? [o.id]) {
        const p = s.officers.find((o) => o.id === id)!;
        p.acted = true;
        p.cityId = null;
      }
      break;
    case "move":
      o.cityId = null;
      break;
  }
  if (!instant.includes(c.kind)) enqueue(s, c, forceId);
  if (logCommand && forceId === s.playerForceId)
    addLog(
      s,
      `${o.name} · ${city.name} · ${labels[c.kind]}${
        instant.includes(c.kind) ? "已执行" : "已下达"
      }${
        c.kind === "treat" ? ` · ${c.amount ?? 1}次` : ["recruit", "allocate", "trade"].includes(c.kind) ? " " + c.amount : ""
      }。`
    );
}
const gate = (s: Game, o: Officer, t: Officer, offset = 50, fix = false) =>
  randInt(s, 0, 99) <=
  (fix ? o.iq - t.iq + offset : (o.iq - t.iq + offset + 256) % 256);
function join(
  s: Game,
  t: Officer,
  force: number,
  city: number,
  lo = 40,
  hi = 79
) {
  t.forceId = force;
  t.status = "active";
  t.cityId = city;
  t.devotion = randInt(s, lo, hi);
}
export function execute(s: Game, c: Order, reports?: OrderReport[]) {
  const city = s.cities[c.cityId],
    o = s.officers.find((o) => o.id === c.officerId)!,
    t = s.officers.find((o) => o.id === c.targetId),
    dest = s.cities[c.targetId!];
  const mine = c.forceId === s.playerForceId;
  /* 回报与月报日志同源同文案；玩家指令及导致玩家失城的策反入收集器。
     台词回报例外：纯表现层，说话人为武将本人，不写日志（见 officerLines.ts）。 */
  const pushAs = (
    speaker: Officer,
    text: string,
    tone: OrderReport["tone"]
  ) => {
    if (mine && reports)
      reports.push({
        officerId: speaker.id,
        officerName: speaker.name,
        kind: c.kind,
        cityId: city.id,
        cityName: city.name,
        text,
        tone,
      });
  };
  const push = (text: string, tone: OrderReport["tone"]) =>
    pushAs(o, text, tone);
  const report = (text: string, tone: OrderReport["tone"] = "info") => {
    if (mine) addLog(s, text);
    push(text, tone);
  };
  if (o.status !== "active" || o.forceId !== c.forceId) {
    if (c.kind === "move") c.remainingMonths = 0;
    report(
      `${o.name}的${labels[c.kind]}取消：执行者已不在本势力任职。`,
      "bad"
    );
    return;
  }
  if (c.kind === "move" && (c.remainingMonths ?? 1) > 1) {
    c.remainingMonths = c.remainingMonths! - 1;
    report(`${o.name}正在前往${dest?.name ?? "目标城池"}，还需${c.remainingMonths}个月。`);
    return;
  }
  const before = { logs: s.logs.length, money: city.money, food: city.food };
  o.acted = false;
  switch (c.kind) {
    case "plunder":
      city.devotion = Math.floor(city.devotion / 2);
      city.farming = Math.floor(city.farming / 2);
      city.commerce = Math.floor(city.commerce / 2);
      city.food = sat(city.food + 5 * (o.war + o.iq), CITY_RESOURCE_LIMIT);
      city.money = sat(city.money + 2 * (o.war + o.iq), CITY_RESOURCE_LIMIT);
      break;

    case "search": {
      /* 搜将权重为 507/2000，即最初 1/8 × 1.3 × 1.3 × 1.2。
         从空手分支挪出；道具仍为 250/2000，钱粮各 500/2000。
         将/物分别抽原 150 门的偶/奇数，
         保留智力门槛及伯乐规则，也保留奇数智力时原有的取整概率。 */
      const r = randInt(s, 0, 1999),
        discovery = r < 757 ? randInt(s, 0, 74) * 2 + (r < 507 ? 0 : 1) : 0;
      if (r >= 757 && r < 1257)
        city.money = sat(
          city.money + 10 + randInt(s, 0, Math.max(1, o.iq * 2) - 1), CITY_RESOURCE_LIMIT
        );
      else if (r >= 1257 && r < 1757)
        city.food = sat(
          city.food + 10 + randInt(s, 0, Math.max(1, o.iq * 2) - 1), CITY_RESOURCE_LIMIT
        );
      else if (r < 757 && discovery < o.iq) {
        if (discovery % 2 === 0) {
          const list = freeOfficersHere(s, city.id);
          if (list.length) {
            const t = pick(s, list);
            if (
              t.bole === o.id ||
              (t.bole === null && randInt(s, 0, 109) < o.iq)
            ) {
              join(s, t, c.forceId, city.id, 70, 99);
              const text = `${o.name}搜索得将：${t.name}。`;
              addLog(s, text);
              push(text, "good");
              /* 原版：被找到武将本人表态（P_SAY_STR13–16 随机 4 选 1）。 */
              pushAs(t, pickLine(searchJoinLines), "good");
            } else {
              /* 伯乐只限制加入；已访到的武将均应报告，避免误报未有发现。 */
              const text = t.bole === null
                ? `${o.name}访到${t.name}。`
                : `${o.name}访到${t.name}，但因伯乐不符，未能招揽。`;
              addLog(s, text);
              push(text, "info");
              pushAs(t, pickLine(searchRefuseLines), "bad");
            }
          }
        } else {
          const list = city.goods.filter((g) => !g.found);
          if (list.length) {
            const item = pick(s, list),
              g = data.goods.find((g) => g.id === item.id)!;
            const cond =
              g.appear_condition[s.period as keyof typeof g.appear_condition];
            if (!cond.bole_person_id1 || cond.bole_person_id1 === o.id + 1) {
              item.found = true;
              const text = `${city.name}发现${g.name}。`;
              addLog(s, text);
              push(text, "good");
            }
          }
        }
      }
      break;
    }
    case "surrender":
      /* 多将招降同一俘虏：先成功者已收编，后续指令不再误报「未成功」。 */
      if (t && t.status === "active" && t.forceId === c.forceId) {
        report(`${t.name}已归降，${o.name}的招降取消。`, "info");
        break;
      }
      if (t?.status === "captive" && t.cityId === city.id && gate(s, o, t)) {
        const dev = t.devotion;
        t.devotion -= Math.floor(dev / 10);
        if (
          dev <= 60 &&
          randInt(s, 0, 99) >= Math.floor(dev / [2, 5, 4, 3, 1][t.character])
        ) {
          join(s, t, c.forceId, city.id);
          const text = `${t.name}接受招降。`;
          addLog(s, text);
          push(text, "good");
          /* 原版：目标武将本人固定台词（STR_WONP）。 */
          pushAs(t, surrenderJoinLine, "good");
        } else {
          const text = `${t.name}拒降，忠诚降至${t.devotion}。`;
          addLog(s, text);
          push(text, "bad");
        }
      }
      break;
    case "move":
      c.remainingMonths = 0;
      if (dest && dest.id !== city.id && (dest.forceId === null || dest.forceId === o.forceId)) {
        dest.forceId = o.forceId;
        o.cityId = dest.id;
      } else o.cityId = city.id;
      break;
    case "transport":
      o.cityId = city.id;
      if (dest?.forceId === c.forceId && randInt(s, 0, 99) > 20) {
        dest.food = sat(dest.food + c.food!, CITY_RESOURCE_LIMIT);
        dest.money = sat(dest.money + c.money!, CITY_RESOURCE_LIMIT);
        dest.reserve = sat(dest.reserve + c.arms!);
        const text = `${city.name}至${dest.name}输送成功。`;
        addLog(s, text);
        push(text, "good");
      } else {
        const text = "输送失败，物资全损。";
        addLog(s, text);
        push(text, "bad");
      }
      break;
    case "alienate":
    case "canvass":
    case "subvert": {
      if (
        !t ||
        t.status !== "active" ||
        t.forceId === c.forceId ||
        t.cityId === null ||
        ruler(s, t.forceId)?.rulerId === t.id ||
        (c.kind === "subvert" && (t.devotion > SUBVERT_DEVOTION_LIMIT || s.cities[t.cityId]?.forceId !== t.forceId))
      )
        break;
      const odds =
        c.kind === "alienate"
          ? [50, 30, 40, 30, 5]
          : c.kind === "canvass"
          ? [15, 40, 30, 20, 5]
          : [30, 10, 20, 60, 5];
      if (
        !gate(s, o, t, c.kind === "canvass" ? 0 : 50, c.kind === "canvass") ||
        randInt(s, 0, 99) < t.devotion ||
        randInt(s, 0, 99) > odds[t.character]
      )
        break;
      if (c.kind === "alienate") t.devotion = sat(t.devotion - 4, 100);
      if (c.kind === "canvass") join(s, t, c.forceId, city.id);
      if (c.kind === "subvert") {
        const tc = s.cities[t.cityId];
        if (tc.satrapId !== t.id) break;
        const old = tc.forceId;
        const forceId = s.forces.some(force => force.id === t.id)
          ? Math.max(...s.forces.map(force => force.id)) + 1 : t.id;
        tc.forceId = forceId;
        for (const p of s.officers)
          if (p.cityId === tc.id && p.forceId === old && p.status === "active")
            p.forceId = forceId;
        s.forces.push({
          id: forceId,
          rulerId: t.id,
          name: t.name + "军",
          character: t.character,
          color: colors[s.forces.length % colors.length],
        });
        const lostCity = old === s.playerForceId;
        const text = `${o.name}对${tc.name}太守${t.name}策反成功，${t.name}携城及驻军自立；${tc.name}${lostCity ? "已脱离我方，" : "现"}归属${t.name}军。`;
        addLog(s, text);
        if (mine || lostCity) reports?.push({
          ...(lostCity ? {
            event: "cityLost" as const,
            ownership: { from: ruler(s, old)?.name ?? "我方", to: t.name + "军" },
          } : {}),
          officerId: o.id, officerName: o.name, kind: c.kind,
          cityId: tc.id, cityName: tc.name, text,
          tone: lostCity ? "bad" : "good",
        });
        break;
      }
      const text = `${o.name}对${t.name}${labels[c.kind]}成功。`;
      addLog(s, text);
      push(text, "good");
      break;
    }
    case "induce": {
      if (!t || t.status !== "active" || t.forceId === null || ruler(s, t.forceId)?.rulerId !== t.id) {
        report(`${o.name}的劝降取消：目标已不再是敌方在任君主。`, "bad");
        break;
      }
      const reason = induceStrength(s, c.forceId, t.forceId).reason;
      if (reason) {
        report(`${o.name}的劝降取消：${reason}。`, "bad");
        break;
      }
      const success = randInt(s, 0, 9999) < induceChance(s, o, t) * 100;
      recordInduceAttempt(s, c.forceId, t.forceId, !success);
      if (!success) {
        report(`${o.name}对${t.name}劝降未成功，对该势力冷却3个月。`, "bad");
        break;
      }
      if (t) {
        const old = t.forceId;
        const oldName = ruler(s, old)?.name ?? t.name + "军";
        for (const p of s.officers)
          if (p.forceId === old) {
            p.forceId = p.cityId !== null || p.id === t.id ? c.forceId : null;
            if (p.forceId === null) p.status = "free";
          }
        for (const x of s.cities) if (x.forceId === old) {
          x.forceId = c.forceId;
          const newName = ruler(s, c.forceId)?.name ?? "对方势力";
          const text = `${o.name}劝降${t.name}成功，${t.name}举国归附；${x.name}由${oldName}转归${newName}。`;
          addLog(s, text);
          reports?.push({
            event: 'cityTransferred', ownership: { from: oldName, to: newName },
            officerId: t.id, officerName: t.name, kind: 'induce',
            cityId: x.id, cityName: x.name, text, tone: mine ? 'good' : 'info',
          });
        }
        const text = `${t.name}举国归附。`;
        addLog(s, text);
        push(text, "good");
      }
      break;
    }
  }
  if (s.logs.length === before.logs) {
    if (c.kind === "search") {
      const money = city.money - before.money,
        food = city.food - before.food;
      report(
        `${o.name}在${city.name}搜索${
          money > 0 ? `获得${money}金` : food > 0 ? `获得${food}粮` : "未有发现"
        }。`,
        money > 0 || food > 0 ? "good" : "info"
      );
    } else if (c.kind === "move") {
      report(
        o.cityId === dest?.id
          ? `${o.name}已抵达${dest.name}。`
          : `${o.name}移动失败，已返回${city.name}。`,
        o.cityId === dest?.id ? "good" : "bad"
      );
    } else if (c.kind === "plunder") {
      report(
        `${o.name}在${city.name}掠夺：金+${city.money - before.money}，粮+${
          city.food - before.food
        }，民忠与农商减半。`
      );
    } else if (
      ["surrender", "alienate", "canvass", "subvert", "induce"].includes(c.kind)
    ) {
      report(
        `${o.name}对${t?.name ?? "原目标"}${labels[c.kind]}未成功。`,
        "bad"
      );
    }
  }
}
