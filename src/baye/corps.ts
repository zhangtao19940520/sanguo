import { capacity, here } from './data';
import { inspectPopulationGain, recruitMax } from './population';
import { labels, make, validate } from './strategy';
import type { City, Command, Corps, CorpsPolicy, Game, OrderKind } from './types';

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
export function commander(s: Game, corps: Corps) {
  return corps.cities.flatMap(({ id }) => here(s, s.cities[id]))
    .sort((a, b) => b.iq - a.iq || Number(b.id === corps.commanderId) - Number(a.id === corps.commanderId) || a.id - b.id)[0];
}
export function refreshCorps(s: Game) {
  if (!s.corps) return;
  for (const corps of s.corps) {
    corps.cities = corps.cities.filter(({ id }) => s.cities[id].forceId === s.playerForceId);
    corps.commanderId = commander(s, corps)?.id ?? null;
  }
  s.corps = s.corps.filter(c => c.cities.length);
}
export function automaticDefense(s: Game, city: City) {
  if (city.forceId !== s.playerForceId) return false;
  for (const corps of s.corps ?? []) {
    const member = corps.cities.find(c => c.id === city.id);
    if (member) return (member.defense ?? corps.defense) === 'auto';
  }
  return false;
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
  return [...new Set(list)];
}
function delegateCity(s: Game, city: City, policy: CorpsPolicy) {
  const officers = here(s, city).sort((a, b) => b.iq - a.iq || a.id - b.id);
  const tasks: string[] = [];
  function distribute() {
    for (const o of officers) {
      const amount = Math.min(city.reserve, capacity(o) - o.arms);
      if (amount <= 0) continue;
      o.arms += amount;
      city.reserve -= amount;
      tasks.push(o.name + '补兵' + amount);
    }
  }
  distribute();
  const idle = officers.filter(o => !o.acted);
  // Re-evaluate the city's highest priority after each successful action.
  while (idle.length) {
    let issued = false;
    for (const kind of priorities(city, policy)) {
      const deficit = officers.reduce((n, o) => n + Math.max(0, capacity(o) - o.arms), 0);
      const amount = kind === 'recruit' ? Math.min(deficit, recruitMax(city)) : undefined;
      if (amount === 0) continue;
      const candidates = kind === 'recruit' || kind === 'govern' ? [...idle].reverse() : idle;
      for (const o of candidates) {
        const cmd: Command = { cityId: city.id, officerId: o.id, kind, amount };
        if (validate(s, cmd)) continue;
        make(s, cmd, s.playerForceId, false, false);
        tasks.push(o.name + labels[kind] + (amount ?? ''));
        if (kind === 'recruit') distribute();
        idle.splice(idle.indexOf(o), 1);
        issued = true;
        break;
      }
      if (issued) break;
    }
    if (!issued) break;
  }
  if (idle.length) tasks.push(idle.length + '将待命（无可执行指令）');
  return city.name + ' · ' + (tasks.join('、') || '无待命武将');
}
export function delegateCorps(s: Game) {
  refreshCorps(s);
  for (const corps of s.corps ?? []) {
    const details = corps.cities.map(({ id }) => delegateCity(s, s.cities[id], corps.policy));
    s.logs.push({ year: s.year, month: s.month, text: corpsName(corps.id) + '月报 · ' + policies[corps.policy] + ' · ' + details.length + '城', details });
  }
}
