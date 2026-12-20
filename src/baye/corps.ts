import { capacity, here, ruler } from './data';
import { inspectPopulationGain, recruitMax } from './population';
import { cost, domesticLimitReason, labels, make, validate } from './strategy';
import type { City, Command, Corps, CorpsPolicy, Game, IncomeEntry, Officer, OrderKind } from './types';

export const policies: Record<CorpsPolicy, string> = {
  balanced: '均衡发展', devotion: '安抚民心', prevention: '防灾为先',
  farming: '农业为先', commerce: '商业为先', population: '休养生息',
};
const numbers = new Intl.NumberFormat('zh-CN-u-nu-hanidec');
export function corpsName(id: number) {
  const tens = Math.floor(id / 10);
  const numeral = id < 10 ? numbers.format(id) : id < 100
    ? (tens === 1 ? '' : numbers.format(tens)) + '十' + (id % 10 ? numbers.format(id % 10) : '') : String(id);
  return '第' + numeral + '军团';
}
export function rulerCityId(s: Game): number | null {
  const chief = s.officers.find(o => o.id === ruler(s, s.playerForceId)?.rulerId);
  if (!chief || chief.status !== 'active' || chief.forceId !== s.playerForceId) return null;
  // 移动、出征在下令时会清空驻城，抵达前仍将出发城保留为君主直辖。
  const id = chief.cityId ?? s.orders.find(order => order.forceId === s.playerForceId &&
    (order.officerId === chief.id || order.officerIds?.includes(chief.id)))?.cityId;
  return id !== undefined && s.cities[id]?.forceId === s.playerForceId ? id : null;
}
export function corpsForCity(s: Game, city: City): Corps | undefined {
  if (city.forceId !== s.playerForceId || city.id === rulerCityId(s)) return undefined;
  return s.corps?.find(group => group.cities.some(member => member.id === city.id));
}
export function incomeRows(s: Game, income: readonly IncomeEntry[]) {
  const rows = new Map<string, { key: string; kind: 'corps' | 'city'; name: string; tax: number; grain: number }>();
  for (const entry of income) {
    const corps = corpsForCity(s, s.cities[entry.cityId]);
    const key = corps ? `corps-${corps.id}` : `city-${entry.cityId}`;
    const row = rows.get(key);
    if (row) {
      row.tax += entry.tax;
      row.grain += entry.grain;
    } else {
      rows.set(key, {
        key, kind: corps ? 'corps' : 'city', name: corps ? corpsName(corps.id) : entry.cityName,
        tax: entry.tax, grain: entry.grain,
      });
    }
  }
  return [...rows.values()].sort((a, b) => Number(a.kind === 'city') - Number(b.kind === 'city'));
}
export function commander(s: Game, corps: Corps) {
  return corps.cities.flatMap(({ id }) => here(s, s.cities[id]))
    .sort((a, b) => b.iq - a.iq || Number(b.id === corps.commanderId) - Number(a.id === corps.commanderId) || a.id - b.id)[0];
}
export function refreshCorps(s: Game) {
  if (!s.corps) return;
  const direct = rulerCityId(s);
  for (const corps of s.corps) {
    corps.cities = corps.cities.filter(({ id }) => s.cities[id].forceId === s.playerForceId && id !== direct);
    corps.commanderId = commander(s, corps)?.id ?? null;
  }
  s.corps = s.corps.filter(c => c.cities.length);
}
export function automaticDefense(s: Game, city: City) {
  const corps = corpsForCity(s, city);
  const member = corps?.cities.find(c => c.id === city.id);
  return !!corps && (member?.defense ?? corps.defense) === 'auto';
}
function priorities(city: City, policy: CorpsPolicy): OrderKind[] {
  const list: OrderKind[] = [];
  if (city.state) list.push('govern');
  if (policy !== 'population' && !city.state) list.push('recruit');
  if (policy === 'population' && inspectPopulationGain(city)) list.push('inspect');
  if (policy === 'devotion' && city.devotion < 100) list.push('inspect');
  if (policy === 'prevention') list.push('govern');
  if (policy === 'farming') list.push('assart');
  if (policy === 'commerce') list.push('business');
  if (city.devotion < 70) list.push('inspect');
  if (city.farming / Math.max(1, city.farmingLimit) <= city.commerce / Math.max(1, city.commerceLimit))
    list.push('assart', 'business');
  else list.push('business', 'assart');
  list.push('govern', 'inspect');
  // 内政均已无法继续提升时，让闲置武将搜索人才和物资。
  if ((['assart', 'business', 'govern', 'inspect'] as OrderKind[])
    .every(kind => domesticLimitReason(city, kind))) list.push('search');
  return [...new Set(list)];
}
function snapshot(city: City, officer?: Officer): Record<string, number> {
  return { 农业: city.farming, 商业: city.commerce, 民忠: city.devotion, 防灾: city.avoid,
    人口: city.population, 金钱: city.money, 预备役: city.reserve,
    ...(officer ? { 兵力: officer.arms, 体力: officer.thew, 忠诚: officer.devotion } : {}) };
}
function changes(before: Record<string, number>, after: Record<string, number>) {
  return Object.entries(before).flatMap(([label, value]) => {
    const delta = after[label] - value;
    return delta ? [label + (delta > 0 ? '+' : '') + delta] : [];
  });
}
function delegateCity(s: Game, city: City, policy: CorpsPolicy) {
  const officers = here(s, city).sort((a, b) => b.iq - a.iq || a.id - b.id);
  const tasks: string[] = [];
  const before = snapshot(city);
  const initialState = city.state;
  const busy = officers.filter(o => o.acted);
  let actions = 0;
  function perform(o: Officer, cmd: Command) {
    const beforeAction = snapshot(city, o);
    const disaster = city.state;
    make(s, cmd, s.playerForceId, false, false);
    const result = changes(beforeAction, snapshot(city, o));
    if (disaster && !city.state) result.unshift('灾情已解除');
    tasks.push(`${o.name} · ${labels[cmd.kind]}${cmd.amount === undefined ? '' : cmd.amount + (cmd.kind === 'treat' ? '次' : '人')}：${result.join('、') || '无数值变化'}`);
  }
  // 先验证宴请后的完整行动，避免城市满发展、队列已满或资金不足时白花宴请费。
  function plan(o: Officer, kind: OrderKind) {
    const deficit = officers.reduce((n, person) => n + Math.max(0, capacity(person) - person.arms), 0);
    let preview = s, targetCity = city;
    let treat: Command | undefined;
    if (o.thew < cost(kind).thew) {
      const amount = Math.max(1, Math.ceil((cost(kind).thew + cost('treat').thew - o.thew) / 50));
      treat = { cityId: city.id, officerId: o.id, kind: 'treat', amount };
      targetCity = { ...city, money: city.money - cost('treat').money * amount };
      const restored = { ...o, thew: Math.min(100, o.thew - cost('treat').thew + 50 * amount) };
      preview = { ...s, cities: s.cities.map(c => c.id === city.id ? targetCity : c),
        officers: s.officers.map(person => person.id === o.id ? restored : person) };
    }
    const cmd: Command = { cityId: city.id, officerId: o.id, kind,
      amount: kind === 'recruit' ? Math.min(deficit, recruitMax(targetCity)) : undefined };
    const treatError = treat && validate(s, treat);
    const error = treatError ? '体力不足，自动宴请失败：' + treatError : validate(preview, cmd);
    return { cmd, treat, error };
  }
  function distribute() {
    for (const o of officers) {
      const amount = Math.min(city.reserve, capacity(o) - o.arms);
      if (amount <= 0) continue;
      o.arms += amount;
      city.reserve -= amount;
      tasks.push(`${o.name} · 补兵${amount}：兵力+${amount}、预备役-${amount}`);
    }
  }
  distribute();
  const idle = officers.filter(o => !o.acted);
  // Re-evaluate the city's highest priority after each successful action.
  while (idle.length) {
    let issued = false;
    for (const kind of priorities(city, policy)) {
      const deficit = officers.reduce((n, o) => n + Math.max(0, capacity(o) - o.arms), 0);
      if (kind === 'recruit' && deficit === 0) continue;
      const candidates = kind === 'recruit' || kind === 'govern' ? [...idle].reverse() : idle;
      for (const o of candidates) {
        const { cmd, treat, error } = plan(o, kind);
        if (error) continue;
        if (treat) perform(o, treat);
        perform(o, cmd);
        actions++;
        if (kind === 'recruit') distribute();
        idle.splice(idle.indexOf(o), 1);
        issued = true;
        break;
      }
      if (issued) break;
    }
    if (!issued) break;
  }
  for (const o of busy) tasks.push(o.name + ' · 已手动下令，本月不再委任');
  for (const o of idle) {
    const reasons = new Set<string>();
    for (const kind of priorities(city, policy)) {
      const deficit = officers.reduce((n, o) => n + Math.max(0, capacity(o) - o.arms), 0);
      if (kind === 'recruit' && deficit === 0) continue;
      const { error } = plan(o, kind);
      if (error) reasons.add(error);
    }
    tasks.push(o.name + ' · 待命：' + ([...reasons].join('；') || '无可执行指令'));
  }
  const gains = changes(before, snapshot(city));
  if (initialState && !city.state) gains.unshift('灾情已解除');
  return { actions, details: [city.name + ' · 委任合计：' + (gains.join('、') || '农商民忠等无变化'),
    ...tasks.map(task => city.name + ' · ' + task),
    ...(!officers.length ? [city.name + ' · 无驻城武将，无法执行委任'] : [])] };
}
export function delegateCorps(s: Game) {
  refreshCorps(s);
  for (const corps of s.corps ?? []) {
    const results = corps.cities.map(({ id }) => delegateCity(s, s.cities[id], corps.policy));
    const actions = results.reduce((sum, result) => sum + result.actions, 0);
    s.logs.push({ year: s.year, month: s.month, text: corpsName(corps.id) + '月报 · ' + policies[corps.policy] + ' · ' + results.length + '城 · 执行' + actions + '项内政', details: results.flatMap(result => result.details) });
  }
}
