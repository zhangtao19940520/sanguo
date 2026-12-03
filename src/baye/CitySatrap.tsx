import { OfficerAvatar } from '../ui/OfficerAvatar';
import type { City, Officer } from './types';

/** Only presentation order changes; command execution keeps the selection order. */
export const satrapFirst = (city: City, officers: Officer[]) =>
  [...officers].sort((a, b) => Number(b.id === city.satrapId) - Number(a.id === city.satrapId));

export function SatrapBadge() {
  return <span className="baye-satrap-badge">太守</span>;
}

export function CitySatrap({ officer, compact = false }: { officer?: Officer; compact?: boolean }) {
  return (
    <div className={`baye-city-satrap${compact ? ' is-compact' : ''}`}>
      {officer && <OfficerAvatar name={officer.name} size={compact ? 40 : 56} />}
      <div><small>太守</small><b>{officer?.name ?? '暂无太守'}</b></div>
    </div>
  );
}
