import type { ReactNode } from 'react';
import type { OrderKind } from './types';

// Original 24px glyphs: bronze outlines, restrained inlaid accents, no font or
// remote asset dependency. All icons accompany text and are decorative to AT.
const archiveBox = <>
  <path className="icon-inlay" d="M3 13h18l-1 8H4z"/>
  <path d="M3 13h18l-1 8H4zM10 16.5h4"/>
</>;

const glyphs = {
  domestic: <><path className="icon-inlay" d="M4 10h16v10H4z"/><path d="M2 10 12 3l10 7M5 8V5h3M7 13v4m10-4v4M10 20v-6h4v6M3 21h18"/></>,
  diplomacy: <><path className="icon-inlay" d="m3 7 5-3 4 3 4-3 5 3v11l-5 3-4-3-4 3-5-3z"/><path d="m3 7 5-3 4 3 4-3 5 3v11l-5 3-4-3-4 3-5-3zM8 4v17M16 4v17M10 11h4m-4 4h4"/></>,
  armament: <><path className="icon-inlay" d="M5 13V9a7 7 0 0 1 14 0v4l2 3H3z"/><path d="M5 13V9a7 7 0 0 1 14 0v4l2 3H3zM12 3v10M5 17v3l4 1m10-4v3l-4 1M9 16v3h6v-3"/></>,
  status: <><path className="icon-inlay" d="M6 4h12v16H6z"/><path d="M6 4h12v16H6zM4 7H2V4h4m12 16h4v-3h-4M9 8h6m-6 4h6m-6 4h4"/></>,
  assart: <><path className="icon-inlay" d="M7 3c9-1 13 3 11 9l-4 1c2-5 0-7-7-10Z"/><path d="M7 3c9-1 13 3 11 9l-4 1c2-5 0-7-7-10ZM14 12 7 21M3 16h5m-5 4h2m8-2h8m-9 3h9"/></>,
  business: <><path className="icon-inlay" d="M3 9 6 3h12l3 6-3 3-3-3-3 3-3-3-3 3z"/><path d="m3 9 3-6h12l3 6-3 3-3-3-3 3-3-3-3 3-3-3ZM5 12v9h14v-9M9 21v-6h6v6M9 3 8 9m7-6 1 6"/></>,
  search: <><circle className="icon-inlay" cx="10" cy="10" r="6.5"/><circle cx="10" cy="10" r="6.5"/><path d="m15 15 6 6M7 10h6m-3-3v6"/></>,
  govern: <><path className="icon-inlay" d="m12 3 8 3v6c0 4-4 7-8 9-4-2-8-5-8-9V6z"/><path d="m12 3 8 3v6c0 4-4 7-8 9-4-2-8-5-8-9V6zM7 12l3 3 7-7"/></>,
  inspect: <><path className="icon-inlay" d="M6 7h12l2 5-2 5H6l-2-5z"/><path d="M6 7h12l2 5-2 5H6l-2-5zM8 4h8M12 2v5m-4 0-1 5 1 5m8-10 1 5-1 5M8 20h8m-4-3v5"/></>,
  surrender: <><path className="icon-inlay" d="M6 4h13l-3 4 3 4H6z"/><path d="M6 21V3h13l-3 5 3 4H6M12 16l3 4 5-6"/></>,
  kill: <><path className="icon-inlay" d="m10 5 4-2c0 5 3 6 6 6l-2 5-6-3z"/><path d="m10 5 4-2c0 5 3 6 6 6l-2 5-6-3zM14 7 5 21m-2-1 5 2"/></>,
  banish: <><path className="icon-inlay" d="M4 3h9v18H4z"/><path d="M13 6V3H4v18h9v-3M9 12h12m-4-4 4 4-4 4M7 7v10"/></>,
  reward: <><path className="icon-inlay" d="m3 10 4 4h10l4-4-3 10H6z"/><path d="m3 10 4 4h10l4-4-3 10H6zM9 10a3 3 0 0 1 6 0M12 2v3m-6-1 2 2m10-2-2 2"/></>,
  confiscate: <><path className="icon-inlay" d="M4 12h16v9H4z"/><path d="M4 12h16v9H4zM8 12v9m8-9v9M12 3v10M8 7l4-4 4 4"/></>,
  trade: <><circle className="icon-inlay" cx="12" cy="12" r="4"/><path d="M3 8h16l-4-4M21 16H5l4 4"/><circle cx="12" cy="12" r="4"/><path d="M11 11h2v2h-2z"/></>,
  treat: <><path className="icon-inlay" d="M6 4h12v4c0 5-12 5-12 0z"/><path d="M6 4h12v4c0 5-12 5-12 0V4ZM3 5v3c0 3 3 4 5 4m13-7v3c0 3-3 4-5 4M12 12v8M7 21h10M8 7h8"/></>,
  transport: <>
    <path className="icon-inlay" d="M4 10Q4 7 8 5L6.5 2H12L10.5 5Q15 7 15 10Z"/>
    <path d="M4 10Q4 7 8 5L6.5 2H12L10.5 5Q15 7 15 10M7.5 5H11"/>
    <path d="M1.5 10H17L15.5 14H12M6 14H3L1.5 10M15.5 14L22.5 9"/>
    <circle cx="9" cy="17.5" r="4.5"/>
    <path strokeWidth="1.15" d="M9 13V22M5.1 15.25L12.9 19.75M5.1 19.75L12.9 15.25"/>
  </>,
  move: <><path className="icon-inlay" d="M4 17h5v4H4zM15 3h5v4h-5z"/><path d="M4 17h5v4H4zM15 3h5v4h-5zM7 17v-5h11V7m-7 2 3 3-3 3"/></>,
  alienate: <><path d="M9 4H5v6h4l-2 4 3 3-3 4M15 4h4v6h-4l2 4-3 3 3 4M3 3l18 18"/><path className="icon-inlay" d="M5 4h4v6H5zM15 4h4v6h-4z"/></>,
  canvass: <><circle className="icon-inlay" cx="9" cy="7" r="3"/><circle cx="9" cy="7" r="3"/><path d="M3 21v-4a6 6 0 0 1 12 0v4M16 6h6m-3-3 3 3-3 3M6 17h6"/></>,
  subvert: <><path className="icon-inlay" d="M7 3h13l-3 4 3 4H7z"/><path d="M7 21V3h13l-3 4 3 4H7M3 17h18M12 14l-3 3 3 3m5-6 3 3-3 3"/></>,
  induce: <><path className="icon-inlay" d="M5 13h14v8H5z"/><path d="M5 13h14v8H5zM9 13V9h6v4M8 5l4-3 4 3-2 4h-4zM8 17h8"/></>,
  recon: <><path className="icon-inlay" d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12Z"/><path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/></>,
  recruit: <><ellipse className="icon-inlay" cx="12" cy="12" rx="8" ry="4"/><path d="M4 12v6c0 5 16 5 16 0v-6M4 15c2 4 14 4 16 0M6 3l9 7M18 3l-9 7"/><ellipse cx="12" cy="12" rx="8" ry="4"/></>,
  allocate: <><circle className="icon-inlay" cx="12" cy="5" r="3"/><circle cx="12" cy="5" r="3"/><path d="M12 8v5M5 17v-4h14v4M2 21v-2h6v2m8 0v-2h6v2M10 21v-4h4v4"/></>,
  plunder: <><path className="icon-inlay" d="M13 2c0 5 7 7 7 12a8 8 0 0 1-16 0c0-3 2-5 4-7l2 5c3-3 1-6 3-10Z"/><path d="M13 2c0 5 7 7 7 12a8 8 0 0 1-16 0c0-3 2-5 4-7l2 5c3-3 1-6 3-10Z"/><path d="M9 16h6v4H9z"/></>,
  battle: <><path className="icon-inlay" d="m4 3 4 1 12 15-2 2L5 7zM20 3l-4 1L4 19l2 2L19 7z"/><path d="m4 3 4 1 12 15-2 2L5 7zM20 3l-4 1L4 19l2 2L19 7zM3 16l5 5m8-1 5-4"/></>,
  farming: <><path d="M12 21V3M7 6l5 4 5-4M7 11l5 4 5-4M7 16l5 4 5-4"/><path className="icon-inlay" d="m7 5 5 4 5-4v3l-5 4-5-4z"/></>,
  devotion: <><path className="icon-inlay" d="M12 20 3 11C-1 4 9 0 12 7c3-7 13-3 9 4z"/><path d="M12 20 3 11C-1 4 9 0 12 7c3-7 13-3 9 4zM8 12l3 3 5-5"/></>,
  population: <><circle className="icon-inlay" cx="12" cy="7" r="3"/><circle cx="12" cy="7" r="3"/><path d="M6 21v-4a6 6 0 0 1 12 0v4M4 5a3 3 0 0 0 0 6m16-6a3 3 0 0 1 0 6M2 20v-4a4 4 0 0 1 3-4m17 8v-4a4 4 0 0 0-3-4M10 17h4"/></>,
  money: <><circle className="icon-inlay" cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="6.5" strokeOpacity=".45"/><path d="M9 9h6v6H9z"/></>,
  reserve: <><path className="icon-inlay" d="M8 13V9a4 4 0 0 1 8 0v4z"/><path d="M8 13V9a4 4 0 0 1 8 0v4zM12 5v7M6 21v-4h12v4M3 13V8a3 3 0 0 1 3-3m15 8V8a3 3 0 0 0-3-3M2 17h3m14 0h3"/></>,
  growth: <><path className="icon-inlay" d="M12 15C4 16 3 11 3 7c6 0 9 2 9 8Zm0-4c0-5 3-7 8-7 0 5-3 8-8 7Z"/><path d="M12 22V11M12 15C4 16 3 11 3 7c6 0 9 2 9 8Zm0-4c0-5 3-7 8-7 0 5-3 8-8 7ZM8 22h8"/></>,
  income: <><path d="M3 21h18M5 17v-5m5 5V9m5 8v-5m5 5V5M3 8l6-5 5 4 7-5"/><path className="icon-inlay" d="M3 21V12h4v9m5 0v-6h4v6m2 0V9h4v12"/></>,
  officer: <><path className="icon-inlay" d="m5 6 7-4 7 4-2 4H7z"/><path d="m5 6 7-4 7 4-2 4H7zM8 11v2a4 4 0 0 0 8 0v-2M3 22v-3l5-3 4 4 4-4 5 3v3M12 2v8"/></>,
  calendar: <><path className="icon-inlay" d="M4 5h16v5H4z"/><path d="M4 5h16v16H4zM8 3v5m8-5v5M4 10h16M8 14h3m3 0h2m-8 4h3"/></>,
  archive: <>
    <path className="icon-inlay" d="M3 5h18v5H3zM4 10h16v10H4z"/>
    <path d="M3 5h18v5H3zM4 10v10h16V10M9 10v4h6v-4"/>
  </>,
  save: <>{archiveBox}<path strokeWidth="2" d="M12 2v8M8 6l4 4 4-4"/></>,
  load: <>{archiveBox}<path strokeWidth="2" d="M12 10V2M8 6l4-4 4 4"/></>,
  settings: <><path d="M4 5h16M4 12h16M4 19h16"/><path className="icon-inlay" d="M7 3h4v4H7zM14 10h4v4h-4zM6 17h4v4H6z"/><path d="M7 3h4v4H7zM14 10h4v4h-4zM6 17h4v4H6z"/></>,
  report: <><path className="icon-inlay" d="M7 4h11v16H7z"/><path d="M7 4h11v16H7zM7 4H4v4h3m11 12h3v-4h-3M10 8h5m-5 4h5m-5 4h3"/></>,
  crown: <><path className="icon-inlay" d="m3 7 5 4 4-7 4 7 5-4-3 12H6z"/><path d="m3 7 5 4 4-7 4 7 5-4-3 12H6zM6 16h12M8 22h8"/></>,
  wait: <><path className="icon-inlay" d="M6 4h12v3l-6 5 6 5v3H6v-3l6-5-6-5z"/><path d="M4 3h16M4 21h16M6 3v4l6 5 6-5V3M6 21v-4l6-5 6 5v4M9 18h6"/></>,
  skill: <><path className="icon-inlay" d="M2 10a12 12 0 0 1 20 0L12 21z"/><path d="M2 10a12 12 0 0 1 20 0L12 21zM6 6l6 15m0-18v18m6-15-6 15M2 10l10 11 10-11"/></>,
  attack: <><path className="icon-inlay" d="m18 2 4 1-1 4L9 19l-4-4z"/><path d="m18 2 4 1-1 4L9 19l-4-4zM4 12l8 8M7 17l-5 5m1-3 2 2"/></>,
  retreat: <><path className="icon-inlay" d="M16 3H5l3 4-3 4h11z"/><path d="M16 21V3H5l3 4-3 4h11M11 17H2m4-4-4 4 4 4"/></>,
  experience: <><path className="icon-inlay" d="m12 2 3 6 7 1-5 5 1 7-6-3-6 3 1-7-5-5 7-1z"/><path d="m12 2 3 6 7 1-5 5 1 7-6-3-6 3 1-7-5-5 7-1z"/></>,
  intellect: <><path className="icon-inlay" d="M3 5c4-2 6-2 9 1 3-3 5-3 9-1v15c-4-2-6-2-9 0-3-2-5-2-9 0z"/><path d="M3 5c4-2 6-2 9 1 3-3 5-3 9-1v15c-4-2-6-2-9 0-3-2-5-2-9 0zM12 6v14M6 8l3 1m-3 3 3 1m6-4 3-1m-3 5 3-1"/></>,
  energy: <><path className="icon-inlay" d="M12 2c-2 5-8 9-8 13a8 8 0 0 0 16 0c0-4-6-8-8-13Z"/><path d="M12 2c-2 5-8 9-8 13a8 8 0 0 0 16 0c0-4-6-8-8-13ZM8 15c0 3 2 4 4 4"/></>,
  famine: <><path className="icon-inlay" d="M4 10h16c0 6-3 10-8 10S4 16 4 10Z"/><path d="M3 10h18M4 10c0 6 3 10 8 10s8-4 8-10M12 10l-2 4 3 2-2 4M8 5l1-3m6 3 1-3"/></>,
  drought: <><circle className="icon-inlay" cx="12" cy="8" r="4"/><circle cx="12" cy="8" r="4"/><path d="M12 1v1m0 12v1M5 8H3m18 0h-2M6 2l1 1m10 0 1-1M3 21h18m-9-4-3 4m3-4 3 4"/></>,
  flood: <><path className="icon-inlay" d="M8 12V6l4-3 4 3v6z"/><path d="M8 12V6l4-3 4 3v6M6 7l6-5 6 5M2 14q3-3 5 0t5 0 5 0 5 0M2 20q3-3 5 0t5 0 5 0 5 0"/></>,
  riot: <><path className="icon-inlay" d="M13 2c1 6 7 7 7 12a8 8 0 0 1-16 0c0-3 2-5 4-7l2 5c3-3 1-6 3-10Z"/><path d="M13 2c1 6 7 7 7 12a8 8 0 0 1-16 0c0-3 2-5 4-7l2 5c3-3 1-6 3-10ZM12 13c-4 4-4 7 0 8 4-1 4-4 0-8Z"/></>,
  confused: <><path d="M7 8c0-7 14-7 14 0 0 6-12 6-12 2 0-3 8-3 8 0M4 12l-2 4 3 1-1 5m5-3 4 2 3-2"/><circle className="icon-inlay" cx="14" cy="8" r="3"/></>,
  silence: <><circle className="icon-inlay" cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="9"/><path d="m5 5 14 14M9 8h6m-6 4h6m-6 4h3"/></>,
  rooted: <><path d="M9 9 6 6a3 3 0 0 1 4-4l4 4M15 15l3 3a3 3 0 0 1-4 4l-4-4M9 15l6-6"/><path className="icon-inlay" d="M7 11h10v6H7z"/><path d="M7 11h10v6H7zM10 11V8a2 2 0 0 1 4 0v3"/></>,
  stone: <><path className="icon-inlay" d="m3 21 1-6 5-2 3 3 1 5zm8-9 2-8 6-1 3 6-4 5z"/><path d="m3 21 1-6 5-2 3 3 1 5zm8-9 2-8 6-1 3 6-4 5zM18 18l3-1 1 5h-6z"/></>,
  stealth: <><path d="M3 9C8 3 16 3 22 12l-4 5M2 12c5 7 11 9 16 5M3 3l18 18M9 9a4 4 0 0 0 6 6"/></>,
  defeated: <><path className="icon-inlay" d="M6 3h13l-3 4 3 4h-7l1-4-7 4z"/><path d="M6 21V3h13l-3 4 3 4h-7l1-4-7 4M3 22h8m5-7 5 6m0-6-5 6"/></>,
} satisfies Record<string, ReactNode>;

export type GameIconName = keyof typeof glyphs;
export const groupIcons: GameIconName[] = ['domestic', 'diplomacy', 'armament', 'status'];
export const commandIcons: Record<OrderKind, GameIconName> = {
  assart: 'assart', business: 'business', search: 'search', govern: 'govern',
  inspect: 'inspect', surrender: 'surrender', kill: 'kill', banish: 'banish',
  reward: 'reward', confiscate: 'confiscate', trade: 'trade', treat: 'treat',
  transport: 'transport', move: 'move', alienate: 'alienate', canvass: 'canvass',
  subvert: 'subvert', induce: 'induce', recon: 'recon', recruit: 'recruit',
  allocate: 'allocate', plunder: 'plunder', battle: 'battle',
};
export const cityStateIcons: GameIconName[] = ['govern', 'famine', 'drought', 'flood', 'riot'];
export const unitStateIcons: GameIconName[] = ['govern', 'confused', 'silence', 'rooted', 'skill', 'armament', 'stone', 'stealth', 'defeated'];
const metricIcons: Record<string, GameIconName> = {
  农业: 'farming', 商业: 'business', 民忠: 'devotion', 防灾: 'govern',
  人口: 'population', '人口 / 容量': 'population', 城市规模: 'domestic',
  预计月变化: 'growth', 人口收入系数: 'income', '征兵剩余 / 总额': 'recruit',
  出巡迁入剩余: 'inspect', 金钱: 'money', 粮食: 'farming', 粮草: 'farming',
  预备役: 'reserve', 状态: 'govern', 太守: 'officer', 武力: 'attack',
  智力: 'intellect', 兵力: 'reserve', 技力: 'energy', 体力: 'energy',
  经验: 'experience', 移动: 'move', 忠诚: 'devotion', 本部兵力: 'reserve',
  驻军兵力: 'reserve', 每月耗粮: 'farming', 本月可征: 'recruit',
};

export function GameIcon({ name, size = 20, className = '' }: {
  name: GameIconName; size?: number; className?: string;
}) {
  return <svg className={`baye-icon icon-${name} ${className}`} width={size} height={size}
    viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.55"
    strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
    {glyphs[name]}
  </svg>;
}

export function IconLabel({ label, state }: { label: string; state?: number }) {
  const icon = label === '状态' && state !== undefined ? cityStateIcons[state] : metricIcons[label];
  return <span className="baye-icon-label">{icon && <GameIcon name={icon} size={16}/>}<span>{label}</span></span>;
}

export function CityState({ state }: { state: number }) {
  return <span className={`baye-state-badge ${state ? 'is-danger' : 'is-peaceful'}`}>
    <GameIcon name={cityStateIcons[state] ?? 'govern'} size={16}/>
    {['正常', '饥荒', '旱灾', '水灾', '暴动'][state] ?? '未知'}
  </span>;
}
