import React, { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { newGame, here } from '../src/baye/data';
import { startBattle, applyBattle } from '../src/baye/battle';
import { BattleScreen } from '../src/baye/BattleScreen';
import { WorldMap } from '../src/baye/WorldMap';
import { BattleWeather } from '../src/baye/BattleWeather';
import '../src/index.css';
import '../src/baye/baye.css';
function create(mapId: number) {
  const s = newGame('1', 1, 42),
    from = s.cities.find((c) => c.forceId === 1)!,
    target = s.cities[from.neighbors[0]];
  target.mapId = mapId;
  const ids = here(s, from)
    .slice(0, 6)
    .map((o) => {
      o.arms = 1200;
      return o.id;
    });
  return startBattle(s, {
    kind: 'battle',
    cityId: from.id,
    targetId: target.id,
    officerId: ids[0],
    officerIds: ids,
    food: 1000,
    forceId: 1,
    slot: 170,
  });
}
function Preview() {
  const [map, setMap] = useState(0),
    [battle, setBattle] = useState(() => create(0)),
    [world, setWorld] = useState(false),
    [selected, setSelected] = useState<number | null>(null);
  return (
    <>
      <nav
        style={{
          height: 40,
          display: 'flex',
          alignItems: 'center',
          gap: 16,
          padding: '0 16px',
          background: '#18251e',
          boxSizing: 'border-box',
        }}
      >
        <b>地图视觉预览</b>
        <button onClick={() => setWorld(!world)}>
          {world ? '查看战场' : '查看天下舆图'}
        </button>
        {[1, 2, 3, 4, 5].map(weather => (
          <button key={weather} aria-label={`预览天候${weather}`} aria-pressed={battle.weather === weather}
            style={{ padding: '2px 4px', background: battle.weather === weather ? '#405148' : 'transparent' }}
            onClick={() => setBattle(b => ({ ...b, weather }))}>
            <BattleWeather weather={weather} />
          </button>
        ))}
        <label>
          原版战场{' '}
          <select
            aria-label="战场地图"
            value={map}
            onChange={(e) => {
              setMap(+e.target.value);
              setBattle(create(+e.target.value));
            }}
          >
            {Array.from({ length: 7 }, (_, i) => (
              <option key={i} value={i}>
                第{i + 1}张
              </option>
            ))}
          </select>
        </label>
      </nav>
      <div style={{ height: 'calc(100% - 40px)' }}>
        {world ? (
          <WorldMap
            state={newGame('1', 1, 42)}
            selected={selected}
            onSelect={setSelected}
            onBlank={() => setSelected(null)}
          />
        ) : (
          <BattleScreen
            key={map}
            battle={battle}
            onCommand={(c) => setBattle((b) => applyBattle(b, c).battle)}
            onFinish={() => setBattle(create(map))}
          />
        )}
      </div>
    </>
  );
}
createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <Preview />
  </React.StrictMode>
);
