import { cityTier, tierNames } from './art';
import type { City } from './types';

const citySizeLabels = ['小', '中', '大'] as const;
const populationRanges = ['少于 8 万', '8 万至 20 万', '超过 20 万'] as const;

/** City size appears only in the hover card and the right-hand city details. */
export function CityName({ city }: { city: Pick<City, 'name' | 'population'> }) {
  const tier = cityTier(city.population);
  const description = `城市规模：${tierNames[tier]}（人口${populationRanges[tier]}，当前 ${city.population.toLocaleString()} 人）`;
  return <span className="baye-city-name">{city.name}<sup className={`baye-city-size-tag is-tier-${tier}`} title={description} aria-label={description}>{citySizeLabels[tier]}</sup></span>;
}
