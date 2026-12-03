import { describe, expect, it } from "vitest";
import { seasonIndex } from "./SeasonTransition";

describe("换季月份", () => {
  it.each([
    [1, 3], [2, 3], [3, 0], [4, 0], [5, 0], [6, 1],
    [7, 1], [8, 1], [9, 2], [10, 2], [11, 2], [12, 3],
  ])("%i 月属于季节索引 %i（春夏秋冬）", (month, expected) => {
    expect(seasonIndex(month)).toBe(expected);
  });
  it("仅在进入三、六、九、十二月时换季，跨年不重复播放冬季", () => {
    const transitions = Array.from({ length: 12 }, (_, i) => i + 1)
      .filter(month => seasonIndex(month) !== seasonIndex(month === 1 ? 12 : month - 1));
    expect(transitions).toEqual([3, 6, 9, 12]);
  });
});
