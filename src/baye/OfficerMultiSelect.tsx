import { SatrapBadge } from "./CitySatrap";
import { useRef, useState } from 'react';
import { OfficerAvatar } from '../ui/OfficerAvatar';
import { armsNames } from './data';
import type { Officer } from './types';
type Sort = 'iq' | 'devotion' | 'war' | 'thew' | 'level' | 'arms';
export function OfficerMultiSelect({
  officers,
  ids,
  onChange,
  requiredThew,
  showArms = false,
  satrapId,
}: {
  officers: Officer[];
  ids: number[];
  onChange: (ids: number[]) => void;
  requiredThew: number;
  showArms?: boolean;
  satrapId?: number | null;
}) {
  const [sort, setSort] = useState<{ key: Sort; dir: number } | null>(null),
    anchor = useRef<number | null>(null);
  const reason = (o: Officer) =>
    o.acted ? '本月已下令' : o.thew < requiredThew ? '体力不足' : null;
  const displayed = [...officers].sort(
    (a, b) =>
      (!sort ? Number(b.id === satrapId) - Number(a.id === satrapId) : 0) ||
      Number(!!reason(a)) - Number(!!reason(b)) ||
      (sort ? (a[sort.key] - b[sort.key]) * sort.dir : 0)
  );
  const eligible = displayed.filter((o) => !reason(o)).map((o) => o.id);
  const toggle = (id: number, shift: boolean) => {
    if (shift && anchor.current !== null) {
      const from = displayed.findIndex((o) => o.id === anchor.current),
        to = displayed.findIndex((o) => o.id === id);
      if (from >= 0 && to >= 0) {
        const range = displayed
            .slice(Math.min(from, to), Math.max(from, to) + 1)
            .filter((o) => !reason(o))
            .map((o) => o.id),
          clear = range.every((id) => ids.includes(id));
        onChange(
          clear
            ? ids.filter((id) => !range.includes(id))
            : [...new Set([...ids, ...range])]
        );
        return;
      }
    }
    anchor.current = id;
    onChange(ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id]);
  };
  const select = (next: number[]) => {
    anchor.current = null;
    onChange(next);
  };
  return (
    <section className="baye-multi-select" aria-label="选择执行武将">
      <div className="baye-selection-toolbar">
        <div>
          <b>选择执行武将</b>
          <span>
            已选 {ids.length} / 可用 {eligible.length} 人
            {showArms && ` · 携带兵力 ${officers.filter((o) => ids.includes(o.id)).reduce((sum, o) => sum + o.arms, 0).toLocaleString()}`}
          </span>
        </div>
        <div>
          <button
            type="button"
            disabled={!eligible.length}
            onClick={() => select(eligible)}
          >
            全选
          </button>
          <button
            type="button"
            disabled={!ids.length}
            onClick={() => select([])}
          >
            取消全选
          </button>
        </div>
      </div>
      <p className="baye-selection-hint">
        按勾选顺序逐将执行 · Shift 点击连续选择 · 已下令或体力不足者不可选
      </p>
      <div className="baye-selection-table">
        <table className="baye-table">
          <thead>
            <tr>
              <th>选择</th>
              <th>武将</th>
              {showArms && (
                <th>
                  <button type="button" aria-label="按兵力排序" onClick={() =>
                    setSort((s) => ({ key: 'arms', dir: s?.key === 'arms' ? -s.dir : -1 }))
                  }>
                    兵力{sort?.key === 'arms' ? (sort.dir === -1 ? ' ↓' : ' ↑') : ''}
                  </button>
                </th>
              )}
              {(
                [
                  ['iq', '智力'],
                  ['devotion', '忠诚'],
                  ['war', '武力'],
                  ['thew', '体力'],
                  ['level', '等级'],
                ] as const
              ).map(([key, label]) => (
                <th key={key}>
                  <button
                    type="button"
                    aria-label={`按${label}排序`}
                    onClick={() =>
                      setSort((s) => ({
                        key,
                        dir: s?.key === key ? -s.dir : -1,
                      }))
                    }
                  >
                    {label}
                    {sort?.key === key ? (sort.dir === -1 ? ' ↓' : ' ↑') : ''}
                  </button>
                </th>
              ))}
              <th>状态</th>
            </tr>
          </thead>
          <tbody>
            {displayed.map((o) => {
              const disabled = reason(o);
              return (
                <tr
                  key={o.id}
                  className={`${ids.includes(o.id) ? 'selected' : ''} ${
                    disabled ? 'unavailable' : ''
                  }`}
                  onClick={(e) => {
                    if (!disabled) toggle(o.id, e.shiftKey);
                  }}
                >
                  <td>
                    <input
                      type="checkbox"
                      id={`officer-choice-${o.id}`}
                      aria-label={`选择${o.name}`}
                      title={disabled ?? '选择执行武将'}
                      checked={ids.includes(o.id)}
                      disabled={!!disabled}
                      onChange={() => {}}
                      onClick={(e) => {
                        e.stopPropagation();
                        toggle(o.id, e.shiftKey);
                      }}
                    />
                  </td>
                  <td
                    className="baye-officer-choice-cell"
                    title={disabled ?? `选择${o.name}`}
                  >
                    <div className="baye-name">
                      <OfficerAvatar name={o.name} size={34} />
                      <span>
                        {o.name} {o.id === satrapId && <SatrapBadge />}
                        <small>{armsNames[o.armsType]}</small>
                      </span>
                    </div>
                  </td>
                  {showArms && <td>{o.arms.toLocaleString()}</td>}
                  <td>{o.iq}</td>
                  <td>{o.devotion}</td>
                  <td>{o.war}</td>
                  <td>{o.thew}</td>
                  <td>{o.level}</td>
                  <td>{disabled ?? '待命'}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {!officers.length && <p className="muted">本城没有在任武将</p>}
      </div>
    </section>
  );
}
