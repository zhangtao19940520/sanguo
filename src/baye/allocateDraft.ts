import { capacity } from "./data";
import type { City, Command, Officer } from "./types";

/* 分配兵力草稿纯函数：引擎零改动，提交复用 applyCommand(allocate)。
   池＝预备役＋本部兵力合计；行上限排除本行草稿，避免自挤占。 */
export const poolOf = (city: City, officers: Officer[]) =>
  city.reserve + officers.reduce((v, o) => v + o.arms, 0);

export function rowMax(
  o: Officer,
  pool: number,
  drafts: Record<number, number>
): number {
  const others = Object.entries(drafts).reduce(
    (v, [id, d]) => (+id === o.id ? v : v + d),
    0
  );
  return Math.max(0, Math.min(capacity(o), pool - others));
}

/* 自动分配：按列表顺序逐将填满带兵上限，受总兵力池约束；结果填入草稿。 */
export function autoAllocate(
  officers: Officer[],
  pool: number
): Record<number, number> {
  const drafts: Record<number, number> = {};
  let left = pool;
  for (const o of officers) {
    const v = Math.min(capacity(o), left);
    drafts[o.id] = v;
    left -= v;
  }
  return drafts;
}

/* 仅差异生成命令；先减后增，保证每步通过引擎校验（预备役 0 亦可互腾）。 */
export function allocationCommands(
  officers: Officer[],
  drafts: Record<number, number>,
  cityId: number
): Command[] {
  const changed = officers.filter((o) => (drafts[o.id] ?? o.arms) !== o.arms);
  const dec = changed.filter((o) => (drafts[o.id] ?? o.arms) < o.arms);
  const inc = changed.filter((o) => (drafts[o.id] ?? o.arms) > o.arms);
  return [...dec, ...inc].map((o) => ({
    kind: "allocate" as const,
    cityId,
    officerId: o.id,
    amount: drafts[o.id],
  }));
}