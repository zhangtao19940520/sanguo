import { describe, expect, it } from "vitest";
import { newGame, here, capacity } from "./data";
import { applyCommand } from "./strategy";
import {
  poolOf,
  rowMax,
  autoAllocate,
  allocationCommands,
} from "./allocateDraft";

function fixture() {
  const s = newGame("1", 1, 42),
    city = s.cities.find((c) => c.forceId === s.playerForceId)!;
  const people = here(s, city);
  city.reserve = 300;
  people.forEach((o, i) => (o.arms = i === 0 ? 1000 : i === 1 ? 500 : 0));
  return { s, city, people };
}
describe("allocate drafts", () => {
  it("已下令武将仍可分兵，保留原指令和行动状态", () => {
    const { s, city, people } = fixture();
    city.money = 10000;
    const officer = people[0];
    officer.thew = 100;
    const ordered = applyCommand(s, {
      kind: "search", cityId: city.id, officerId: officer.id,
    });
    expect(ordered.error).toBeNull();
    const before = structuredClone(ordered.state);
    const result = applyCommand(ordered.state, {
      kind: "allocate", cityId: city.id, officerId: officer.id, amount: 1100,
    });
    expect(result.error).toBeNull();
    expect(result.state.officers.find(o => o.id === officer.id)).toMatchObject({
      arms: 1100, acted: true,
      thew: before.officers.find(o => o.id === officer.id)!.thew,
    });
    expect(result.state.cities[city.id].reserve).toBe(200);
    expect(result.state.cities[city.id].money).toBe(before.cities[city.id].money);
    expect(result.state.orders).toEqual(before.orders);
    expect(ordered.state).toEqual(before);
    expect(applyCommand(result.state, {
      kind: "search", cityId: city.id, officerId: officer.id,
    }).error).toBe("请选择本城待命武将");
  });
  it("已行动将领也可先减兵再给其他将领增兵", () => {
    const { s, city, people } = fixture();
    city.reserve = 0;
    people[0].acted = true;
    people[1].acted = true;
    const drafts = { [people[0].id]: 500, [people[1].id]: 1000 };
    let cur = s;
    for (const command of allocationCommands(people, drafts, city.id)) {
      const result = applyCommand(cur, command);
      expect(result.error).toBeNull();
      cur = result.state;
    }
    expect(cur.cities[city.id].reserve).toBe(0);
    expect(cur.officers.find(o => o.id === people[0].id)).toMatchObject({ arms: 500, acted: true });
    expect(cur.officers.find(o => o.id === people[1].id)).toMatchObject({ arms: 1000, acted: true });
  });
  it("pool is reserve plus assigned arms", () => {
    const { city, people } = fixture();
    expect(poolOf(city, people)).toBe(1800);
  });
  it("row max excludes own draft and clamps to capacity and pool", () => {
    const { city, people } = fixture();
    const pool = poolOf(city, people);
    const drafts = { [people[0].id]: 800, [people[1].id]: 500 };
    expect(rowMax(people[0], pool, drafts)).toBe(
      Math.min(capacity(people[0]), 1300)
    );
    expect(rowMax(people[1], pool, drafts)).toBe(
      Math.min(capacity(people[1]), 1000)
    );
    const squeezed = { [people[0].id]: 1800, [people[1].id]: 0 };
    expect(rowMax(people[1], pool, squeezed)).toBe(0);
  });
  it("auto allocate fills in list order under the pool", () => {
    const { city, people } = fixture();
    const pool = poolOf(city, people);
    const drafts = autoAllocate(people, pool);
    expect(drafts[people[0].id]).toBe(Math.min(capacity(people[0]), pool));
    const total = Object.values(drafts).reduce((a, b) => a + b, 0);
    expect(total).toBeLessThanOrEqual(pool);
    for (const o of people)
      expect(drafts[o.id]).toBeLessThanOrEqual(capacity(o));
  });
  it("commands contain only diffs, decreases before increases", () => {
    const { city, people } = fixture();
    const drafts = {
      [people[0].id]: 500,
      [people[1].id]: 900,
      [people[2].id]: people[2].arms,
    };
    const cmds = allocationCommands(people, drafts, city.id);
    expect(cmds.map((c) => c.officerId)).toEqual([
      people[0].id,
      people[1].id,
    ]);
    expect(cmds[0].amount).toBe(500);
    expect(cmds[1].amount).toBe(900);
    expect(
      allocationCommands(
        people,
        Object.fromEntries(people.map((o) => [o.id, o.arms])),
        city.id
      )
    ).toEqual([]);
  });
  it("zero reserve still allows swapping via decrease-first submit", () => {
    const { s, city, people } = fixture();
    city.reserve = 0;
    people[0].arms = 1000;
    people[1].arms = 0;
    people[1].level = 10;
    people[1].war = 90;
    people[1].iq = 90;
    const drafts = { [people[0].id]: 0, [people[1].id]: 1000 };
    let cur = s;
    for (const c of allocationCommands(people, drafts, city.id)) {
      const r = applyCommand(cur, c);
      expect(r.error).toBeNull();
      cur = r.state;
    }
    expect(cur.officers.find((o) => o.id === people[0].id)!.arms).toBe(0);
    expect(cur.officers.find((o) => o.id === people[1].id)!.arms).toBe(1000);
    expect(cur.cities[city.id].reserve).toBe(0);
  });
});
