import { useMemo, useRef, useState, type MouseEvent } from 'react';
import type { Officer } from '../engine';

/* 武将表共享逻辑：列排序 + 勾选（含 Shift 范围连选），供选将弹窗与详情弹窗复用。
   与原 CityPanel 行为一致：已行动者永远沉底；勾选按 ID 集合存储，与显示顺序解耦。 */

export type SortKey = 'leadership' | 'war' | 'intelligence' | 'politics' | 'charm' | 'loyalty' | 'acted';

export const STAT_HEADS: Array<{ key: SortKey; label: string }> = [
  { key: 'leadership', label: '统' },
  { key: 'war', label: '武' },
  { key: 'intelligence', label: '智' },
  { key: 'politics', label: '政' },
  { key: 'charm', label: '魅' },
  { key: 'loyalty', label: '忠' },
  { key: 'acted', label: '状态' },
];

export function useOfficerSort(officers: Officer[]) {
  const [sort, setSort] = useState<{ key: SortKey; dir: 1 | -1 } | null>(null);
  const displayed = useMemo(() => {
    const { key, dir } = sort ?? { key: null as SortKey | null, dir: -1 as const };
    return [...officers].sort((a, b) => {
      if (a.acted !== b.acted) return a.acted ? 1 : -1;
      if (!key) return 0;
      return (Number(a[key]) - Number(b[key])) * dir;
    });
  }, [officers, sort]);
  /* 点列头默认降序（强者在前），再点同列切升序，换列重置为降序 */
  const toggleSort = (key: SortKey) =>
    setSort((prev) => (prev && prev.key === key ? { key, dir: prev.dir === -1 ? 1 : -1 } : { key, dir: -1 }));
  return { displayed, sort, toggleSort };
}

export function useOfficerSelection(officers: Officer[], displayed: Officer[]) {
  const [checked, setChecked] = useState<Set<number>>(new Set());
  const anchorRef = useRef<number | null>(null);

  const toggle = (id: number, e?: MouseEvent) => {
    // Shift+点击：以最近一次普通点击为锚点，按当前显示顺序双向范围选取；
    // 范围内已全选则整体取消，否则整体加入。受控 checkbox 不能 preventDefault。
    if (e?.shiftKey && anchorRef.current !== null) {
      const ids = displayed.map((o) => o.id);
      const i = ids.indexOf(id);
      const j = ids.indexOf(anchorRef.current);
      if (i >= 0 && j >= 0) {
        const [lo, hi] = i < j ? [i, j] : [j, i];
        const range = ids.slice(lo, hi + 1);
        const allIn = range.every((rid) => checked.has(rid));
        setChecked((prev) => {
          const next = new Set(prev);
          for (const rid of range) {
            if (allIn) next.delete(rid);
            else next.add(rid);
          }
          return next;
        });
        return;
      }
    }
    anchorRef.current = id;
    setChecked((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const selectAll = () => setChecked(new Set(officers.filter((o) => !o.acted).map((o) => o.id)));
  const selectNone = () => setChecked(new Set());
  const clear = () => setChecked(new Set());

  const idleChecked = officers.filter((o) => checked.has(o.id) && !o.acted);
  const checkedIds = officers.filter((o) => checked.has(o.id)).map((o) => o.id);
  const checkedOfficers = officers.filter((o) => checked.has(o.id));

  return { checked, toggle, selectAll, selectNone, clear, idleChecked, checkedIds, checkedOfficers };
}