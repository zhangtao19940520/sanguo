import { CITY_RESOURCE_LIMIT } from './data';
import { policies, refreshCorps } from './corps';
import type { Game } from './types';
import { INSPECT_MONTHLY_LIMIT, ensurePopulationMonth } from './population';
import { migrateUnavailableOfficers } from './migrateOfficers';
import { updateSatraps } from './satrap';
const prefix = 'sgby.v2.';
const autoBackupKey = prefix + '0.backup';
export const MAX_SAVE_BYTES = 5 * 1024 * 1024;

/** 与浏览器中的 v2 存档使用相同格式，旧版 v2 文件也可直接导入。 */
export function parseSave(text: string): Game {
  if (new Blob([text]).size > MAX_SAVE_BYTES) throw new Error('存档文件过大，请选择 5 MB 以内的文件');
  let value: unknown;
  try { value = JSON.parse(text.replace(/^\uFEFF/, '')); }
  catch { throw new Error('无法解析存档，请选择导出的 JSON 存档文件'); }
  try {
    // 旧版继位可能重复使用已灭亡君主的势力编号。仅合并同一君主的重复记录。
    if (value && typeof value === 'object' && Array.isArray((value as Game).forces)) {
      const game = value as Game;
      game.forces = game.forces.filter((force, index, forces) => !force ||
        !forces.slice(0, index).some(previous => previous && previous.id === force.id && previous.rulerId === force.rulerId));
    }
    if (validGame(value)) {
      for (const city of value.cities) ensurePopulationMonth(city);
      migrateUnavailableOfficers(value);
      updateSatraps(value);
      refreshCorps(value);
      return value;
    }
  } catch { /* 不信任外部文件中的嵌套结构。 */ }
  throw new Error('存档无效或版本不兼容，仅支持完整的 v2 非战斗存档');
}

export function serializeSave(s: Game): string {
  if (!validGame(s)) throw new Error('当前进度不可导出，请在战争及月末执行结束后重试');
  return JSON.stringify(s);
}

export function downloadSave(s: Game, label: string): void {
  const blob = new Blob([serializeSave(s)], { type: 'application/json;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `新三国霸业-v2-${label}-${s.year}年${s.month}月.json`;
  document.body.appendChild(link);
  try { link.click(); }
  finally {
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
}
const integer = (
  v: unknown,
  min = 0,
  max = Number.MAX_SAFE_INTEGER
): v is number =>
  Number.isSafeInteger(v) && (v as number) >= min && (v as number) <= max;
export function validGame(v: unknown): v is Game {
  if (!v || typeof v !== 'object') return false;
  const s = v as Game;
  if (
    s.version !== 2 ||
    (s.difficulty !== undefined && !['easy', 'normal', 'hard'].includes(s.difficulty)) ||
    (s.officerLifespan !== undefined && s.officerLifespan !== true) ||
    s.successionAfterMonth !== undefined ||
    s.phase !== 'orders' ||
    s.battle ||
    !['1', '2', '3', '4'].includes(s.period) ||
    !integer(s.year, 190) ||
    !integer(s.month, 1, 12) ||
    !Number.isInteger(s.rngState) ||
    !integer(s.cursor, 0, 200) ||
    !Array.isArray(s.cities) ||
    s.cities.length !== 38 ||
    !Array.isArray(s.officers) ||
    !s.officers.length ||
    !Array.isArray(s.forces) ||
    !Array.isArray(s.orders) ||
    !Array.isArray(s.logs) ||
    !Array.isArray(s.succession) ||
    !['playing', 'win', 'lose'].includes(s.over)
  )
    return false;
  const ids = new Set(s.officers.filter(Boolean).map((o) => o.id));
  const forceIds = new Set(s.forces.filter(Boolean).map(f => f.id));
  const forceId = (id: unknown) => id === null || forceIds.has(id as number);
  const officerId = (id: unknown) => id === null || ids.has(id as number);
  if (
    ids.size !== s.officers.length ||
    forceIds.size !== s.forces.length ||
    !s.forces.every(f => f && integer(f.id) && typeof f.name === 'string' &&
      ids.has(f.rulerId) && integer(f.character) && typeof f.color === 'string') ||
    !s.succession.every(id => ids.has(id)) ||
    !s.forces.some((f) => f && f.id === s.playerForceId)
  )
    return false;
  if (s.induceAttempts !== undefined) {
    if (!Array.isArray(s.induceAttempts)) return false;
    const pairs = new Set<string>();
    for (const attempt of s.induceAttempts) {
      if (!attempt || !forceIds.has(attempt.forceId) || !forceIds.has(attempt.targetForceId) ||
          attempt.forceId === attempt.targetForceId || !integer(attempt.month, 0, s.year * 12 + s.month) ||
          typeof attempt.failed !== 'boolean') return false;
      const pair = `${attempt.forceId}:${attempt.targetForceId}`;
      if (pairs.has(pair)) return false;
      pairs.add(pair);
    }
  }
  if (s.corps !== undefined) {
    if (!Array.isArray(s.corps)) return false;
    const groupIds = new Set<number>(), members = new Set<number>();
    const defenseMode = (v: unknown) => v === 'manual' || v === 'auto';
    for (const g of s.corps) {
      if (!g || !integer(g.id, 1) || groupIds.has(g.id) ||
          !Object.prototype.hasOwnProperty.call(policies, g.policy) || !defenseMode(g.defense) ||
          !(g.commanderId === null || ids.has(g.commanderId)) || !Array.isArray(g.cities) || !g.cities.length) return false;
      groupIds.add(g.id);
      for (const c of g.cities) {
        if (!c || !integer(c.id, 0, s.cities.length - 1) || members.has(c.id) ||
            s.cities[c.id]?.forceId !== s.playerForceId ||
            (c.defense !== undefined && !defenseMode(c.defense))) return false;
        members.add(c.id);
      }
    }
  }
  if (!s.logs.every(l => l && integer(l.year) && integer(l.month, 1, 12) && typeof l.text === 'string' && (l.details === undefined ||
      (Array.isArray(l.details) && l.details.every(text => typeof text === 'string'))))) return false;
  const cityId = (id: unknown) => id === null || integer(id, 0, 37);
  return (
    s.cities.every(
      (c, i) =>
        c &&
        c.id === i &&
        typeof c.name === 'string' &&
        integer(c.x) && integer(c.y) &&
        forceId(c.forceId) && officerId(c.satrapId) &&
        integer(c.farming) && integer(c.farmingLimit) &&
        integer(c.commerce) && integer(c.commerceLimit) && integer(c.avoid) &&
        integer(c.population) &&
        integer(c.populationLimit, 1) &&
        integer(c.devotion, 0, 100) &&
        (c.populationMonth === undefined || (
          c.populationMonth !== null &&
          integer(c.populationMonth.start) &&
          integer(c.populationMonth.recruited, 0, Math.floor(c.populationMonth.start / 100)) &&
          integer(c.populationMonth.inspectGains, 0, INSPECT_MONTHLY_LIMIT) &&
          integer(c.populationMonth.arrivals, 0, INSPECT_MONTHLY_LIMIT * 500)
        )) &&
        integer(c.food, 0, CITY_RESOURCE_LIMIT) &&
        integer(c.money, 0, CITY_RESOURCE_LIMIT) &&
        integer(c.reserve, 0, 65535) &&
        integer(c.mapId, 0, 6) &&
        integer(c.state, 0, 4) &&
        Array.isArray(c.neighbors) &&
        c.neighbors.every((n) => integer(n, 0, 37)) &&
        Array.isArray(c.goods) &&
        c.goods.every(
          (g) => g && integer(g.id, 1, 33) && typeof g.found === 'boolean'
        )
    ) &&
    s.officers.every(
      (o) =>
        o &&
        integer(o.id) &&
        typeof o.name === 'string' &&
        forceId(o.forceId) && forceId(o.oldForceId) &&
        integer(o.devotion, 0, 255) && integer(o.character) &&
        integer(o.experience) && Number.isSafeInteger(o.birthYear) && integer(o.age) &&
        officerId(o.bole) && cityId(o.appearCity) && integer(o.specialty) &&
        typeof o.acted === 'boolean' &&
        cityId(o.cityId) &&
        integer(o.arms, 0, 65535) &&
        integer(o.level, 1, 20) &&
        integer(o.iq, 0, 255) &&
        integer(o.war, 0, 255) &&
        integer(o.thew, 0, 255) &&
        integer(o.armsType, 0, 5) &&
        ['active', 'free', 'hidden', 'captive', 'dead'].includes(o.status) &&
        Array.isArray(o.equip) &&
        o.equip.length <= 2 &&
        o.equip.every((id) => integer(id, 1, 33))
    ) &&
    s.orders.every(
      (o) =>
        o &&
        ['assart', 'business', 'search', 'govern', 'inspect', 'surrender', 'kill',
          'banish', 'reward', 'confiscate', 'trade', 'treat', 'transport', 'move',
          'alienate', 'canvass', 'subvert', 'induce', 'recon', 'recruit', 'allocate',
          'plunder', 'battle'].includes(o.kind) &&
        forceIds.has(o.forceId) &&
        (o.remainingMonths === undefined || (o.kind === 'move' && integer(o.remainingMonths, 0, 37))) &&
        ['targetId', 'amount', 'money', 'food', 'arms', 'goodsId'].every(key => {
          const value = o[key as keyof typeof o];
          return value === undefined || integer(value);
        }) &&
        (o.sell === undefined || typeof o.sell === 'boolean') &&
        (o.officerIds === undefined || (Array.isArray(o.officerIds) && o.officerIds.every(id => ids.has(id)))) &&
        ids.has(o.officerId) &&
        integer(o.cityId, 0, 37) &&
        integer(o.slot, 0, 199)
    ) &&
    new Set(s.orders.map((o) => o.slot)).size === s.orders.length
  );
}
function loadKey(key: string): Game | null {
  try {
    const text = localStorage.getItem(key);
    if (!text) return null;
    return parseSave(text);
  } catch {
    return null;
  }
}
export function load(slot: number): Game | null {
  return loadKey(prefix + slot) ?? (slot === 0 ? loadKey(autoBackupKey) : null);
}

/** 自动档不可用时，仍可从已有手动档继续，避免主菜单锁死。 */
export function loadResume(): Game | null {
  return load(0) ?? load(1) ?? load(2) ?? load(3);
}

export function save(s: Game, slot = 0): string | null {
  if (s.phase !== 'orders' || s.battle)
    return '战争及月末执行期间不可存档，刷新将恢复上个月度存档';
  try {
    const text = serializeSave(s);
    if (slot === 0) {
      if (s.over !== 'playing') return null;
      const previous = loadKey(prefix + slot);
      if (previous && previous.over === 'playing') {
        localStorage.setItem(autoBackupKey, serializeSave(previous));
      }
    }
    localStorage.setItem(prefix + slot, text);
    return null;
  } catch {
    return '存档失败：进度校验未通过或浏览器存储不可用，原存档已保留';
  }
}
export function remove(slot: number) {
  try {
    localStorage.removeItem(prefix + slot);
  } catch {
    /* Storage may be disabled. */
  }
}
