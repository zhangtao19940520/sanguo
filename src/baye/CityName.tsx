import { cityTier, tierNames } from './art';
import type { City } from './types';

const citySizeLabels = ['小', '中', '大'] as const;

/** City size appears only in the hover card and the right-hand city details. */
export function CityName({ city }: { city: Pick<City, 'name' | 'population'> }) {
  const tier = cityTier(city.population);
  return <span className="baye-city-name">{city.name}<sup className={`baye-city-size-tag is-tier-${tier}`} title={tierNames[tier]} aria-label={tierNames[tier]}>{citySizeLabels[tier]}</sup></span>;
}
