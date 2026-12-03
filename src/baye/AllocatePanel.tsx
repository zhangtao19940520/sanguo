import { SatrapBadge } from "./CitySatrap";
import {
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
} from "react";
import { Dialog } from "./Dialog";
import { OfficerAvatar } from "../ui/OfficerAvatar";
import { here, capacity, armsNames } from "./data";
import {
  poolOf,
  rowMax,
  autoAllocate,
  allocationCommands,
} from "./allocateDraft";
import type { Game, Command, Officer } from "./types";

/* 可拖滑杆：轨道映射带兵上限，步进100；受剩余池 limit 钳制并以刻度标出。
   键盘：方向±100、Shift±1000、Home 0、End 池上限。 */
function AllocSlider({
  value,
  max,
  limit,
  onChange,
}: {
  value: number;
  max: number;
  limit: number;
  onChange: (v: number) => void;
}) {
  const trackRef = useRef<HTMLDivElement>(null);
  const [drag, setDrag] = useState(false);
  const pct = max > 0 ? Math.min(100, (value / max) * 100) : 0;
  const ceilPct = max > 0 ? Math.min(100, (limit / max) * 100) : 0;
  const fromX = (clientX: number) => {
    const el = trackRef.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (clientX - r.left) / r.width));
    const snapped = Math.round((ratio * max) / 100) * 100;
    onChange(Math.max(0, Math.min(limit, snapped)));
  };
  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const step = e.shiftKey ? 1000 : 100;
    let next: number | null = null;
    if (e.key === "ArrowLeft" || e.key === "ArrowDown") next = value - step;
    else if (e.key === "ArrowRight" || e.key === "ArrowUp") next = value + step;
    else if (e.key === "Home") next = 0;
    else if (e.key === "End") next = limit;
    if (next !== null) {
      e.preventDefault();
      onChange(Math.max(0, Math.min(limit, next)));
    }
  };
  return (
    <div
      ref={trackRef}
      className={`baye-alloc-slider${drag ? " dragging" : ""}`}
      role="slider"
      tabIndex={0}
      aria-label="拖动分配兵力"
      aria-valuemin={0}
      aria-valuemax={limit}
      aria-valuenow={value}
      onPointerDown={(e) => {
        const el = e.currentTarget;
        el.focus();
        el.setPointerCapture(e.pointerId);
        setDrag(true);
        fromX(e.clientX);
      }}
      onPointerMove={(e) => {
        if (drag) fromX(e.clientX);
      }}
      onPointerUp={() => setDrag(false)}
      onPointerCancel={() => setDrag(false)}
      onKeyDown={onKey}
    >
      <span className="baye-alloc-bar">
        <i style={{ width: `${pct}%` }} />
      </span>
      {limit < max && (
        <span
          className="baye-alloc-ceiling"
          style={{ left: `${ceilPct}%` }}
          title={`可分配上限 ${limit.toLocaleString()}`}
        />
      )}
      <span className="baye-alloc-thumb" style={{ left: `${pct}%` }} />
    </div>
  );
}

/* 数字输入：本地字符串草稿，失焦/回车钳制提交。 */
function AllocInput({
  value,
  max,
  onDraft,
}: {
  value: number;
  max: number;
  onDraft: (v: number) => void;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  const commit = () => {
    if (draft === null) return;
    const v = Math.max(0, Math.min(max, Math.floor(Number(draft) || 0)));
    if (v !== value) onDraft(v);
    setDraft(null);
  };
  return (
    <input
      className="baye-alloc-input"
      type="number"
      min={0}
      max={max}
      value={draft ?? String(value)}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === "Enter") (e.target as HTMLInputElement).blur();
      }}
      aria-label="分配兵力"
    />
  );
}

/* 分配兵力全景弹窗：本城全部在编武将一人一行，滑杆/输入/最大直接分兵；
   草稿态，确认一次性先减后增提交；取消/Esc/右键丢弃。引擎零改动。 */
export function AllocatePanel({
  state,
  cityId,
  onClose,
  onConfirm,
}: {
  state: Game;
  cityId: number;
  onClose: () => void;
  onConfirm: (commands: Command[]) => void;
}) {
  const city = state.cities[cityId];
  const officers = useMemo(
    () =>
      [...here(state, city)].sort(
        (a, b) => Number(b.id === city.satrapId) - Number(a.id === city.satrapId) || Number(a.acted) - Number(b.acted)
      ),
    [state, city]
  );
  const pool = poolOf(city, officers);
  const [drafts, setDrafts] = useState<Record<number, number>>(() =>
    Object.fromEntries(officers.map((o) => [o.id, o.arms]))
  );
  const draftOf = (o: Officer) => drafts[o.id] ?? o.arms;
  const assigned = officers.reduce((v, o) => v + draftOf(o), 0);
  const reserve = pool - assigned;
  const maxOf = (o: Officer) => rowMax(o, pool, drafts);
  const commands = allocationCommands(officers, drafts, cityId);
  const set = (id: number, v: number) =>
    setDrafts((prev) => ({ ...prev, [id]: v }));
  return (
    <Dialog title={`${city.name} · 分配兵力`} onClose={onClose} wide
      className="baye-command-dialog"
      headerExtra={<p className="baye-command-header-note">
        拖动滑杆、输入数字或点行尾「最大」直接分兵；自动分配按列表顺序填满上限。
        分配不消耗行动，确认后生效（先减后增）。
      </p>}>
      <div className="baye-alloc-summary">
        <span>
          总兵力 <b>{pool.toLocaleString()}</b>
        </span>
        <span>
          已分配 <b>{assigned.toLocaleString()}</b>
        </span>
        <span>
          预备役 <b className={reserve < 0 ? "neg" : ""}>{reserve.toLocaleString()}</b>
        </span>
        <button
          type="button"
          disabled={!officers.length}
          onClick={() => setDrafts(autoAllocate(officers, pool))}
        >
          自动分配
        </button>
      </div>
      <div className="baye-alloc-scroll">
        <table className="baye-table baye-alloc-table">
          <thead>
            <tr>
              <th>武将</th>
              <th>分配 / 上限</th>
              <th>状态</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {officers.map((o) => {
              const max = maxOf(o);
              const full = draftOf(o) >= capacity(o) && capacity(o) > 0;
              return (
                <tr key={o.id} className={o.acted ? "acted" : ""}>
                  <td>
                    <span className="baye-name">
                      <OfficerAvatar name={o.name} size={30} />
                      {o.name} {o.id === city.satrapId && <SatrapBadge />}
                      <small>{armsNames[o.armsType]}</small>
                    </span>
                  </td>
                  <td>
                    <div className={`baye-alloc-compare${full ? " full" : ""}`}>
                      <AllocInput
                        value={draftOf(o)}
                        max={max}
                        onDraft={(v) => set(o.id, v)}
                      />
                      <span className="num">
                        / {capacity(o).toLocaleString()}
                      </span>
                      <AllocSlider
                        value={draftOf(o)}
                        max={capacity(o)}
                        limit={max}
                        onChange={(v) => set(o.id, v)}
                      />
                    </div>
                  </td>
                  <td>{o.acted ? "已下令" : "待命"}</td>
                  <td>
                    <button
                      type="button"
                      className="baye-alloc-max"
                      title={`填满至 ${max.toLocaleString()}`}
                      disabled={draftOf(o) >= max}
                      onClick={() => set(o.id, max)}
                    >
                      最大
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {!officers.length && <p className="muted">无在编武将。</p>}
      </div>
      <div className="baye-actions baye-alloc-footer">
        <span className="muted baye-alloc-hint">
          {commands.length ? "确认时先减后增，自动腾挪预备役。" : "尚未改动。"}
        </span>
        <button type="button" onClick={onClose}>
          取消
        </button>
        <button
          type="button"
          className="primary"
          data-autofocus
          disabled={!commands.length}
          onClick={() => onConfirm(commands)}
        >
          确认分配
        </button>
      </div>
    </Dialog>
  );
}
