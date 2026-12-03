import { useLayoutEffect, useRef } from 'react';
import { WeatherIcon } from './BattleWeather';
import { weatherNames } from './data';
import './SeasonTransition.css';
import './BattleDayTransition.css';

const TRANSITION_MS = 2000;

export function BattleDayTransition({ day, weather, city, onComplete }: {
  day: number; weather: number; city: string; onComplete: () => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    ref.current?.focus({ preventScroll: true });
    const blockKeys = (event: KeyboardEvent) => {
      event.preventDefault();
      event.stopImmediatePropagation();
    };
    window.addEventListener('keydown', blockKeys, true);
    window.addEventListener('keyup', blockKeys, true);
    const timer = window.setTimeout(onComplete, TRANSITION_MS);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('keydown', blockKeys, true);
      window.removeEventListener('keyup', blockKeys, true);
      if (previous?.isConnected) previous.focus({ preventScroll: true });
    };
  }, [onComplete]);
  return <div ref={ref} tabIndex={-1}
    className="baye-season-transition baye-battle-day-transition"
    role="dialog" aria-modal="true" aria-label={`${city}之战，第${day}天`}
    onContextMenu={event => { event.preventDefault(); event.stopPropagation(); }}>
    <div className="baye-season-landscape" aria-hidden="true"><i /><i /><i /></div>
    <div className="baye-season-orbit" aria-hidden="true" />
    <div className="baye-season-copy">
      <p className="baye-season-date">{city}之战 · 军令重整</p>
      <div className="baye-battle-day-number"><span>第</span><strong>{day}</strong><span>天</span></div>
      <h2>战鼓再鸣</h2>
      <div className="baye-battle-day-weather">
        <span className="baye-battle-day-weather-icon"><WeatherIcon weather={weather} size={64} /></span>
        <span className="baye-battle-day-weather-copy"><small>今日天候</small><strong>{weatherNames[weather - 1] ?? '未知'}</strong></span>
      </div>
      <p className="baye-season-months" role="status">正在进入新一天的战场……</p>
    </div>
    <div className="baye-season-progress" aria-hidden="true"><span /></div>
  </div>;
}
