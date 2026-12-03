import { officerCorrections } from '../data/officerCorrections';
import type { Game } from './types';

/** 只救回这批从未入城的旧配置；已招揽、移动、被俘或死亡者保持现状。 */
export function migrateUnavailableOfficers(s: Game): void {
  for (const fix of officerCorrections) {
    if (fix.period !== s.period) continue;
    const officer = s.officers.find(o => o.id === fix.id && o.name === fix.name);
    if (!officer || officer.status !== 'hidden' || officer.cityId !== null) continue;
    if ('duplicateOf' in fix) {
      if (!s.officers.some(o => o.id === fix.duplicateOf && o.name === fix.name)) continue;
      // 保留旧ID供伯乐/指令等引用，停用重复槽位而不影响正常于禁的进度。
      officer.status = 'dead';
      officer.forceId = null;
      officer.arms = 0;
      continue;
    }
    officer.birthYear = fix.birthYear;
    officer.age = s.year - fix.birthYear;
    officer.appearCity = fix.cityId1 - 1;
    officer.cityId = fix.cityId1 - 1;
    officer.status = officer.forceId === null ? 'free' : 'active';
    s.logs.push({ year: s.year, month: s.month,
      text: `${officer.name}登场配置已补全，现于${s.cities[officer.cityId].name}${officer.status === 'free' ? '在野，可搜索寻访' : '任职'}。` });
  }
}
