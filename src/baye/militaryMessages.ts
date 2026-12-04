import type { Game, Log } from './types';

// 月报产生于委任当月，换月后仍应保留入口，避免被逐城人口消息淹没。
export function recentMilitaryLogs(s: Pick<Game, 'logs' | 'year' | 'month'>): Log[] {
  const latest = [...s.logs].reverse();
  const now = s.year * 12 + s.month;
  const reports = latest.filter(log => log.details && /^第.+军团月报/.test(log.text) &&
    now - (log.year * 12 + log.month) >= 0 && now - (log.year * 12 + log.month) <= 1);
  const newest = reports[0];
  const pinned = reports.filter(log => log.year === newest?.year && log.month === newest?.month).slice(0, 3);
  return [...pinned, ...latest.filter(log => !pinned.includes(log)).slice(0, 6 - pinned.length)];
}
