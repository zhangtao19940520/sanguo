import atlasUrl from './assets/world-atlas-mist-v2.png';
import { here } from './data';
import { cityPoint, MAP_WIDTH, MAP_HEIGHT } from './mapCamera';
import { cityTravelMonths } from './travel';
import type { City, Game } from './types';

export function MoveCityMap({ state, origin, targets, selected, onSelect }: {
  state: Game;
  origin: City;
  targets: City[];
  selected: number | undefined;
  onSelect: (id: number) => void;
}) {
  const allowed = new Set(targets.map(city => city.id));
  const destination = targets.find(city => city.id === selected);
  const stationed = destination ? here(state, destination) : [];
  return (
    <div className="baye-move-map-view">
      <p className="baye-move-map-help">点击城池选择目的地；亮色城池可选，灰色城池不可选。窄屏可左右滑动地图。</p>
      <div className="baye-move-map-scroll" role="region" aria-label="移动选城地图，可横向滚动" tabIndex={0}>
        <div className="baye-move-map">
          <img src={atlasUrl} alt="" draggable={false} />
          <svg viewBox={`0 0 ${MAP_WIDTH} ${MAP_HEIGHT}`} aria-hidden="true">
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
            const months = selectable ? cityTravelMonths(state, origin.id, city.id) : null;
            const status = isOrigin ? '出发城' : selectable ? `${ownership}，${months}个月` : `${ownership}，不可移动`;
            return (
              <button key={city.id} type="button"
                className={`baye-move-map-city${isOrigin ? ' is-origin' : ''}${city.id === selected ? ' is-selected' : ''}${city.forceId === null ? ' is-empty' : ''}`}
                style={{ left: `${point.x / MAP_WIDTH * 100}%`, top: `${point.y / MAP_HEIGHT * 100}%` }}
                disabled={!selectable} aria-pressed={city.id === selected}
                aria-label={`${city.name}，${status}`} title={`${city.name} · ${status}`}
                onClick={() => { if (selectable) onSelect(city.id); }}>
                <span className="baye-move-map-dot" aria-hidden="true" />
                <b>{city.name}</b>
                <small>{isOrigin ? '出发城' : selectable ? `${months}个月` : '不可选'}</small>
              </button>
            );
          })}
        </div>
      </div>
      <div className="baye-move-map-selection" aria-live="polite">
        {destination ? <>
          <b>{origin.name} → {destination.name}</b>
          <span>{cityTravelMonths(state, origin.id, destination.id)}个月 · {destination.forceId === null ? '空城' : '我军城池'}</span>
          <span>武将 {stationed.length} 人 · 驻军 {stationed.reduce((sum, officer) => sum + officer.arms, 0).toLocaleString()} 兵</span>
        </> : <span>暂无可移动的目标城池</span>}
      </div>
    </div>
  );
}
