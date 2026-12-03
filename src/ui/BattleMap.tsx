import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { HEIGHT, WIDTH, isWall, key, terrainAt, TERRAIN_INFO, movementCost, movementBudget, unitAt, type BattleState, type BattleUnit, type Point, type UnitType } from '../engine';

const classes: Record<UnitType, { column: number; label: string; note: string }> = {
  infantry: { column: 0, label: '步兵', note: '持盾近战' },
  archer: { column: 1, label: '弓兵', note: '两格射程' },
  cavalry: { column: 2, label: '骑兵', note: '四点移动' },
  navy: { column: 3, label: '水兵', note: '水上机动' },
};

export function UnitSprite({ type, side = 'attacker', onWater = false, className = '' }: {
  type: UnitType; side?: 'attacker' | 'defender'; onWater?: boolean; className?: string;
}) {
  const column = type === 'navy' && !onWater ? 4 : classes[type].column;
  return <span aria-hidden="true" className={`unit-sprite ${className}`} style={{ backgroundPosition: `${column * 25}% ${side === 'attacker' ? 0 : 100}%` }} />;
}

export function BattleMap({ battle: b, selected, moves, targets, onCell, orderMenu, onDismissOrders }: {
  battle: BattleState; selected?: BattleUnit; moves: Set<string>; targets: BattleUnit[]; onCell: (x: number, y: number) => void; orderMenu: ReactNode; onDismissOrders: () => void;
}) {
  const [showGrid, setShowGrid] = useState(false);
  const [zoom, setZoom] = useState(1);
  const [hovered, setHovered] = useState<Point | null>(null);
  const [losses, setLosses] = useState<Record<string, number>>({});
  const previous = useRef(new Map(b.units.map((u) => [u.id, u.troops])));
  const board = useRef<HTMLDivElement>(null);
  const popover = useRef<HTMLDivElement>(null);
  const ordersVisible = !!orderMenu;
  const wasOrdersOpen = useRef(false);
  useEffect(() => {
    if (ordersVisible) {
      const first = popover.current?.querySelector<HTMLButtonElement>('.unit-order-options button:not(:disabled), .deploy-order') ?? popover.current?.querySelector<HTMLButtonElement>('button');
      first?.focus({ preventScroll: true });
    } else if (wasOrdersOpen.current && selected) {
      board.current?.querySelector<HTMLButtonElement>(`[data-cell="${key(selected)}"]`)?.focus({ preventScroll: true });
    }
    wasOrdersOpen.current = ordersVisible;
  }, [ordersVisible, selected?.id]);
  useEffect(() => {
    const damage: Record<string, number> = {};
    for (const u of b.units) {
      const lost = (previous.current.get(u.id) ?? u.troops) - u.troops;
      if (lost > 0) damage[u.id] = lost;
    }
    previous.current = new Map(b.units.map((u) => [u.id, u.troops]));
    setLosses(damage);
    const timer = setTimeout(() => setLosses({}), 1600);
    return () => clearTimeout(timer);
  }, [b.units]);
  const point = hovered ?? selected ?? { x: 6, y: 2 };
  const terrain = terrainAt(b, point);
  const info = TERRAIN_INFO[terrain];
  const cost = selected ? movementCost(selected, terrain) : null;
  const deploy = b.phase === 'deployment';
  const focusCell = (event: React.KeyboardEvent<HTMLButtonElement>, x: number, y: number) => {
    const deltas: Record<string, Point> = { ArrowUp: { x: 0, y: -1 }, ArrowDown: { x: 0, y: 1 }, ArrowLeft: { x: -1, y: 0 }, ArrowRight: { x: 1, y: 0 } };
    const delta = deltas[event.key];
    if (!delta) return;
    event.preventDefault();
    let next = { x: x + delta.x, y: y + delta.y };
    while (next.x >= 0 && next.x < WIDTH && next.y >= 0 && next.y < HEIGHT) {
      const button = board.current?.querySelector<HTMLButtonElement>(`[data-cell="${key(next)}"]`);
      if (button && !button.disabled) { button.focus(); return; }
      next = { x: next.x + delta.x, y: next.y + delta.y };
    }
  };
  return <>
    <div className="battle-map-toolbar">
      <div><span className="battle-map-caption">城郊战场</span><span className="battle-map-north">北侧 · 城池</span></div>
      <div className="battle-map-controls">
        <button onClick={() => setShowGrid(!showGrid)} aria-pressed={showGrid}>{showGrid ? '隐藏网格' : '显示网格'}</button>
        <button aria-label="缩小战场" disabled={zoom === 1} onClick={() => setZoom(Math.max(1, zoom - .25))}>缩小</button>
        <button aria-label="放大战场" disabled={zoom === 1.5} onClick={() => setZoom(Math.min(1.5, zoom + .25))}>放大</button>
      </div>
    </div>
    <div className="painted-map-scroll">
      <div ref={board} className={`painted-battle-map ${showGrid ? 'show-grid' : ''}`} style={{ width: `${zoom * 100}%` }} onKeyDown={(event) => { if (event.key === 'Escape') onDismissOrders(); }}>
        <img className="battle-map-paint" src="/battle/terrain-map.png" alt="北侧古城、城墙与护城河，中央木桥通向官道，两侧为树林、丘陵与河流" draggable={false} />
        <div className="battle-hit-grid" role="group" aria-label="十四列十行战场，顶部为守城方">
          {Array.from({ length: WIDTH * HEIGHT }, (_, index) => {
            const x = index % WIDTH, y = Math.floor(index / WIDTH), p = { x, y };
            const unit = unitAt(b, p), wall = isWall(p), tile = terrainAt(b, p);
            const deployment = deploy && (b.playerSide === 'attacker' ? y >= 8 : y <= 1);
            const target = unit && targets.some((u) => u.id === unit.id);
            return <button key={index} data-cell={key(p)} disabled={wall || !!b.result}
              title={`${TERRAIN_INFO[tile].name} · ${TERRAIN_INFO[tile].description}`}
              aria-label={`${x + 1}列${y + 1}行 ${TERRAIN_INFO[tile].name}${unit ? ` ${unit.side === b.playerSide ? '我军' : '敌军'} ${unit.name} ${unit.troops}兵` : moves.has(key(p)) ? ' 可移动' : ''}`}
              aria-pressed={!!unit && selected?.id === unit.id}
              tabIndex={unit?.id === selected?.id || (!selected && index === 0) ? 0 : -1}
              className={`battle-map-tile ${deployment ? 'deployment-tile' : ''} ${moves.has(key(p)) ? 'move-tile' : ''} ${target ? 'target-tile' : ''} ${unit?.id === selected?.id ? 'selected-tile' : ''}`}
              onClick={() => onCell(x, y)} onMouseEnter={() => setHovered(p)} onMouseLeave={() => setHovered(null)} onFocus={() => setHovered(p)} onKeyDown={(event) => focusCell(event, x, y)} />;
          })}
        </div>
        <div className="battle-units-layer" aria-hidden="true">
          {b.units.filter((u) => u.troops > 0 || losses[u.id]).map((u) => {
            const onWater = terrainAt(b, u) === 'water';
            const style: CSSProperties = { left: `${u.x / WIDTH * 100}%`, top: `${u.y / HEIGHT * 100}%`, zIndex: u.y + 2 };
            return <div key={u.id} style={style} className={`painted-unit ${u.side} ${selected?.id === u.id ? 'chosen' : ''} ${u.acted && !deploy ? 'unit-spent' : ''} ${losses[u.id] ? 'unit-hit' : ''} ${u.troops === 0 ? 'unit-fallen' : ''}`}>
              <UnitSprite type={u.unitType} side={u.side} onWater={onWater} />
              <div className="unit-nameplate"><b>{u.name}</b><span>{u.troops.toLocaleString()}</span><i style={{ width: `${u.troops / u.initialTroops * 100}%` }} /></div>
              {(u.confused > 0 || u.guarding || (u.acted && !deploy)) && <span className="unit-state-badge">{u.confused > 0 ? '乱' : u.guarding ? '守' : '已动'}</span>}
              {losses[u.id] && <span className="unit-damage" key={`${u.id}-${b.logs.length}`}>−{losses[u.id].toLocaleString()}</span>}
            </div>;
          })}
        </div>
        {orderMenu && selected && <div ref={popover} className="unit-orders-anchor" style={{
          left: selected.x >= 9 ? `calc(${selected.x / WIDTH * 100}% - 230px)` : `calc(${(selected.x + 1) / WIDTH * 100}% + 8px)`,
          top: `clamp(8px, ${selected.y / HEIGHT * 100}%, calc(100% - 250px))`,
        }}>{orderMenu}</div>}
        <div className="map-location-label city-label">{b.cityName}</div>
        <div className={`map-location-label gate-label ${b.gateHold > 0 ? 'gate-contested' : ''}`}>{b.gateHold > 0 ? `城门争夺 ${b.gateHold}/2` : '城门'}</div>
        {deploy && <div className={`deployment-banner ${b.playerSide}`}>{b.playerSide === 'attacker' ? '攻方部署区' : '守方部署区'} · 点击空地布阵</div>}
      </div>
    </div>
    <div className="battle-terrain-strip" aria-live="polite"><strong>{info.name}</strong><span>{info.description}</span>{selected && cost !== null && <small>{Number.isFinite(cost) ? `${selected.name} · 消耗 ${cost} / ${movementBudget(selected)} 点移动` : '不可通行'}</small>}</div>
    <div className="battle-unit-legend">
      {(Object.entries(classes) as Array<[UnitType, typeof classes[UnitType]]>).map(([type, meta]) => <div key={type}><UnitSprite type={type} onWater={type === 'navy'} /><span><b>{meta.label}</b><small>{meta.note}</small></span></div>)}
      <p><span className="army-red">红 · 攻军</span><span className="army-blue">蓝 · 守军</span></p>
    </div>
  </>;
}
