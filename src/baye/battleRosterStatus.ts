import type { Unit } from './types';

export const rosterStatuses = {
  ready: { label: '待行动', symbol: '◆' },
  acted: { label: '已行动', symbol: '✓' },
  defeated: { label: '已战败', symbol: '×' },
  blocked: { label: '无法行动', symbol: '!' },
} as const;

export function battleRosterStatus(unit: Unit): keyof typeof rosterStatuses {
  if (unit.state === 8) return 'defeated';
  if (unit.acted) return 'acted';
  if (unit.state === 1 || unit.state === 6) return 'blocked';
  return 'ready';
}
