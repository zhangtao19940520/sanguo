import { INSPECT_DEVOTION_LIMIT } from "./population";
import type { City, Command, Game, Officer, OrderKind } from "./types";
import { armsNames, data, ruler } from "./data";
import { confiscateLines, pickLine, rewardLines, rulerConfiscateLines, rulerRewardLines } from "./officerLines";

export const deferredKinds: readonly OrderKind[] = [
  "search",
  "surrender",
  "transport",
  "move",
  "alienate",
  "canvass",
  "subvert",
  "induce",
  "plunder",
  "battle",
];
export const signed = (n: number) =>
  n > 0
    ? `+${n.toLocaleString()}`
    : n < 0
    ? `−${Math.abs(n).toLocaleString()}`
    : "无变化";
export interface EffectMetric {
  label: string;
  before: number;
  after: number;
  limit?: number;
}
export interface CommandEffect {
  name: string;
  details: string[];
  line?: string;
}
export interface CommandReceipt {
  kind: OrderKind;
  cityId: number;
  cityName: string;
  deferred: boolean;
  metrics: EffectMetric[];
  effects: CommandEffect[];
  skipped: { name: string; error: string }[];
  note: string;
}
const cityFields: [keyof City, string, (keyof City)?][] = [
  ["farming", "农业", "farmingLimit"],
  ["commerce", "商业", "commerceLimit"],
  ["devotion", "民忠"],
  ["avoid", "防灾"],
  ["population", "人口", "populationLimit"],
  ["reserve", "预备役"],
  ["money", "金钱"],
  ["food", "粮草"],
];
const primary: Partial<Record<OrderKind, keyof City>> = {
  assart: "farming",
  business: "commerce",
  govern: "avoid",
  inspect: "devotion",
  recruit: "reserve",
};
export function cityEffects(
  before: City,
  after: City,
  kind: OrderKind
): EffectMetric[] {
  return cityFields
    .filter(([key]) => before[key] !== after[key] || primary[kind] === key)
    .map(([key, label, limit]) => ({
      label,
      before: before[key] as number,
      after: after[key] as number,
      limit: limit
        ? (after[limit] as number)
        : ["devotion", "avoid"].includes(key)
        ? 100
        : undefined,
    }));
}
export function commandEffect(
  before: Game,
  after: Game,
  command: Command
): CommandEffect {
  const a = before.officers.find((o) => o.id === command.officerId)!;
  const b = after.officers.find((o) => o.id === command.officerId)!;
  const details = cityEffects(
    before.cities[command.cityId],
    after.cities[command.cityId],
    command.kind
  ).map((m) => `${m.label} ${signed(m.after - m.before)}`);
  const fields: [keyof Officer, string][] = [
    ["thew", "体力"],
    ["devotion", "忠诚"],
    ["arms", "本部兵力"],
    ["war", "武力"],
    ["iq", "智力"],
  ];
  if (command.kind === "treat") details.push(`宴请 ${command.amount ?? 1} 次`);
  for (const [key, label] of fields)
    if (
      a[key] !== b[key] ||
      (command.kind === "treat" && ["thew", "devotion"].includes(key)) ||
      (command.kind === "allocate" && key === "arms")
    )
      details.push(
        `${label} ${a[key]} → ${b[key]}${a[key] === b[key] ? "（未变化）" : ""}`
      );
  if (a.armsType !== b.armsType)
    details.push(`兵种 ${armsNames[a.armsType]} → ${armsNames[b.armsType]}`);
  if (command.goodsId)
    details.push(
      `${command.kind === "confiscate" ? "收回" : "赏赐"} ${
        data.goods.find((g) => g.id === command.goodsId)?.name ?? "道具"
      }`
    );
  if (command.kind === "kill") details.push("已处斩");
  if (command.kind === "banish") details.push("已离开本势力");
  if (command.kind === "govern")
    details.push(
      before.cities[command.cityId].state ? "灾害已清除" : "城池安定"
    );
  if (command.targetId !== undefined) {
    const target = ["move", "transport", "battle"].includes(command.kind)
      ? after.cities[command.targetId]?.name
      : after.officers.find((o) => o.id === command.targetId)?.name;
    if (target) details.push(`目标：${target}`);
  }
  if (command.kind === "battle")
    details.push(
      `出征 ${(command.officerIds ?? [command.officerId]).length} 将`
    );
  if (b.acted) details.push("本月行动已占用");
  const isRuler = a.id === ruler(before, a.forceId)?.rulerId;
  const lines = command.kind === "reward"
    ? (isRuler ? rulerRewardLines : rewardLines)
    : command.kind === "confiscate"
    ? (isRuler ? rulerConfiscateLines : confiscateLines)
    : undefined;
  return { name: a.name, details, ...(lines ? { line: pickLine(lines) } : {}) };
}
export function commandReceipt(
  before: Game,
  after: Game,
  commands: Command[],
  effects: CommandEffect[],
  skipped: { command: Command; error: string }[] = []
): CommandReceipt {
  const first = commands[0],
    deferred = deferredKinds.includes(first.kind);
  return {
    kind: first.kind,
    cityId: first.cityId,
    cityName: after.cities[first.cityId].name,
    deferred,
    metrics: cityEffects(
      before.cities[first.cityId],
      after.cities[first.cityId],
      first.kind
    ),
    effects,
    skipped: skipped.map((s) => ({
      name:
        before.officers.find((o) => o.id === s.command.officerId)?.name ??
        "武将",
      error: s.error,
    })),
    note: deferred
      ? "指令已入队，月底执行后在月度报告中查看结果。当前仅扣除下令所需资源，尚未结算任务收益。"
      : first.kind === 'recruit'
      ? "新兵已进入本城预备役，可另行分配。本城本月征兵机会已用完，下月恢复；执行武将本月行动已占用。"
      : [
          "assart",
          "business",
          "govern",
          "inspect",
          "recruit",
          "trade",
        ].includes(first.kind)
      ? "效果已立即生效；执行武将本月不能再下达其他占用行动的指令。"
      : "效果已立即生效。",
  };
}

export function developmentEstimate(
  state: Game,
  cityId: number,
  kind: OrderKind,
  commands: Command[]
) {
  if (!["assart", "business", "govern", "inspect"].includes(kind)) return null;
  const city = state.cities[cityId];
  const field = primary[kind]!;
  const before = city[field] as number;
  const limit =
    kind === "assart"
      ? city.farmingLimit
      : kind === "business"
      ? city.commerceLimit
      : 100;
  let min = 0,
    max = 0;
  for (const c of commands) {
    const o = state.officers.find((o) => o.id === c.officerId)!;
    if (kind === "assart" || kind === "business") {
      min += Math.floor(o.iq / 10) * 2 + Math.floor(o.iq / 2);
      max += Math.floor(o.iq / 10) * 5 + Math.floor(o.iq / 2);
    } else {
      min += kind === "inspect" ? 2 : 1;
      max += 4;
    }
  }
  if (kind === "inspect") {
    min = Math.min(min, INSPECT_DEVOTION_LIMIT);
    max = Math.min(max, INSPECT_DEVOTION_LIMIT);
  }
  return {
    label: cityFields.find(([key]) => key === field)![1],
    before,
    min: Math.min(limit, before + min),
    max: Math.min(limit, before + max),
  };
}
