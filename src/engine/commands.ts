import type { GameState, ID, Officer } from './types';
import { log, resolveCombat } from './combat';
import { rand, randInt, chance } from './rng';
import type { Encounter } from './battle/types';

export type DevelopStat = 'agriculture' | 'commerce' | 'security' | 'defense';

export type Command =
  | { type: 'develop'; cityId: ID; officerId: ID; stat: DevelopStat }
  | { type: 'recruit'; cityId: ID; officerId: ID; count: number }
  | { type: 'search'; cityId: ID; officerId: ID }
  | { type: 'employ'; officerId: ID; targetId: ID }
  | { type: 'release'; officerId: ID; targetId: ID }
  | { type: 'execute'; officerId: ID; targetId: ID }
  | { type: 'allocate'; officerId: ID; troops: number }
  | { type: 'allocateAll'; cityId: ID; officerIds?: ID[] }
  | { type: 'move'; officerIds: ID[]; toCityId: ID }
  | { type: 'march'; officerIds: ID[]; fromCityId: ID; toCityId: ID };

export const CAP: Record<DevelopStat, number> = { agriculture: 1000, commerce: 1000, security: 100, defense: 100 };
export const DEVELOP_COST = 50;
export const RECRUIT_MIN = 500;
export const RECRUIT_MAX_ONCE = 5000;
export const CITY_MAX_TROOPS = 100000;
export const MARCH_MIN_TROOPS = 500;
export const MARCH_FOOD_RATE = 0.3;
export const RECRUIT_COST = 1000; // 每城每月一次，费用固定

/* 每名武将带兵上限 = 统率×150；部队上限为出征武将之和（去人数上限后防"一员超将吞全国兵"）。
   尺度校准：8 回合制下破城需约 3.3× 守军，×150 使"5 名将 ≈ 6.5 万"刚好打破中型城，大城需 8-10 将阵容深度【占位】 */
export const COMMAND_RATE = 150;
export function marchCapacity(officers: Array<Pick<Officer, 'leadership'>>): number {
  let sum = 0;
  for (const o of officers) sum += o.leadership * COMMAND_RATE;
  return sum;
}

const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));

/* 征兵上限随执行武将魅力：500 + 魅力×45，满魅 5000。魅力=募兵号召力，给它第二个用途 */
export function recruitCap(officer: Officer): number {
  return Math.min(RECRUIT_MAX_ONCE, RECRUIT_MIN + officer.charm * 45);
}

/* 指令战报用中文标签 */
const STAT_LABEL: Record<DevelopStat, string> = {
  agriculture: '开垦农业',
  commerce: '发展商业',
  security: '巡查治安',
  defense: '修筑城防',
};

/* 仅玩家操作写战报：AI 每回合大量内政，写日志会淹没月度战报 */
function logPlayer(state: GameState, forceId: ID, text: string) {
  if (forceId === state.playerForceId) log(state, 'event', text);
}

export type BattleHandler = (encounter: Encounter) => void;

export function applyCommand(state: GameState, cmd: Command, onBattle?: BattleHandler): { state: GameState; error: string | null } {
  const s = structuredClone(state);
  const error = execCommand(s, cmd, s.playerForceId, onBattle);
  return error ? { state, error } : { state: s, error: null };
}

function officerFor(state: GameState, officerId: ID, forceId: ID): Officer | string {
  const o = state.officers[officerId];
  if (!o || o.status !== 'active') return '武将不可用';
  if (o.forceId !== forceId) return '非本势力武将';
  if (o.acted) return `${o.name}本月已行动`;
  return o;
}

export function execCommand(state: GameState, cmd: Command, forceId: ID, onBattle?: BattleHandler): string | null {
  if (state.over !== 'playing') return '本局已经结束';
  switch (cmd.type) {
    case 'develop': {
      const city = state.cities[cmd.cityId];
      if (city.forceId !== forceId) return '非本势力城池';
      const o = officerFor(state, cmd.officerId, forceId);
      if (typeof o === 'string') return o;
      if (o.cityId !== city.id) return '武将不在该城';
      if (city.gold < DEVELOP_COST) return '金钱不足';
      city.gold -= DEVELOP_COST;
      const attr = cmd.stat === 'defense' ? o.leadership : o.politics;
      const gain = Math.round(4 + attr * 0.12 + rand(state) * 4);
      city[cmd.stat] = Math.min(CAP[cmd.stat], city[cmd.stat] + gain);
      o.acted = true;
      logPlayer(state, forceId, `${o.name}在${city.name}${STAT_LABEL[cmd.stat]}，现值 ${city[cmd.stat]}。`);
      return null;
    }
    case 'recruit': {
      const city = state.cities[cmd.cityId];
      if (city.forceId !== forceId) return '非本势力城池';
      if (city.recruited) return '本月该城已征兵';
      const o = officerFor(state, cmd.officerId, forceId);
      if (typeof o === 'string') return o;
      if (o.cityId !== city.id) return '武将不在该城';
      const count = Math.floor(cmd.count);
      const cap = recruitCap(o);
      if (count < RECRUIT_MIN || count > cap) return `征兵数量须在 ${RECRUIT_MIN}~${cap} 之间`;
      if (city.troops + count > CITY_MAX_TROOPS) return '超出城池兵力上限';
      if (city.gold < RECRUIT_COST) return '金钱不足';
      city.gold -= RECRUIT_COST;
      city.troops += count;
      city.recruited = true;
      city.security = Math.max(0, city.security - Math.ceil(count / 1000));
      o.acted = true;
      logPlayer(state, forceId, `${o.name}在${city.name}征兵 ${count}，现有守军 ${city.troops}。`);
      return null;
    }
    case 'search': {
      const city = state.cities[cmd.cityId];
      if (city.forceId !== forceId) return '非本势力城池';
      const o = officerFor(state, cmd.officerId, forceId);
      if (typeof o === 'string') return o;
      if (o.cityId !== city.id) return '武将不在该城';
      // 结果一：寻访人才（原有机制，找到是天下新闻，AI 找到也播报）
      const p = 0.35 + o.intelligence * 0.003;
      const found = state.officers.filter(
        (t) => t.status === 'hidden' && t.cityId === city.id && rand(state) < p,
      );
      for (const t of found) {
        t.status = 'free';
        log(state, 'event', `${o.name}在${city.name}寻访到${t.name}。`);
      }
      // 结果二：意外收获（金/粮）。与人才判定独立，可同时发生；
      // 收获率 0.25 + 智力×0.002（智力 70 ≈ 39%，约每 2-3 次有一回）；
      // 金 55% / 粮 45%，金额随城市商业/农业缩放：商市盛则资助多，粮仓足则余粮多
      let lootText = '';
      const pLoot = 0.25 + o.intelligence * 0.002;
      if (rand(state) < pLoot) {
        if (chance(state, 0.55)) {
          const gain = Math.round((150 + randInt(state, 0, 250) + o.intelligence * 2) * (0.5 + city.commerce / 1000));
          city.gold += gain;
          lootText = `获乡绅资助，得金 ${gain}`;
        } else {
          const gain = Math.round((800 + randInt(state, 0, 1200) + o.intelligence * 10) * (0.5 + city.agriculture / 1000));
          city.food += gain;
          lootText = `购得余粮 ${gain}`;
        }
      }
      // 反馈覆盖全部四种结局：人才+收获 / 仅人才 / 仅收获 / 均无
      if (lootText) logPlayer(state, forceId, `${o.name}在${city.name}寻访，${lootText}。`);
      else if (found.length === 0) logPlayer(state, forceId, `${o.name}在${city.name}寻访，未搜索到任何收获。`);
      o.acted = true;
      return null;
    }
    case 'employ': {
      const o = officerFor(state, cmd.officerId, forceId);
      if (typeof o === 'string') return o;
      const target = state.officers[cmd.targetId];
      if (!target) return '目标不存在';
      if (target.status !== 'free' && target.status !== 'captive') return '目标无法登用';
      if (target.status === 'captive' && target.forceId !== forceId) return '非本势力俘虏';
      const ruling = state.forces.find((f) => f.rulerId === target.id);
      if (ruling && state.cities.some((c) => c.forceId === ruling.id)) return '在任君主不可登用';
      const city = state.cities[o.cityId];
      if (city.forceId !== forceId) return '武将所在城池异常';
      if (target.cityId !== o.cityId) return '目标不在同城';
      const p = 0.45 + (o.charm - 50) * 0.005 + (target.status === 'captive' ? 0.25 : 0);
      if (rand(state) < p) {
        target.status = 'active';
        target.forceId = forceId;
        target.cityId = o.cityId;
        target.loyalty = 60 + randInt(state, 0, 25);
        target.acted = false;
        log(state, 'event', `${target.name}响应${state.forces[forceId].name}的征召出仕。`);
      } else {
        log(state, 'event', `${target.name}拒绝了登用。`);
      }
      o.acted = true;
      return null;
    }
    case 'release': {
      const o = officerFor(state, cmd.officerId, forceId);
      if (typeof o === 'string') return o;
      const target = state.officers[cmd.targetId];
      if (!target || target.status !== 'captive') return '目标不是俘虏';
      if (target.forceId !== forceId) return '非本势力俘虏';
      const city = state.cities[o.cityId];
      if (target.cityId !== o.cityId) return '目标不在同城';
      target.status = 'free';
      target.forceId = null;
      target.loyalty = 50;
      o.acted = true;
      logPlayer(state, forceId, `${o.name}将${target.name}释放，${target.name}归于${city.name}民间。`);
      return null;
    }
    case 'execute': {
      const o = officerFor(state, cmd.officerId, forceId);
      if (typeof o === 'string') return o;
      const target = state.officers[cmd.targetId];
      if (!target || target.status !== 'captive') return '目标不是俘虏';
      if (target.forceId !== forceId) return '非本势力俘虏';
      const city = state.cities[o.cityId];
      if (target.cityId !== o.cityId) return '目标不在同城';
      target.status = 'dead';
      o.acted = true;
      // 兔死狐悲：杀降使己方诸将心寒，忠诚 -2（引擎不记录俘虏出身，无法惩罚其原势力，改为己方小惩罚，防无成本杀才）
      const UNSETTLE = 2;
      for (const w of state.officers) {
        if (w.status === 'active' && w.forceId === forceId && w.id !== o.id) {
          w.loyalty = Math.max(0, w.loyalty - UNSETTLE);
        }
      }
      logPlayer(state, forceId, `${o.name}将${target.name}处斩于${city.name}。军中闻之，诸将心有戚戚（忠诚 -${UNSETTLE}）。`);
      return null;
    }
    case 'move': {
      if (cmd.officerIds.length === 0) return '未选择武将';
      const officers: Officer[] = [];
      for (const id of cmd.officerIds) {
        const o = officerFor(state, id, forceId);
        if (typeof o === 'string') return o;
        officers.push(o);
      }
      const from = officers[0].cityId;
      if (!officers.every((o) => o.cityId === from)) return '武将不在同一城';
      const target = state.cities[cmd.toCityId];
      if (!state.cities[from].neighbors.includes(target.id)) return '目标城池不相邻';
      if (target.forceId !== forceId) return '只能移往本势力城池';
      for (const o of officers) {
        o.cityId = target.id;
        o.acted = true;
        o.troops = 0; // 部曲留在原城驻防
      }
      return null;
    }
    case 'allocate': {
      /* 分配部曲：0 ~ min(统御上限, 城内预备+本部现额)；纯管理操作，不消耗行动 */
      const o = officerFor(state, cmd.officerId, forceId);
      if (typeof o === 'string') return o;
      const city = state.cities[o.cityId];
      if (city.forceId !== forceId) return '非本势力城池';
      let assigned = 0;
      for (const w of state.officers) {
        if (w.status === 'active' && w.forceId === forceId && w.cityId === city.id && w.id !== o.id) assigned += w.troops ?? 0;
      }
      const reserve = Math.max(0, city.troops - assigned);
      const cap = o.leadership * COMMAND_RATE;
      o.troops = clamp(Math.floor(cmd.troops), 0, Math.min(cap, reserve));
      return null;
    }
    case 'allocateAll': {
      /* 自动分兵：按给定顺序（UI 传当前列表排序，缺省为剧本顺序）从上到下逐将填满统御上限 */
      const city = state.cities[cmd.cityId];
      if (city.forceId !== forceId) return '非本势力城池';
      const here = (o: Officer) => o.status === 'active' && o.forceId === forceId && o.cityId === city.id;
      let list: Officer[];
      if (cmd.officerIds && cmd.officerIds.length > 0) {
        list = cmd.officerIds.map((id) => state.officers[id]).filter((o) => o && here(o));
        if (list.length === 0) return '城内无在编武将';
      } else {
        list = state.officers.filter(here);
        if (list.length === 0) return '城内无在编武将';
      }
      for (const o of list) o.troops = 0;
      let pool = city.troops;
      for (const o of list) {
        if (pool <= 0) break;
        const grant = Math.min(o.leadership * COMMAND_RATE, pool);
        o.troops = grant;
        pool -= grant;
      }
      return null;
    }
    case 'march': {
      const from = state.cities[cmd.fromCityId];
      const to = state.cities[cmd.toCityId];
      if (!from || !to) return '城池不存在';
      if (from.forceId !== forceId) return '非本势力城池';
      if (!from.neighbors.includes(to.id)) return '目标城池不相邻';
      if (to.forceId === forceId) return '不能攻打本势力城池';
      if (cmd.officerIds.length === 0) return '请选择出征武将';
      if (new Set(cmd.officerIds).size !== cmd.officerIds.length) return '出征武将不能重复';
      const officers: Officer[] = [];
      for (const id of cmd.officerIds) {
        const o = officerFor(state, id, forceId);
        if (typeof o === 'string') return o;
        if (o.cityId !== from.id) return '武将不在出发城';
        officers.push(o);
      }
      /* 兵力 = 所选武将部曲合计（分配时已受统御上限约束），不再手填 */
      let troops = 0;
      for (const o of officers) troops += o.troops ?? 0;
      if (!Number.isSafeInteger(troops) || troops > from.troops) return '部曲超过城内兵力，请重新分兵';
      if (troops < MARCH_MIN_TROOPS) return `部曲合计 ${troops}，不足${MARCH_MIN_TROOPS}，请先分配兵力`;
      const foodCost = Math.ceil(troops * MARCH_FOOD_RATE);
      if (from.food < foodCost) return '军粮不足';
      from.troops -= troops;
      from.food -= foodCost;
      for (const o of officers) { o.troops = 0; o.acted = true; }
      if (onBattle && to.forceId !== null && to.troops > 0) {
        onBattle({ attackerIds: officers.map((o) => o.id), attackTroops: troops, fromCityId: from.id, targetCityId: to.id, attackerForceId: forceId, defenderForceId: to.forceId });
      } else resolveCombat(state, officers, troops, from, to);
      return null;
    }
  }
}
