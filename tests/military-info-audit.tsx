// 浏览器走查夹具：混合类别、月份、长消息和超过100条的记录；不接触玩家存档。
import React from 'react';
import { createRoot } from 'react-dom/client';
import App from '../src/baye/App';
import { newGame } from '../src/baye/data';
import '../src/index.css';

const memory = new Map<string, string>();
Object.defineProperty(window, 'localStorage', { value: {
  getItem: (key: string) => memory.get(key) ?? null,
  setItem: (key: string, value: string) => memory.set(key, String(value)),
  removeItem: (key: string) => memory.delete(key),
  clear: () => memory.clear(),
}});
const state = newGame('1', 1, 42);
state.month = 3;
state.logs = [
  ...Array.from({ length: 105 }, (_, index) => ({ year: 190, month: 1, text: `濮阳：第${index + 1}次内政记录，收税100，收粮200。` })),
  { year: 190, month: 2, text: '曹操军自濮阳出兵，进攻徐州（陶谦军据守）。' },
  { year: 190, month: 2, text: '张辽于晋阳登场。' },
  { year: 190, month: 3, text: '濮阳发生旱灾，请及时治理。' },
  { year: 190, month: 3, text: '濮阳人口：自然增长+800，出巡迁入+600，征兵转出−1000，灾害损失−0；净变化+400，现有64539 / 206902。人口变动已结算，请结合民忠、城池灾情与本月征兵安排评估后续发展。' },
];
createRoot(document.getElementById('root')!).render(<App initialGame={state} />);
