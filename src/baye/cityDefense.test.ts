import { it, expect } from "vitest";
import { skillFixture } from "../../tests/audit-skills";
import { grid, defence, damage } from "./battle";
it("同一支步兵驻城防御为平原的1.5倍，普攻损兵更低", () => {
  const b = skillFixture(15).battle!,
    map = grid(b).flat();
  const position = (tile: number) => {
    const i = map.indexOf(tile);
    return { x: i % 32, y: Math.floor(i / 32) };
  };
  const defender = {
    ...b.units[1],
    type: 1,
    iq: 80,
    level: 10,
    ...position(1),
  };
  const attacker = {
    ...b.units[0],
    type: 1,
    war: 100,
    level: 10,
    arms: 1000,
    ...position(1),
  };
  const city = { ...defender, ...position(3) };
  expect(defence(b, defender)).toBe(1920);
  expect(defence(b, city)).toBe(2880);
  expect(damage(b, attacker, city)).toBeLessThan(damage(b, attacker, defender));
});
it("守方身份本身不提供城池加成，格子决定防御", () => {
  const b = skillFixture(15).battle!;
  const u = b.units[0];
  expect(defence(b, { ...u, side: 0 })).toBe(defence(b, { ...u, side: 1 }));
});
