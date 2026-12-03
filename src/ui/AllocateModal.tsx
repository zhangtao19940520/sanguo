import { useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import type { Command, GameState, ID, Officer, UnitType } from '../engine';
import { Modal } from './Modal';
import { OfficerAvatar } from './OfficerAvatar';
import { CmdIcon } from './icons';
import { useOfficerSort } from './officerSelection';
import { allocationCommands, autoAllocate, officerCap, rowMax } from './allocate';

const UNIT_BADGE: Record<UnitType, string> = { infantry: '步', archer: '弓', cavalry: '骑', navy: '水' };

/* 对比值：分配兵力 / 最大兵力（统率×150）+ 进度条，满额金色。
   传入 onChange 时升级为可拖动滑杆（分配弹窗）：轨道映射统御上限，拖动实时改草稿，
   受剩余兵力池 limit 钳制，并以刻度标出池上限；不传则保持只读静态条（详情弹窗）。 */
export function AllocCompare({ value, max, limit, onChange, valueNode }: {
  value: number; max: number; limit?: number; onChange?: (v: number) => void; valueNode?: ReactNode;
}) {
  const trackRef = useRef<HTMLDivElement>(null);
  const [drag, setDrag] = useState(false);
  const pct = max > 0 ? Math.min(100, (value / max) * 100) : 0;
  const live = !!onChange;
  const ceil = limit ?? max;
  const ceilPct = max > 0 ? Math.min(100, (ceil / max) * 100) : 0;
  const full = value >= max && max > 0;

  const fromX = (clientX: number) => {
    const el = trackRef.current;
    if (!el || !onChange) return;
    const r = el.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (clientX - r.left) / r.width));
    const snapped = Math.round((ratio * max) / 100) * 100;
    onChange(Math.max(0, Math.min(ceil, snapped)));
  };
  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    if (!onChange) return;
    const step = e.shiftKey ? 1000 : 100;
    let next: number | null = null;
    if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') next = value - step;
    else if (e.key === 'ArrowRight' || e.key === 'ArrowUp') next = value + step;
    else if (e.key === 'Home') next = 0;
    else if (e.key === 'End') next = ceil;
    if (next !== null) { e.preventDefault(); onChange(Math.max(0, Math.min(ceil, next))); }
  };

  return (
    <div className={`alloc-compare${full ? ' full' : ''}${live ? ' live' : ''}${drag ? ' dragging' : ''}`}>
      <span className="num">{valueNode ?? value.toLocaleString()} / {max.toLocaleString()}</span>
      {live ? (
        <div
          ref={trackRef}
          className="alloc-slider"
          role="slider"
          tabIndex={0}
          aria-label="拖动分配兵力"
          aria-valuemin={0}
          aria-valuemax={ceil}
          aria-valuenow={value}
          onPointerDown={(e) => { const el = e.currentTarget as HTMLDivElement; el.focus(); el.setPointerCapture(e.pointerId); setDrag(true); fromX(e.clientX); }}
          onPointerMove={(e) => { if (drag) fromX(e.clientX); }}
          onPointerUp={() => setDrag(false)}
          onPointerCancel={() => setDrag(false)}
          onKeyDown={onKey}
        >
          <span className="alloc-bar"><i style={{ width: `${pct}%` }} /></span>
          {ceil < max && <span className="alloc-ceiling" style={{ left: `${ceilPct}%` }} title={`预备兵上限 ${ceil.toLocaleString()}`} />}
          <span className="alloc-thumb" style={{ left: `${pct}%` }} />
        </div>
      ) : (
        <span className="alloc-bar" aria-hidden="true"><i style={{ width: `${pct}%` }} /></span>
      )}
    </div>
  );
}

/* 分配输入：本地字符串草稿（允许清空/中间态），失焦或回车钳制提交到弹窗草稿。 */
function AllocInput({ value, max, onDraft }: { value: number; max: number; onDraft: (v: number) => void }) {
  const [draft, setDraft] = useState<string | null>(null);
  const commit = () => {
    if (draft === null) return;
    const v = Math.max(0, Math.min(max, Math.floor(Number(draft) || 0)));
    if (v !== value) onDraft(v);
    setDraft(null);
  };
  return (
    <input
      className="alloc"
      type="number"
      min={0}
      max={max}
      value={draft ?? String(value)}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); }}
      aria-label="分配兵力"
    />
  );
}

interface Props {
  state: GameState;
  cityId: ID;
  onClose: () => void;
  onCommands: (cmds: Command[]) => void;
}

/* 分配兵力弹窗：自动分配（预览填入草稿）+ 手动分配，确认一次性提交（先减后增）。
   全部编辑为弹窗内草稿态，取消/Esc 丢弃；引擎 allocate 静默指令，不消耗行动。 */
export function AllocateModal({ state, cityId, onClose, onCommands }: Props) {
  const city = state.cities[cityId];
  const force = city.forceId !== null ? state.forces[city.forceId] : null;
  const officers = state.officers.filter(
    (o) => o.status === 'active' && o.cityId === city.id && o.forceId === city.forceId,
  );
  const { displayed, sort, toggleSort } = useOfficerSort(officers);
  const [drafts, setDrafts] = useState<Record<ID, number>>(() =>
    Object.fromEntries(officers.map((o) => [o.id, o.troops ?? 0])),
  );

  const assigned = officers.reduce((a, o) => a + (drafts[o.id] ?? o.troops ?? 0), 0);
  const reserve = city.troops - assigned;
  const draftOf = (o: Officer) => drafts[o.id] ?? o.troops ?? 0;
  const maxOf = (o: Officer) => rowMax(o, city.troops, assigned, draftOf(o));
  const changed = allocationCommands(officers, drafts).length > 0;

  const runAuto = () => setDrafts(autoAllocate(displayed, city.troops));
  const confirm = () => {
    const cmds = allocationCommands(officers, drafts);
    if (cmds.length > 0) onCommands(cmds);
    onClose();
  };

  const thSort = (key: 'leadership' | 'acted', label: string) => (
    <button className={`thsort${sort?.key === key ? ' active' : ''}`} onClick={() => toggleSort(key)}>
      {label}{sort?.key === key ? (sort.dir === -1 ? '▼' : '▲') : ''}
    </button>
  );

  return (
    <Modal kicker={`${force?.name ?? '空城'} · 军事`} title={`${city.name} · 分配兵力`} onClose={onClose} className="allocate-modal">
      <div className="alloc-summary">
        <span>总兵力 <b className="num">{city.troops.toLocaleString()}</b></span>
        <span>已分配 <b className="num">{assigned.toLocaleString()}</b></span>
        <span>预备兵 <b className={`num${reserve < 0 ? ' neg' : ''}`}>{reserve.toLocaleString()}</b></span>
        <button className="alloc-auto" onClick={runAuto} disabled={officers.length === 0}>
          <CmdIcon k="assign" />自动分配
        </button>
      </div>
      <div className="muted cmd-hint">
        自动分配按当前列表顺序逐将填满统御上限；可拖动进度条、手动输入或点行尾「最大」，确认后生效。分配不消耗行动。
      </div>
      <div className="officer-scroll alloc-scroll">
        <table className="alloc-table">
          <thead>
            <tr>
              <th />
              <th>姓名</th>
              <th>{thSort('leadership', '统')}</th>
              <th>分配 / 最大</th>
              <th>{thSort('acted', '状态')}</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {displayed.map((o) => (
              <tr key={o.id} className={o.acted ? 'acted' : ''}>
                <td><OfficerAvatar name={o.name} size={30} /></td>
                <td>
                  <b>{o.name}</b>
                  <span className={`unit unit-${o.unitType ?? 'infantry'}`}>{UNIT_BADGE[o.unitType ?? 'infantry']}</span>
                </td>
                <td>{o.leadership}</td>
                <td>
                  <AllocCompare
                    value={draftOf(o)}
                    max={officerCap(o)}
                    limit={maxOf(o)}
                    onChange={(v) => setDrafts((prev) => ({ ...prev, [o.id]: v }))}
                    valueNode={<AllocInput value={draftOf(o)} max={maxOf(o)} onDraft={(v) => setDrafts((prev) => ({ ...prev, [o.id]: v }))} />}
                  />
                </td>
                <td>{o.acted ? '已行动' : '待命'}</td>
                <td>
                  <button
                    className="alloc-max"
                    title={`填满至 ${maxOf(o).toLocaleString()}`}
                    disabled={draftOf(o) >= maxOf(o)}
                    onClick={() => setDrafts((prev) => ({ ...prev, [o.id]: maxOf(o) }))}
                  >
                    最大
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {officers.length === 0 && <div className="muted picker-empty">无在编武将</div>}
      </div>
      <div className="picker-footer">
        <span className="muted cmd-hint">{changed ? '确认时先减后增，自动腾挪预备兵。' : '尚未改动。'}</span>
        <div className="picker-actions">
          <button onClick={onClose}>取消</button>
          <button className="primary" onClick={confirm} disabled={!changed}>
            <CmdIcon k="assign" />确认分配
          </button>
        </div>
      </div>
    </Modal>
  );
}
