import { CloseButton } from './CloseButton';
import { useEffect, useRef, useState } from 'react';
import type { DevelopStat, GameState, ID } from '../engine';
import { CITY_MAX_TROOPS, RECRUIT_COST } from '../engine';
import type { PickerCommand } from './OfficerPicker';
import { CmdIcon } from './icons';

type Category = 'civil' | 'military' | 'personnel';
type TargetCommand = 'march' | 'move' | 'employ';

interface Props {
  state: GameState;
  cityId: ID;
  onClose: () => void;
  onDetail: () => void;
  onPick: (command: PickerCommand) => void;
  onCaptives: () => void;
  /* 分配兵力：打开专门弹窗（自动+手动，草稿确认后生效） */
  onAllocate: () => void;
}

interface Item {
  key: string;
  label: string;
  icon: string;
  note?: string;
  disabled?: boolean;
  run: () => void;
}

/* 城池就地下钻菜单（步步高《三国霸业》范式，战棋军令菜单同款交互）：
   L1 内政/军事/人事 → L2 小项 → L3 目标列表（仅出征/移动/登用）。
   小项打开专门选将弹窗；详情/俘虏处置各自专门弹窗；Esc 逐级回退。 */
export function CityMenu({ state, cityId, onClose, onDetail, onPick, onCaptives, onAllocate }: Props) {
  const city = state.cities[cityId];
  const [category, setCategory] = useState<Category | null>(null);
  const [command, setCommand] = useState<TargetCommand | null>(null);
  const ref = useRef<HTMLDivElement>(null);

  const officers = state.officers.filter(
    (o) => o.status === 'active' && o.cityId === city.id && o.forceId === city.forceId,
  );
  const idle = officers.filter((o) => !o.acted);
  const freeTargets = state.officers.filter(
    (o) =>
      o.cityId === city.id &&
      (o.status === 'free' || (o.status === 'captive' && o.forceId === state.playerForceId)),
  );
  const ownNeighbors = city.neighbors.map((n) => state.cities[n]).filter((n) => n.forceId === state.playerForceId);
  const enemyNeighbors = city.neighbors.map((n) => state.cities[n]).filter((n) => n.forceId !== state.playerForceId);
  const captives = state.officers.filter((o) => o.status === 'captive' && o.cityId === city.id);
  const reserve = city.troops - officers.reduce((a, o) => a + (o.troops ?? 0), 0);
  const force = city.forceId !== null ? state.forces[city.forceId] : null;

  const back = () => {
    if (command) setCommand(null);
    else if (category) setCategory(null);
    else onClose();
  };

  /* Esc 逐级回退：L3→L2→L1→关闭（无依赖数组：每次渲染重挂，避免闭包旧值） */
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') back();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  /* 焦点管理沿用战棋军令：进入任一层级时焦点落到首个可用项 */
  useEffect(() => {
    const first = ref.current?.querySelector<HTMLButtonElement>('.city-menu-options button:not(:disabled)');
    first?.focus({ preventScroll: true });
  }, [category, command]);

  const noIdle = idle.length === 0 ? '无待命武将' : undefined;
  const noOfficers = officers.length === 0 ? '无在编武将' : undefined;

  const civilItems: Item[] = (
    [
      ['agriculture', '开发农业'],
      ['commerce', '开发商业'],
      ['security', '巡查治安'],
      ['defense', '修筑城防'],
    ] as Array<[DevelopStat, string]>
  ).map(([stat, label]) => ({
    key: stat,
    label,
    icon: stat,
    disabled: !!noIdle,
    note: noIdle,
    run: () => onPick({ kind: 'develop', stat }),
  }));
  civilItems.push({
    key: 'search', label: '搜索人才', icon: 'search',
    disabled: !!noIdle, note: noIdle,
    run: () => onPick({ kind: 'search' }),
  });

  const recruitBlock = city.recruited
    ? '本月已征兵'
    : city.gold < RECRUIT_COST
      ? `金不足 ${RECRUIT_COST}`
      : city.troops >= CITY_MAX_TROOPS
        ? '兵力已满'
        : noIdle;
  const militaryItems: Item[] = [
    {
      key: 'recruit', label: '征兵', icon: 'recruit',
      disabled: !!recruitBlock, note: recruitBlock ?? '自动派魅力最高者',
      run: () => onPick({ kind: 'recruit' }),
    },
    {
      key: 'allocate', label: '分配兵力', icon: 'assign',
      disabled: !!noOfficers, note: noOfficers ?? `预备 ${reserve.toLocaleString()}`,
      run: onAllocate,
    },
    {
      key: 'march', label: '出征', icon: 'march',
      disabled: !!noOfficers || enemyNeighbors.length === 0,
      note: noOfficers ?? (enemyNeighbors.length === 0 ? '无相邻敌城' : '选择目标城'),
      run: () => setCommand('march'),
    },
  ];
  const personnelItems: Item[] = [
    {
      key: 'move', label: '移动', icon: 'move',
      disabled: !!noOfficers || ownNeighbors.length === 0,
      note: noOfficers ?? (ownNeighbors.length === 0 ? '无己方邻城' : '选择目标城'),
      run: () => setCommand('move'),
    },
    {
      key: 'employ', label: '登用', icon: 'employ',
      disabled: !!noIdle || freeTargets.length === 0,
      note: noIdle ?? (freeTargets.length === 0 ? '无在野/俘虏' : '选择对象'),
      run: () => setCommand('employ'),
    },
    {
      key: 'captive', label: '俘虏处置', icon: 'release',
      disabled: captives.length === 0,
      note: captives.length === 0 ? '本城无俘虏' : `${captives.length} 人在押`,
      run: onCaptives,
    },
  ];
  const items = category === 'civil' ? civilItems : category === 'military' ? militaryItems : personnelItems;

  const targets =
    command === 'march'
      ? enemyNeighbors.map((n) => ({ id: n.id, label: n.name, note: `守军 ${n.troops.toLocaleString()}` }))
      : command === 'move'
        ? ownNeighbors.map((n) => ({ id: n.id, label: n.name, note: '己方城池' }))
        : freeTargets.map((o) => ({ id: o.id, label: o.name, note: o.status === 'captive' ? '俘虏' : '在野' }));
  const pickTarget = (id: ID) => {
    if (command === 'march') onPick({ kind: 'march', target: id });
    else if (command === 'move') onPick({ kind: 'move', target: id });
    else if (command === 'employ') onPick({ kind: 'employ', target: id });
  };

  const categories: Array<{ k: Category; label: string; icon: string; note: string }> = [
    { k: 'civil', label: '内政', icon: 'agriculture', note: '开发 · 搜索' },
    { k: 'military', label: '军事', icon: 'troops', note: '征兵 · 分兵 · 出征' },
    { k: 'personnel', label: '人事', icon: 'ruler', note: '移动 · 登用 · 俘虏' },
  ];

  return (
    <div ref={ref} className="city-menu" role="dialog" aria-label={`${city.name}的指令`}>
      <div className="city-menu-heading">
        <div>
          <b><span className="dot" style={{ background: force?.color ?? '#565d68' }} />{city.name}</b>
          <small>{force?.name ?? '空城'} · {officers.length} 将{idle.length > 0 ? ` · ${idle.length} 待命` : ''}</small>
        </div>
        <div className="city-menu-heading-actions">
          <button onClick={onDetail}>详情</button>
          <CloseButton label="关闭菜单" onClick={onClose} />
        </div>
      </div>
      {category && <button className="city-menu-back" onClick={back}>← 返回</button>}
      <div className={`city-menu-options${category ? '' : ' city-menu-l1'}`}>
        {!category && categories.map((c) => (
          <button key={c.k} onClick={() => setCategory(c.k)}>
            <span className="city-menu-label"><CmdIcon k={c.icon} size={16} />{c.label}</span>
            <small>{c.note}</small>
          </button>
        ))}
        {category && !command && items.map((it) => (
          <button key={it.key} disabled={it.disabled} onClick={it.run}>
            <span className="city-menu-label"><CmdIcon k={it.icon} />{it.label}</span>
            {it.note && <small>{it.note}</small>}
          </button>
        ))}
        {category && command && targets.map((t) => (
          <button key={t.id} onClick={() => pickTarget(t.id)}>
            <span className="city-menu-label">{t.label}</span>
            <small>{t.note}</small>
          </button>
        ))}
      </div>
    </div>
  );
}
