import { useId } from 'react';
import { weatherNames } from './data';

/** Hand-drawn silhouettes and translucent washes match the campaign's ink palette. */
export function WeatherIcon({ weather, size = 36 }: { weather: number; size?: number }) {
  const id = useId();
  const cloud = 'M8 25C3 25 3 17 9 17C8 10 18 7 22 13C27 8 35 13 33 19C40 20 38 27 32 27L12 27';
  return (
    <svg className={`baye-weather-icon weather-${weather}`} width={size} height={size}
      viewBox="0 0 44 44" fill="none" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
      <defs>
        <radialGradient id={`${id}-wash`}>
          <stop stopColor="currentColor" stopOpacity=".24" />
          <stop offset="1" stopColor="currentColor" stopOpacity="0" />
        </radialGradient>
      </defs>
      <circle cx="22" cy="22" r="21" fill={`url(#${id}-wash)`} />
      {weather === 1 ? <>
        <path d="M14 13C19 8 28 10 31 16C35 23 30 31 23 32C16 33 10 27 11 20C11 17 12 15 14 13Z"
          fill="currentColor" fillOpacity=".18" stroke="currentColor" strokeWidth="1.7" />
        <path d="M16 15C20 12 27 14 28 20" stroke="currentColor" strokeOpacity=".5" strokeWidth=".8" />
        <path d="m22 4-.3 3M22 36l.4 3M4 22l3-.4M36 22l3 .3M9 9l2.3 2M33 33l2.2 2M9 35l2-2.3M33 11l2-2"
          stroke="currentColor" strokeWidth="1.6" />
      </> : weather === 3 ? <>
        <path d="M7 15C13 11 23 18 29 13C34 8 27 4 24 9M4 23C13 18 28 28 36 19C41 13 35 10 32 13M10 30C17 26 23 30 28 31C35 35 28 40 25 36"
          stroke="currentColor" strokeWidth="1.8" />
        <path d="M8 18C16 15 22 20 29 17M12 34l6-1" stroke="currentColor" strokeOpacity=".4" strokeWidth=".8" />
      </> : <>
        <path d="M12 16C11 8 22 5 27 12C32 9 37 13 36 18" stroke="currentColor" strokeOpacity=".5" strokeWidth="1.3" />
        <path d={cloud} fill="currentColor" fillOpacity=".16" stroke="currentColor" strokeWidth="1.7" />
        <path d="M10 21C9 17 15 15 18 18M24 23l9 .3" stroke="currentColor" strokeOpacity=".4" strokeWidth=".9" />
        {weather === 2 && <path d="M9 32c7-2 16 2 25-1M15 36l12 .4" stroke="currentColor" strokeOpacity=".6" strokeWidth="1.3" />}
        {weather === 4 && <path d="m13 31-3 6m12-6-3 7m12-7-3 6" stroke="currentColor" strokeWidth="1.8" />}
        {weather === 5 && <>
          <path d="m13 30-1 2m11-2-1 2m11-2-1 2" stroke="currentColor" strokeOpacity=".65" strokeWidth="1.2" />
          <path d="m11 34 2 2-2 3-2-3Zm10 1 2 2-2 3-2-3Zm11-1 2 2-2 3-2-3Z"
            fill="currentColor" fillOpacity=".45" stroke="currentColor" strokeWidth=".9" />
        </>}
      </>}
    </svg>
  );
}

const weatherHints = [
  '晴天利于火计、弓箭和骑兵，水计和潜踪受限。',
  '阴天利于突袭、陷阱和潜踪，火计威力降低。',
  '风助火势，海啸增强，飞矢、箭雨和天籁受限。',
  '雨天利于水计和潜踪，火计禁用，骑兵和弓箭受限。',
  '冰雹下多数攻击计谋禁用，奇门、遁甲和潜踪更易成功。',
];

export function BattleWeather({ weather }: { weather: number }) {
  return (
    <span title={weatherHints[weather - 1]} className={`baye-weather weather-${weather}`}>
      <WeatherIcon weather={weather} />
      <span className="baye-weather-copy"><small>天候</small><strong>{weatherNames[weather - 1] ?? '未知'}</strong></span>
    </span>
  );
}
