import { ruler } from './data';
import type { Game, OrderReport } from './types';

export const isCriticalReport = (report: OrderReport) => report.event === 'cityLost' ||
  report.event === 'cityTransferred' || report.event === 'officerDeath';

export function settledOwnershipReports(reports: OrderReport[], state: Game) {
  return reports.map(report => {
    if (!isCriticalReport(report) || !report.ownership) return report;
    const city = state.cities[report.cityId];
    const to = ruler(state, city.forceId)?.name ?? '空城';
    if (to === report.ownership.to) return report;
    return { ...report, ownership: { ...report.ownership, to },
      text: `${report.text}本轮结算后，${city.name}最终归属${to}。` };
  });
}

/** 重要消息先于普通月报；同类事件保持原有顺序。 */
export function queueOrderReports(current: OrderReport[], incoming: OrderReport[]) {
  const all = [...current, ...incoming];
  return [...all.filter(isCriticalReport), ...all.filter(r => !isCriticalReport(r))];
}

/** 跳过普通回报时，仍须逐条确认重要消息。 */
export const skipOrdinaryReports = (reports: OrderReport[]) => reports.filter(isCriticalReport);
