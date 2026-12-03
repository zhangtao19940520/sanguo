import { useId } from 'react';
import { IconLabel } from './GameIcon';
import { naturalGrowth, disasterPopulationLoss } from './population';
import type { City } from './types';

type Resource = 'farming' | 'commerce' | 'population';
const resources = {
  farming: { label: '农业', limit: 'farmingLimit' },
  commerce: { label: '商业', limit: 'commerceLimit' },
  population: { label: '人口', limit: 'populationLimit' },
} as const;

export function CityProgress({ city, kind, compact = false, wide = false, showInfo = false }: {
  city: City; kind: Resource; compact?: boolean; wide?: boolean; showInfo?: boolean;
}) {
  const infoId = useId();
  const { label, limit: limitKey } = resources[kind];
  const value = city[kind], limit = city[limitKey];
  const ratio = limit > 0 ? Math.max(0, Math.min(1, value / limit)) : 0;
  const full = limit > 0 && value >= limit;
  // Never round an unfinished resource up to 100%.
  const percent = full ? 100 : Math.min(99, Math.round(ratio * 100));
  const change = kind === 'population' ? naturalGrowth(city) - disasterPopulationLoss(city) : null;
  return (
    <div className={`baye-resource-progress resource-${kind}${compact ? ' is-compact' : ''}${wide ? ' is-wide' : ''}${full ? ' is-full' : ''}`}>
      <div className="baye-resource-heading">
        <IconLabel label={label} />
        {kind === 'population' && showInfo && (
          <span className="baye-population-info">
            <button type="button" className="baye-info-icon" aria-label="人口计算说明" aria-describedby={infoId}>i</button>
            <span id={infoId} role="tooltip" className="baye-info-tooltip">
              人口预估按当前灾情计算；未来征兵、出巡、缺粮与新灾情会影响实际结果。人口收入系数作用于商业税收和农业收粮；居民不额外消耗仓粮。
            </span>
          </span>
        )}
        <small>{full ? '已满' : `${percent}%`}</small>
      </div>
      <div className="baye-resource-values">
        <strong>{value.toLocaleString()}</strong>
        <span>/ {limit.toLocaleString()}</span>
      </div>
      <div className="baye-resource-track" role="meter" aria-label={label}
        aria-valuemin={0} aria-valuemax={Math.max(1, limit)}
        aria-valuenow={Math.max(0, Math.min(value, Math.max(1, limit)))}
        aria-valuetext={`${value.toLocaleString()} / ${limit.toLocaleString()}，${percent}%${full ? '，已达上限' : ''}`}>
        <i style={{ width: `${ratio * 100}%` }} />
      </div>
      {change !== null && (
        <div className="baye-population-forecast" title="按当前灾情估算；未来征兵、出巡、缺粮与新灾情会影响实际结果。">
          <span>预计月变化</span>
          <strong className={change > 0 ? 'is-positive' : change < 0 ? 'is-negative' : ''}>
            {change > 0 ? '+' : change < 0 ? '−' : ''}{Math.abs(change).toLocaleString()}
          </strong>
        </div>
      )}
    </div>
  );
}
