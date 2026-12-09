import type { City, Game, Officer, OrderReport } from './types';

/** 已登场武将在每年正月长一岁后使用的寿终概率。 */
export function oldAgeDeathChance(age: number) {
  if (age <= 70) return 0;
  if (age <= 75) return 0.05;
  if (age <= 80) return 0.10;
  if (age <= 85) return 0.35;
  if (age <= 90) return 0.55;
  if (age <= 95) return 0.75;
  if (age < 99) return 0.90;
  return 1;
}

export function officerDeath(
  s: Game,
  officer: Officer,
  cause: 'oldAge' | 'battle' | 'execution',
  city: City | undefined,
  reports?: OrderReport[],
) {
  if (officer.status === 'dead') return;
  const text = cause === 'oldAge' ? `${officer.name}已去世，享年${officer.age}岁。`
    : cause === 'battle' ? `${officer.name}无城可归，战死。`
    : `${officer.name}已被处斩。`;
  const allied = officer.forceId === s.playerForceId || officer.oldForceId === s.playerForceId;
  for (const id of officer.equip) city?.goods.push({ id, found: true });
  officer.status = 'dead';
  officer.cityId = null;
  officer.arms = 0;
  officer.equip = [];
  s.logs.push({ year: s.year, month: s.month, text });
  reports?.push({
    event: 'officerDeath', kind: cause === 'execution' ? 'kill' : 'battle',
    officerId: officer.id, officerName: officer.name,
    cityId: city?.id ?? 0, cityName: city?.name ?? '',
    text, tone: allied ? 'bad' : 'info',
  });
}
