import { useState, type CSSProperties } from 'react';
import { OfficerAvatar } from '../ui/OfficerAvatar';
import { data, selectable } from './data';
import { assignForceColors } from './forceColors';
import { cityPoint, MAP_WIDTH, MAP_HEIGHT } from './mapCamera';
import atlasUrl from './assets/world-atlas-mist-v2.png';
import type { Difficulty } from './types';

export function RulerSelection({ period, onStart }: { period: string; onStart: (id: number, difficulty: Difficulty) => void }) {
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [difficulty, setDifficulty] = useState<Difficulty>('normal');
  const scenario = data.periods[period as keyof typeof data.periods];
  const rulers = selectable(period);
  // 与 newGame 使用相同的君主顺序和颜色分配，预览和开局后的旗色一致。
  const leaders = scenario.persons.filter(o => !o.empty_slot && o.belong === o.id + 1);
  const palette = assignForceColors(leaders.map(o => o.name));
  const colorById = new Map(leaders.map((o, i) => [o.id, palette[i]]));
  const entries = rulers.map(officer => ({
    officer,
    color: colorById.get(officer.id)!,
    cities: data.cities.filter(c => c.periods[period as keyof typeof c.periods].belong_king_id1 === officer.id + 1),
    officers: scenario.persons.filter(p => p.belong === officer.id + 1 && !p.empty_slot),
  }));
  const active = entries.find(entry => entry.officer.id === selectedId) ?? entries[0];
  const ownedIds = new Set(active.cities.map(c => c.id));
  const [hoverCity, setHoverCity] = useState<number | null>(null);
  const home = active.cities.find(c => c.id === active.officer.in_city_id1);
  return (
    <div className="baye-ruler-selection">
      <div className="baye-ruler-roster">
        <div className="baye-reign-roster-head"><h2>群雄名录</h2><span>选择君主，查看领地</span></div>
        <div className="cards baye-force-cards">
          {entries.map(({ officer: o, cities, officers, color }, i) => (
            <button className={`card force-card baye-ruler-card${active.officer.id === o.id ? ' is-selected' : ''}`}
              key={o.id} aria-pressed={active.officer.id === o.id}
              style={{ '--force-color': color } as CSSProperties}
              onClick={() => { setSelectedId(o.id); setHoverCity(null); }}>
              <span className="baye-ruler-index" aria-hidden="true">{String(i + 1).padStart(2, '0')}</span>
              <span className="baye-ruler-identity"><OfficerAvatar name={o.name} size={72} /><span><b>{o.name}</b><small><i className="baye-force-swatch" />{cities.length} 城势力</small></span></span>
              <span className="baye-ruler-stats"><span><small>治下城池</small><strong>{cities.length}<em>城</em></strong></span><span><small>麾下武将</small><strong>{officers.length}<em>将</em></strong></span></span>
              <span className="baye-difficulty">{cities.length >= 3 ? '根基雄厚' : officers.length >= 6 ? '进退有据' : '步步为营'}<span className="baye-ruler-enter">{active.officer.id === o.id ? '正在预览' : '查看领地'} <span aria-hidden="true">→</span></span></span>
            </button>
          ))}
        </div>
      </div>
      <aside className="baye-ruler-preview" aria-label="君主领地预览" style={{ '--force-color': active.color } as CSSProperties}>
        <div className="baye-preview-content">
        <div className="baye-preview-title"><span><i className="baye-force-swatch" />领地预览</span><span>公元 {scenario.start_year} 年</span></div>
        <div className="baye-preview-ruler" aria-live="polite"><OfficerAvatar name={active.officer.name} size={52} /><div><h2>{active.officer.name}</h2><p>{active.cities.length} 座城池 · {active.officers.length} 位武将</p></div><span className="baye-preview-seal" aria-hidden="true">{active.officer.name[0]}</span></div>
        <svg className="baye-reign-map" viewBox={`0 0 ${MAP_WIDTH} ${MAP_HEIGHT}`} role="img" aria-label={`${active.officer.name}领地位置：${active.cities.map(c => c.name).join('、')}`}>
          <title>{active.officer.name} · 初始领地图</title>
          <image href={atlasUrl} width={MAP_WIDTH} height={MAP_HEIGHT} opacity=".55" />
          {data.cities.flatMap(c => c.links_right.neighbors_id1.filter(id => id > c.id).map(id => {
            const neighbor = data.cities.find(c => c.id === id)!;
            const a = cityPoint(c.map_x, c.map_y), b = cityPoint(neighbor.map_x, neighbor.map_y);
            return <line key={`${c.id}-${id}`} x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="#ccd8c1" strokeOpacity=".2" strokeWidth="2" />;
          }))}
          {data.cities.map(c => {
            const point = cityPoint(c.map_x, c.map_y);
            const ownerId = c.periods[period as keyof typeof c.periods].belong_king_id1 - 1;
            const own = ownedIds.has(c.id), hovered = hoverCity === c.id;
            return <g key={c.id} opacity={own ? 1 : .5}>
              <title>{c.name} · {leaders.find(o => o.id === ownerId)?.name ?? '空城'}</title>
              {own && <circle cx={point.x} cy={point.y} r={hovered ? 26 : 21} fill={active.color} fillOpacity=".14" stroke={active.color} strokeWidth={hovered ? 4 : 2} />}
              <circle cx={point.x} cy={point.y} r={own ? 11 : 8} fill={colorById.get(ownerId) ?? '#b8bcb3'} stroke={own ? '#fff3d7' : '#17251f'} strokeWidth="3" />
              {own && <text x={point.x} y={point.y + 42} textAnchor="middle" fill="#fff2d7" stroke="#14231c" strokeWidth="6" paintOrder="stroke" fontSize="25" fontWeight="600">{c.name}</text>}

            </g>;
          })}
          <text x="960" y="48" textAnchor="end" fill="#c9d1bf" fontSize="24">北 ↑</text>
        </svg>
        <div className="baye-preview-legend"><span><i className="baye-force-swatch" />所选势力 · 带圈标记</span><span><i />其他势力 / 空城</span></div>
        <div className="baye-difficulty-choice" role="group" aria-label="游戏难度">
          <h3>游戏难度</h3>
          <div>{([{ id: 'easy', label: '简单', rank: 1 }, { id: 'normal', label: '适中', rank: 2 }, { id: 'hard', label: '困难', rank: 3 }] as const).map(option =>
            <button key={option.id} type="button" aria-pressed={difficulty === option.id} className={difficulty === option.id ? 'is-selected' : ''} onClick={() => setDifficulty(option.id)}>
              <span className="baye-difficulty-marks" aria-hidden="true">{[1, 2, 3].map(n => <i key={n} className={n <= option.rank ? 'is-filled' : ''} />)}</span>
              <span>{option.label}</span>
            </button>)}</div>
        </div>
        <div className="baye-preview-cities"><h3>初始城池 <span>{active.cities.length}</span></h3><div>{active.cities.map(c => <button key={c.id} type="button" className={hoverCity === c.id ? 'is-highlighted' : ''} onMouseEnter={() => setHoverCity(c.id)} onMouseLeave={() => setHoverCity(null)} onFocus={() => setHoverCity(c.id)} onBlur={() => setHoverCity(null)} onClick={() => setHoverCity(c.id)}>{c.name}{c.id === home?.id && <small>君主所在</small>}</button>)}</div></div>
        <p className="baye-preview-hint">先看山河，再定霸业。选好君主后即可开始。</p>
        </div>
        <button className="primary baye-preview-start" onClick={() => onStart(active.officer.id, difficulty)}>以{active.officer.name}开局 <span aria-hidden="true">→</span></button>
      </aside>
    </div>
  );
}
