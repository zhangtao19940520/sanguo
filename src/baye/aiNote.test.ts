import { describe, expect, it } from "vitest";
import { newGame } from "./data";
import { aiNoteRulers } from "./turn";
import type { Game } from "./types";

/* 月末「XX 策略中……」提示名单：对照原版 GetEnemyKing——
   按城池扫描顺序收集持城非玩家势力，去重，取君主本名。 */
function expected(s: Game): string[] {
  const seen = new Set<number>(),
    out: string[] = [];
  for (const c of s.cities) {
    if (c.forceId === null || c.forceId === s.playerForceId) continue;
    if (seen.has(c.forceId)) continue;
    seen.add(c.forceId);
    const f = s.forces.find((x) => x.id === c.forceId)!;
    out.push(s.officers.find((o) => o.id === f.rulerId)!.name);
  }
  return out;
}
describe("月末电脑策略提示名单", () => {
  it("按城池顺序列出去重后的非玩家君主本名", () => {
    const s = newGame("1", 1, 42);
    const names = aiNoteRulers(s);
    expect(names).toEqual(expected(s));
    expect(names.length).toBeGreaterThan(3);
    expect(new Set(names).size).toBe(names.length);
    expect(names).not.toContain(
      s.officers.find(
        (o) => o.id === s.forces.find((f) => f.id === s.playerForceId)!.rulerId
      )!.name
    );
    for (const n of names) expect(n.endsWith("军")).toBe(false);
  });
  it("首个提示对应扫描到的第一座非玩家城", () => {
    const s = newGame("2", 3, 7);
    const first = s.cities.find(
      (c) => c.forceId !== null && c.forceId !== s.playerForceId
    )!;
    const f = s.forces.find((x) => x.id === first.forceId)!;
    expect(aiNoteRulers(s)[0]).toBe(
      s.officers.find((o) => o.id === f.rulerId)!.name
    );
  });
  it("失去全部城池的势力不再提示", () => {
    const s = newGame("1", 1, 42);
    const victim = aiNoteRulers(s)[0];
    const f = s.forces.find(
      (x) =>
        x.id !== s.playerForceId &&
        s.officers.find((o) => o.id === x.rulerId)!.name === victim
    )!;
    for (const c of s.cities) if (c.forceId === f.id) c.forceId = null;
    expect(aiNoteRulers(s)).not.toContain(victim);
  });
  it("只剩玩家与空城时名单为空", () => {
    const s = newGame("1", 1, 42);
    for (const c of s.cities)
      c.forceId = c.forceId === s.playerForceId ? s.playerForceId : null;
    expect(aiNoteRulers(s)).toEqual([]);
  });
  it("纯读取：不改状态、不耗 RNG", () => {
    const s = newGame("3", 2, 99);
    const before = structuredClone(s);
    aiNoteRulers(s);
    expect(s).toEqual(before);
  });
});