// Shared 24px paths for the skill menu (SVG) and legal-target badges (canvas).
// Silhouettes differ per skill; color reinforces fire, water, control and support.
export interface SkillSymbol { path: string; color: string }
const gold = '#f1d395', fire = '#ffb28c', water = '#a6dfed', control = '#d8b8ff', support = '#bce2ae';
export const skillSymbols: Record<number, SkillSymbol> = {
  1: { color: gold, path: 'M6 3v9a6 6 0 0 0 12 0V3h-4v8a2 2 0 0 1-4 0V3ZM6 7h4m4 0h4M3 21h18' }, // 践踏 · 马蹄
  2: { color: gold, path: 'M3 8h13l-4-5 9 9-9 9 4-5H3M2 12h8' }, // 冲锋
  3: { color: gold, path: 'M3 21 17 7m-5 0 9-4-4 9V7ZM4 13l7 7m-5-4-3 3M3 7l3-3m13 14 2-2' }, // 突击
  4: { color: gold, path: 'M5 21 16 10l-3-3 8-5-5 8M3 14l7 7M3 3l5 2-2 4m11 9 4 2-1-5' }, // 突袭
  5: { color: fire, path: 'M13 2c0 5 7 7 7 12a8 8 0 0 1-16 0c0-3 2-5 4-7l2 5c3-3 1-6 3-10ZM12 13c-4 4-4 7 0 8 4-1 4-4 0-8Z' }, // 火攻
  6: { color: gold, path: 'M6 6a3 3 0 1 0 0 6h12a3 3 0 0 0 0-6ZM6 6a3 3 0 0 1 0 6m0-3h1M4 16h16m-13 3 3 3m0-3 3 3m0-3 3 3M3 2l2 2m14-2-2 2' }, // 滚木
  7: { color: gold, path: 'M8 3h7l4 5-3 6H7L4 8ZM8 3l3 6 5 5M3 15l-1 6h6m13-6 1 6h-6M11 17v5m-3-3 3 3 3-3' }, // 落石
  8: { color: gold, path: 'M5 21 19 5l-5 1 5 5M3 13l8 8M3 5l3 1m4-5v4m11 10-3-1m1 7-3-2' }, // 奋战
  9: { color: gold, path: 'M4 2q18 10 0 20l7-10ZM2 12h20m-5-4 5 4-5 4' }, // 飞矢
  10: { color: gold, path: 'M4 2v17m-3-4 3 5 3-5M12 4v17m-3-4 3 5 3-5M20 2v17m-3-4 3 5 3-5' }, // 箭雨
  11: { color: fire, path: 'M3 21 15 9m-6 1 7-2-2 7M15 2c0 3-4 4-3 7 1 4 8 3 9-1 1-3-2-4-2-6l-2 4ZM3 15l6 6' }, // 火箭
  12: { color: water, path: 'M12 2v8m-4-4 4 4 4-4M2 14q3-4 5 0t5 0 5 0 5 0M2 20q3-4 5 0t5 0 5 0 5 0' }, // 水淹
  13: { color: water, path: 'M2 12h14l-3 7H6ZM8 3v9m1-8 5 6H9M18 8l4-2-1 5m-3 3 4 1m-5 4 3 3' }, // 撞击
  14: { color: control, path: 'M6 3h12v18H6ZM9 7h6m-6 4h6m-6 4h6M3 3l18 18' }, // 咒封
  15: { color: control, path: 'M7 11V7a5 5 0 0 1 10 0v4M4 11h16v11H4ZM12 15v3m-3 0h6' }, // 定身
  16: { color: control, path: 'M4 4h16v12h-8l-6 5v-5H4ZM8 8q0-3 4-3t4 3q0 3-4 3v2m0 1v1' }, // 流言
  17: { color: support, path: 'M8 3a3 3 0 1 0 0 6 3 3 0 0 0 0-6ZM2 21v-5a6 6 0 0 1 12 0v5m4-14v10m-5-5h10' }, // 援兵
  18: { color: fire, path: 'M6 4c2 4-4 6-4 10a6 6 0 0 0 12 0c0-4-4-4-4-9l-3 6ZM17 2c0 5-3 6-3 10a4 4 0 0 0 8 0c0-4-3-4-3-7l-2 3' }, // 烈火
  19: { color: water, path: 'M2 18c9 2 7-17 17-15 5 1 3 8-1 7 4-8-3-4-2 2 1 5 5 8 7 8M2 22h20M5 14l-2-3m1-7 3 2' }, // 海啸
  20: { color: support, path: 'M5 22V3h14v19M3 3h18M8 22V6h8v16M2 14h11m-4-4 4 4-4 4' }, // 奇门
  21: { color: support, path: 'M12 2 21 6v7c0 4-4 7-9 9-5-2-9-5-9-9V6ZM7 12h10m-7-4 4 8m0-8-4 8' }, // 遁甲
  22: { color: control, path: 'M4 13a4 4 0 0 1 1-8 6 6 0 0 1 11-1 5 5 0 0 1 3 9ZM12 12l-4 6h5l-2 5 7-8h-5l3-3' }, // 天变
  23: { color: control, path: 'M9 2h6l2 6H7ZM3 14h5l2 7H1Zm13 0h5l2 7h-9ZM7 10l-2 3m12-3 2 3M11 18h2' }, // 石阵
  24: { color: support, path: 'M2 5h20M3 7l3 14h12l3-14M7 18l2-5 3 5 3-5 2 5M6 2l3 2m9-2-3 2' }, // 陷阱
  25: { color: support, path: 'M9 17V5l12-3v13M9 9l12-3M9 17a3 3 0 1 1-6 0 3 3 0 0 1 6 0Zm12-2a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z' }, // 天籁
  26: { color: support, path: 'M4 3h5v7H4Zm11 9h5v7h-5ZM2 21h3m3 0h3m3 0h3m3 0h2M3 2l18 20' }, // 潜踪
  27: { color: gold, path: 'M12 2v6m-3-3 3 3 3-3M22 12h-6m3-3-3 3 3 3M12 22v-6m-3 3 3-3 3 3M2 12h6m-3-3 3 3-3 3M10 10h4v4h-4Z' }, // 围攻
  28: { color: support, path: 'M9 3h6v10l7 4v4H8l-3-5M2 6h5M1 10h5m-4 4h4M11 8h7l-3 4m-4 5h4' }, // 急行
  29: { color: support, path: 'M7 3a3 3 0 1 0 0 6 3 3 0 0 0 0-6ZM1 21v-5a6 6 0 0 1 12 0v5M16 3a3 3 0 0 1 0 6m-1 3h7m-3-3v6M15 21v-3h7v3' }, // 援军
  30: { color: control, path: 'M2 10s4-6 10-6 10 6 10 6-4 6-10 6S2 10 2 10ZM9 10a3 3 0 1 0 6 0 3 3 0 0 0-6 0ZM6 20h12m-9 3h6' }, // 谍报
};
const fallback: SkillSymbol = { color: control, path: 'M2 10a12 12 0 0 1 20 0L12 21ZM6 6l6 15M12 3v18M18 6l-6 15' };
export const skillSymbol = (id: number) => skillSymbols[id] ?? fallback;
