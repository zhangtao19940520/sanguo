import { useLayoutEffect, useRef } from 'react';
import atlasUrl from './assets/world-atlas-mist-v2.png';
import { here } from './data';
import { cityPoint, MAP_WIDTH, MAP_HEIGHT } from './mapCamera';
import { cityTravelMonths } from './travel';
import type { City, Game } from './types';

export function MoveCityMap({ state, origin, targets, selected, onSelect, mode = 'move' }: {
  mode?: 'move' | 'battle' | 'transport';
  state: Game;
  origin: City;
  targets: City[];
  selected: number | undefined;
  onSelect: (id: number) => void;
}) {
  const action = mode === 'battle' ? '出征' : mode === 'transport' ? '输送' : '移动';
  const allowed = new Set(targets.map(city => city.id));
  const viewport = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const area = viewport.current;
    const marker = area?.querySelector<HTMLElement>('.is-selected') ?? area?.querySelector<HTMLElement>('.is-origin');
    if (area && marker) {
      area.scrollLeft = marker.offsetLeft - area.clientWidth / 2;
      area.scrollTop = marker.offsetTop - area.clientHeight / 2;
    }
  }, [selected, origin.id]);
  return (
    <div ref={viewport} className="baye-move-map-scroll" role="region" aria-label={`${action}选城地图，点击亮色城池选择目标，可滑动地图`} tabIndex={0}>
      <div className="baye-move-map">
        <img src={atlasUrl} alt="" draggable={false} />
        <svg preserveAspectRatio="none" viewBox={`0 0 ${MAP_WIDTH} ${MAP_HEIGHT}`} aria-hidden="true">
          {state.cities.flatMap(city => city.neighbors.filter(id => id > city.id).map(id => {
            const neighbor = state.cities[id];
            if (!neighbor) return null;
            const start = cityPoint(city.x, city.y), end = cityPoint(neighbor.x, neighbor.y);
            return <line key={`${city.id}-${id}`} x1={start.x} y1={start.y} x2={end.x} y2={end.y} />;
          }))}
        </svg>
        {state.cities.map(city => {
          const point = cityPoint(city.x, city.y);
          const isOrigin = city.id === origin.id;
          const selectable = allowed.has(city.id);
          const ownership = city.forceId === null ? '空城' : city.forceId === state.playerForceId ? '我军城池' : '敌军城池';
          const cityOfficers = city.forceId === state.playerForceId ? here(state, city) : null;
          const cityTroops = cityOfficers?.reduce((sum, officer) => sum + officer.arms, 0);
          const strength = cityOfficers ? `武将 ${cityOfficers.length} 人，驻军 ${cityTroops!.toLocaleString()} 兵` : city.forceId === null ? '空城' : '武将及驻军未知';
          const months = selectable ? (mode === 'battle' ? 1 : cityTravelMonths(state, origin.id, city.id)) : null;
          const status = isOrigin ? '出发城' : selectable ? mode === 'transport' ? `${ownership}，可输送` : `${ownership}，${months}个月` : `${ownership}，不可${action}`;
          return (
            <button key={city.id} type="button"
              className={`baye-move-map-city${isOrigin ? ' is-origin' : ''}${city.id === selected ? ' is-selected' : ''}${city.forceId === null ? ' is-empty' : ''}`}
              style={{ left: `${point.x / MAP_WIDTH * 100}%`, top: `${point.y / MAP_HEIGHT * 100}%` }}
              disabled={!selectable} aria-pressed={city.id === selected}
              aria-label={`${city.name}，${status}，${strength}`} title={`${city.name} · ${status} · ${strength}`}
              onClick={() => { if (selectable) onSelect(city.id); }}>
              <span className="baye-move-map-dot" aria-hidden="true" />
              <b>{city.name}</b>
              {cityOfficers && <small>将 {cityOfficers.length} 兵 {cityTroops!.toLocaleString()}</small>}
            </button>
          );
        })}
      </div>
    </div>
  );
}
