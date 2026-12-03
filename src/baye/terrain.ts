import { data, T } from "./data";

export const terrainDescriptions = [
  "开阔草地，适合大多数陆上兵种展开。",
  "平坦原野，便于陆上部队作战。",
  "崎岖山地，提供防御掩护；不同兵种的适应能力差异明显。",
  "林木密集，提供防御掩护，也会限制部分兵种发挥。",
  "村落建筑提供一定防御掩护。",
  "城池坚固，驻守部队享有额外防御优势。",
  "设防营寨，为驻守部队提供防御掩护。",
  "河流水域，水军擅长作战，多数陆上兵种攻防受限。",
];

/** 普攻结算使用的地形系数；以各兵种自身基础攻防为基准。 */
export function terrainCombatModifiers(type: number, terrain: number) {
  const attack = 1 / 2 ** (T.dFgtLandF[type * 8 + terrain] ?? 0);
  const terrainDefence = data.constants.terrainDefence[terrain] ?? 1;
  return { attack, defence: attack * terrainDefence, terrainDefence };
}

export function formatTerrainBonus(multiplier: number) {
  const percent = Math.round((multiplier - 1) * 10000) / 100;
  return `${percent > 0 ? "+" : ""}${percent}%`;
}
