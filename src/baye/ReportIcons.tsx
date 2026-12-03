import { GameIcon, cityStateIcons } from './GameIcon';

export const TaxIcon = () => <GameIcon name="money" size={24} className="baye-ric" />;
export const GrainIcon = () => <GameIcon name="farming" size={24} className="baye-ric" />;
export function DisasterIcon({ state }: { state: number }) {
  return <GameIcon name={cityStateIcons[state] ?? 'govern'} size={24} className="baye-ric baye-ric-disaster" />;
}
export const disasterNames = ['', '饥荒', '旱灾', '水灾', '暴动'];
