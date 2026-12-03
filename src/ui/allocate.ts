import type { Command, ID, Officer } from '../engine';
import { COMMAND_RATE } from '../engine';

/* 兵力分配纯逻辑（弹窗草稿模型共用）：
   - 最大兵力 = 统率 × COMMAND_RATE（引擎统御上限，与 allocate 校验一致）
   - 自动分配 = 按给定顺序逐将填满上限，受总兵力约束（与引擎 allocateAll 同语义）
   - 提交差异 = 先减后增：先把调低的武将释放回预备兵，再给调高的武将，保证每步合法 */

export const officerCap = (o: Pick<Officer, 'leadership'>): number => o.leadership * COMMAND_RATE;

export function autoAllocate(
  officers: Array<Pick<Officer, 'id' | 'leadership'>>,
  total: number,
): Record<ID, number> {
  const out: Record<ID, number> = {};
  let left = Math.max(0, total);
  for (const o of officers) {
    const v = Math.min(officerCap(o), left);
    out[o.id] = v;
    left -= v;
  }
  return out;
}

export function allocationCommands(
  officers: Array<Pick<Officer, 'id' | 'troops'>>,
  drafts: Record<ID, number>,
): Command[] {
  const dec: Command[] = [];
  const inc: Command[] = [];
  for (const o of officers) {
    const cur = o.troops ?? 0;
    const next = drafts[o.id] ?? cur;
    if (next < cur) dec.push({ type: 'allocate', officerId: o.id, troops: next });
    else if (next > cur) inc.push({ type: 'allocate', officerId: o.id, troops: next });
  }
  return [...dec, ...inc];
}

/* 行输入上限：统御上限 与「总兵力 − 其他行草稿合计」取小（排除本行，避免自己挤占自己） */
export function rowMax(
  o: Pick<Officer, 'id' | 'leadership'>,
  total: number,
  assignedDraft: number,
  ownDraft: number,
): number {
  return Math.max(0, Math.min(officerCap(o), total - (assignedDraft - ownDraft)));
}
