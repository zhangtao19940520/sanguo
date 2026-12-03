import type { Scenario } from '../engine/types';
import { forces194, cities194 } from './cities194';
import { activeOfficers194 } from './officersActive194';
import { freeOfficers194 } from './officersFree194';

export const scenario194: Scenario = {
  id: 'sg-194',
  name: '194年 群雄割据',
  startYear: 194,
  startMonth: 1,
  forces: forces194,
  cities: cities194,
  officers: [...activeOfficers194, ...freeOfficers194],
};
