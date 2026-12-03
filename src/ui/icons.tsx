import type { ReactElement } from 'react';

/* 城池状态栏线性图标（自绘，24 视图盒，stroke currentColor）：
   农业=新苗 商业=天平 治安=盾印 城防=门楼 兵力=战旗 金=铜钱 粮=麦穗 太守=冠服人像 */

const PATHS: Record<string, ReactElement> = {
  agriculture: (
    <>
      <path d="M12 21v-9" />
      <path d="M12 15c-3 0-5-2-5-5 3 0 5 2 5 5z" />
      <path d="M12 12c0-3 2-5 5-5 0 3-2 5-5 5z" />
    </>
  ),
  commerce: (
    <>
      <path d="M12 4v16M6 7h12" />
      <path d="M6 7l-2.5 5a3 3 0 0 0 5 0L6 7z" />
      <path d="M18 7l-2.5 5a3 3 0 0 0 5 0L18 7z" />
    </>
  ),
  security: (
    <>
      <path d="M12 3l7 3v5c0 4.5-3 7.5-7 9-4-1.5-7-4.5-7-9V6l7-3z" />
      <path d="M9 12l2 2 4-4" />
    </>
  ),
  defense: (
    <>
      <path d="M6 20V9l6-4 6 4v11" />
      <path d="M9.5 20v-5h5v5" />
    </>
  ),
  troops: (
    <>
      <path d="M7 21V4" />
      <path d="M7 5h10.5l-2.3 3.2L17.5 11H7" />
    </>
  ),
  gold: (
    <>
      <circle cx="12" cy="12" r="8" />
      <rect x="9" y="9" width="6" height="6" />
    </>
  ),
  food: (
    <>
      <path d="M12 21V7" />
      <path d="M8 10.5l4-3 4 3M8 14.5l4-3 4 3M8 18.5l4-3 4 3" />
    </>
  ),
  ruler: (
    <>
      <circle cx="12" cy="7" r="3" />
      <path d="M5 21c0-4 3-6.5 7-6.5S19 17 19 21" />
    </>
  ),
  /* ===== 指令图标 ===== */
  /* 搜索人才=放大镜 */
  search: (
    <>
      <circle cx="11" cy="11" r="6.5" />
      <path d="M15.6 15.6L20.5 20.5" />
    </>
  ),
  /* 征兵=人物+加号（募丁） */
  recruit: (
    <>
      <circle cx="9" cy="7" r="3" />
      <path d="M3 21c0-3.5 2.7-6 6-6 1.4 0 2.7.5 3.8 1.3" />
      <path d="M19 8v6M16 11h6" />
    </>
  ),
  /* 均分部曲=等分三线 */
  assign: (
    <>
      <path d="M4 6h16M4 12h16M4 18h16" />
      <path d="M9 4v4M14 10v4M7 16v4" />
    </>
  ),
  /* 移动=箭头 */
  move: (
    <>
      <path d="M4 12h14" />
      <path d="M12 5l7 7-7 7" />
    </>
  ),
  /* 出征=交叉双剑 */
  march: (
    <>
      <path d="M4.5 4.5l5 5M19.5 4.5l-5 5" />
      <path d="M4.5 19.5l5-5M19.5 19.5l-5-5" />
      <path d="M13.5 13.5l-3.5 3.5M10.5 13.5l3.5 3.5" />
    </>
  ),
  /* 登用=王冠（封官） */
  employ: (
    <>
      <path d="M5 17h14" />
      <path d="M5 17L4 8l5 3 3-6 3 6 5-3-1 9" />
    </>
  ),
  /* 释放=开锁 */
  release: (
    <>
      <rect x="5" y="11" width="14" height="9" rx="1.5" />
      <path d="M9 11V7a3 3 0 0 1 5.7-1.3" />
    </>
  ),
  /* 处斩=刑刀 */
  execute: (
    <>
      <path d="M6 18L16 8" />
      <path d="M15.5 5.5l3 3L16 11l-3-3z" />
      <path d="M8 13l3 3" />
    </>
  ),
};

export function CmdIcon({ k, size = 15 }: { k: string; size?: number }) {
  return (
    <svg
      className="cmd-icon"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {PATHS[k] ?? null}
    </svg>
  );
}

export function StatIcon({ k, size = 14 }: { k: string; size?: number }) {
  return (
    <svg
      className="stat-icon"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {PATHS[k] ?? null}
    </svg>
  );
}
