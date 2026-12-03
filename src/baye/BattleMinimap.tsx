import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { terrain } from './battle';
import { drawBattlefield } from './art';
import type { BattleArtwork } from './battleArtwork';
import type { Battle } from './types';

const colors = ['#617456', '#81896b', '#56684e', '#3c5841', '#8c8263', '#a39b76', '#79765b', '#365b68'];
export function BattleMinimap({ battle, map, artwork, viewport, selected, onFocus }: {
  battle: Battle; map: number[][]; artwork?: BattleArtwork | null; viewport: { x: number; y: number; width: number; height: number };
  selected: number | null; onFocus: (x: number, y: number) => void;
}) {
  const [open, setOpen] = useState(true);
  const canvas = useRef<HTMLCanvasElement>(null);
  useLayoutEffect(() => {
    const context = canvas.current?.getContext('2d');
    if (context && artwork) drawBattlefield(context, map, 6, artwork);
  }, [artwork, map, open]);
  const tiles = useMemo(() => map.flatMap((row, y) => row.map((tile, x) =>
    <rect key={`${x}-${y}`} x={x} y={y} width={1.02} height={1.02} fill={colors[terrain(tile)] ?? '#23382f'} />
  )), [map]);
  const units = battle.units.filter((unit) => unit.state !== 8 && unit.arms > 0);
  return <aside className="baye-battle-minimap" aria-label="战场小地图">
    <button type="button" className="baye-battle-minimap-heading" aria-expanded={open} onClick={() => setOpen((value) => !value)}>
      战场小地图<span aria-hidden="true">{open ? '−' : '＋'}</span>
    </button>
    {open && <>
      <div className="baye-battle-minimap-map">
      <canvas ref={canvas} width={192} height={192} aria-hidden="true"/>
      <svg viewBox="0 0 32 32" tabIndex={0} role="group" aria-label="武将位置，点击或拖动定位，方向键移动视角"
        onPointerDown={(event) => {
          if (event.button !== 0) return;
          event.currentTarget.setPointerCapture(event.pointerId);
          event.currentTarget.focus();
          const rect = event.currentTarget.getBoundingClientRect();
          onFocus((event.clientX - rect.left) / rect.width, (event.clientY - rect.top) / rect.height);
        }}
        onPointerMove={(event) => {
          if (!event.currentTarget.hasPointerCapture(event.pointerId)) return;
          const rect = event.currentTarget.getBoundingClientRect();
          onFocus((event.clientX - rect.left) / rect.width, (event.clientY - rect.top) / rect.height);
        }}
        onPointerUp={(event) => { if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId); }}
        onKeyDown={(event) => {
          const delta = { ArrowLeft: [-0.06, 0], ArrowRight: [0.06, 0], ArrowUp: [0, -0.06], ArrowDown: [0, 0.06] }[event.key];
          if (!delta) return;
          event.preventDefault(); event.stopPropagation();
          onFocus(viewport.x + viewport.width / 2 + delta[0], viewport.y + viewport.height / 2 + delta[1]);
        }}>
        <title>点击或拖动切换战场视角</title>
        <g opacity={artwork ? 0 : 0.6}>{tiles}</g>
        {units.map((unit) => <g key={unit.officerId}>
          <circle cx={unit.x + 0.5} cy={unit.y + 0.5} r={unit.officerId === selected ? 0.83 : 0.57}
            fill={unit.side === battle.playerSide ? '#eed596' : '#f58f78'} stroke={unit.officerId === selected ? '#fff5cd' : '#14271f'} strokeWidth={0.18}>
            <title>{unit.name} · {unit.side === battle.playerSide ? '我军' : '敌军'} · {unit.arms.toLocaleString()}兵</title>
          </circle>
        </g>)}
        <rect className="baye-battle-minimap-frame" x={viewport.x * 32} y={viewport.y * 32} width={viewport.width * 32} height={viewport.height * 32} />
      </svg>
      </div>
      <div className="baye-battle-minimap-legend"><span>● 我军 {units.filter((u) => u.side === battle.playerSide).length}</span><span>● 敌军 {units.filter((u) => u.side !== battle.playerSide).length}</span></div>
    </>}
  </aside>;
}
