import atlasUrl from './assets/world-atlas-mist-v2.png';
import { here, ruler } from './data';
import { cityPoint, MAP_WIDTH, MAP_HEIGHT } from './mapCamera';
import { cityTravelMonths } from './travel';
import type { City, Game } from './types';

export function MoveCityMap({ state, origin, targets, selected, onSelect, mode = 'move' }: {
  mode?: 'move' | 'battle';
  state: Game;
  origin: City;
  targets: City[];
  selected: number | undefined;
  onSelect: (id: number) => void;
}) {
  const action = mode === 'battle' ? '出征' : '移动';
  const allowed = new Set(targets.map(city => city.id));
  const destination = targets.find(city => city.id === selected);
  const stationed = destination ? here(state, destination) : [];
  return (
    <div className="baye-move-map-view">
      <p className="baye-move-map-help">点击亮色城池选择目的地；灰色城池不可选。悬浮可查看耗时，窄屏可左右滑动地图。</p>
      <div className="baye-move-map-scroll" role="region" aria-label={`${action}选城地图，可横向滚动`} tabIndex={0}>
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
            const months = selectable ? (mode === 'battle' ? 1 : cityTravelMonths(state, origin.id, city.id)) : null;
            const status = isOrigin ? '出发城' : selectable ? `${ownership}，${months}个月` : `${ownership}，不可${action}`;
            return (
              <button key={city.id} type="button"
                className={`baye-move-map-city${isOrigin ? ' is-origin' : ''}${city.id === selected ? ' is-selected' : ''}${city.forceId === null ? ' is-empty' : ''}`}
                style={{ left: `${point.x / MAP_WIDTH * 100}%`, top: `${point.y / MAP_HEIGHT * 100}%` }}
                disabled={!selectable} aria-pressed={city.id === selected}
                aria-label={`${city.name}，${status}`} title={`${city.name} · ${status}`}
                onClick={() => { if (selectable) onSelect(city.id); }}>
                <span className="baye-move-map-dot" aria-hidden="true" />
                <b>{city.name}</b>
              </button>
            );
          })}
        </div>
      </div>
      <div className="baye-move-map-selection" aria-live="polite">
        {destination ? <>
          <b>{origin.name} → {destination.name}</b>
          <span>{mode === 'battle' ? 1 : cityTravelMonths(state, origin.id, destination.id)}个月 · {destination.forceId === null ? '空城' : ruler(state, destination.forceId)?.name ?? '未知势力'}</span>
          {mode === 'move' && <span>武将 {stationed.length} 人 · 驻军 {stationed.reduce((sum, officer) => sum + officer.arms, 0).toLocaleString()} 兵</span>}
        </> : <span>暂无可{action}的目标城池</span>}
      </div>
    </div>
  );
}
