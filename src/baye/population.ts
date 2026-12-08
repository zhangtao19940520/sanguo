import type { City, PopulationMonth } from './types';

export const INSPECT_MONTHLY_LIMIT = 10;
export const INSPECT_DEVOTION_LIMIT = 10;
export const RECRUIT_LIMIT = 2500;

export const newPopulationMonth = (population: number): PopulationMonth => ({
  start: population, recruited: 0, inspectGains: 0, arrivals: 0,
});
export const populationMonth = (city: City): PopulationMonth =>
  city.populationMonth ?? newPopulationMonth(city.population);
export function ensurePopulationMonth(city: City): PopulationMonth {
  return (city.populationMonth ??= newPopulationMonth(city.population));
}
export function populationIncomeFactor(city: City): number {
  return 0.7 + 0.3 * Math.max(0, Math.min(1, city.population / Math.max(1, city.populationLimit)));
}
export function naturalGrowth(city: City): number {
  if (city.forceId === null || city.state !== 0 || city.population <= 0) return 0;
  const room = Math.max(0, city.populationLimit - city.population);
  const capacityFactor = Math.min(1, room / Math.max(1, city.populationLimit * 0.2));
  return Math.min(room, Math.max(1, Math.floor(city.population * (50 + city.devotion) * 3 / 50000 * capacityFactor)));
}
export const populationLossRate = (state: number): number =>
  [0, 0.02, 0.005, 0.01, 0.005][state] ?? 0;
export const disasterPopulationLoss = (city: City): number =>
  Math.floor(city.population * populationLossRate(city.state));
export function inspectPopulationGain(city: City): number {
  if (city.state !== 0 || populationMonth(city).inspectGains >= INSPECT_MONTHLY_LIMIT) return 0;
  return Math.max(0, Math.min(
    city.populationLimit - city.population,
    Math.max(100, Math.min(500, Math.floor(city.population / 500))),
  ));
}
export const recruitQuota = (city: City): number =>
  Math.floor(populationMonth(city).start / 100);
export const recruitRemaining = (city: City): number =>
  // 成功征兵即用掉全城当月机会；少征也不能换将补征。沿用已征人数兼容旧档。
  populationMonth(city).recruited > 0 ? 0 : recruitQuota(city);
export function recruitMax(city: City): number {
  return Math.max(0, Math.min(
    recruitRemaining(city),
    city.population - Math.ceil(city.populationLimit / 10),
    city.devotion * 25, city.money * 5, 65535 - city.reserve, RECRUIT_LIMIT,
  ));
}
export function recruitUnavailableReason(city: City): string | null {
  if (populationMonth(city).recruited > 0) return '本城本月已征兵，每月只能由一名武将征兵一次';
  if (recruitRemaining(city) < 1) return '本月征兵额度已用完';
  if (city.population <= Math.ceil(city.populationLimit / 10)) return '人口已达容量10%的保留底线';
  if (city.devotion < 1) return '民忠不足，请先出巡安民';
  if (city.money < 1) return '金钱不足';
  if (city.reserve >= 65535) return '预备役已达上限';
  return null;
}
function recruitmentPenalty(start: number, recruited: number): number {
  const quota = Math.floor(start / 100);
  if (quota <= 0) return 0;
  // Half-percent rounds up; the full penalty triggers at the integer monthly
  // quota, so populations not divisible by 100 still incur both penalties.
  return Number(recruited >= Math.ceil(start / 200)) + Number(recruited >= quota);
}
/** Shared by player and AI. Returns false without mutation for invalid amounts. */
export function recruitPopulation(city: City, amount: number): boolean {
  if (!Number.isSafeInteger(amount) || amount < 1 || amount > recruitMax(city)) return false;
  const month = ensurePopulationMonth(city);
  const before = recruitmentPenalty(month.start, month.recruited);
  month.recruited += amount;
  city.devotion = Math.max(0, city.devotion - (recruitmentPenalty(month.start, month.recruited) - before));
  city.population -= amount;
  city.reserve += amount;
  city.money -= Math.ceil(amount / 5);
  return true;
}
