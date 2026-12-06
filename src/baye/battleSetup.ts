import { here } from "./data";
import type { Game } from "./types";

/** 按初始兵力估算完整30天口粮，留1粮余量；实际消耗随战损下降。 */
export function battleFoodRecommendation(troops: number, stock: number) {
  const dailyFood = Math.floor(Math.sqrt(Math.max(0, troops)) / 3);
  const requiredFood = troops > 0 ? dailyFood * 30 + 1 : 0;
  const food = Math.min(requiredFood, Math.max(0, stock));
  return { dailyFood, requiredFood, food, shortfall: requiredFood - food };
}

// Manual and automatic defense must use exactly the same selection checks.
export function validateDefenders(
  state: Game,
  cityId: number,
  ids: number[]
): string | null {
  if (!ids.length) return "请至少选择一名守将";
  if (ids.length > 10 || new Set(ids).size !== ids.length)
    return "每次防守需选择1至10名不同武将";
  const city = state.cities[cityId];
  if (!city || city.forceId !== state.playerForceId) return "当前不是己方守城";
  const available = here(state, city).filter((o) => o.arms > 0 && o.thew > 0);
  if (!ids.every((id) => available.some((o) => o.id === id)))
    return "守将必须在本城且有兵力和体力";
  return null;
}
