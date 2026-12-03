import { data, newGame, here } from "../src/baye/data";
import { startBattle, skillError } from "../src/baye/battle";
import type { Game } from "../src/baye/types";
export function skillFixture(id: number): Game {
  const s = newGame("1", 1, 42),
    source = s.cities.find((c) => c.forceId === 1)!;
  const dest = s.cities[source.neighbors[0]];
  const order = {
    kind: "battle" as const,
    cityId: source.id,
    targetId: dest.id,
    officerId: 1,
    officerIds: here(s, source).map((o) => o.id),
    food: 60000,
    forceId: 1,
    slot: 170,
  };
  s.orders = [order];
  s.cursor = 1;
  s.phase = "battle";
  const b = startBattle(s, order);
  b.result = null;
  b.food = [60000, 60000];
  b.weather = 1;
  const caster = b.units.find((u) => u.side === 0)!;
  const target = b.units.find((u) => u.side === 1)!;
  const reserve = b.units.filter((u) => u.side === 1)[1];
  caster.specialty = id;
  caster.ruler = false;
  caster.mp = caster.maxMp = 255;
  caster.acted = false;
  caster.state = 0;
  caster.level = 20;
  caster.arms = 1200;
  caster.iq = 150;
  caster.hp = 100;
  target.side = data.skills.find((sk) => sk.id === id)!.ef.aim & 1 ? 0 : 1;
  target.ruler = false;
  target.arms = 700;
  target.hp = 100;
  target.state = 0;
  target.acted = false;
  target.type = 0;
  reserve.arms = 5000;
  reserve.state = 0;
  reserve.hp = 100;
  reserve.x = 31;
  reserve.y = 31;
  b.units = [caster, target, reserve];
  const sk = data.skills.find((sk) => sk.id === id)!;
  for (let map = 0; map < 7; map++) {
    b.mapId = map;
    for (let weather = 1; weather <= 5; weather++) {
      b.weather = weather;
      for (let y = 4; y < 28; y++)
        for (let x = 4; x < 28; x++) {
          if (data.maps[map].tile_grid[y][x] === 3) continue;
          caster.x = x;
          caster.y = y;
          if (
            skillError(b, caster, id) !== null &&
            skillError(b, caster, id) !== "请选择目标"
          )
            continue;
          if ([22, 30].includes(id)) {
            target.x = x + 1;
            target.y = y;
            s.battle = b;
            return s;
          }
          for (let ry = 0; ry < 9; ry++)
            for (let rx = 0; rx < 9; rx++)
              if (sk.range_9x9[ry][rx]) {
                const tx = x + rx - 4,
                  ty = y + ry - 4;
                if (tx === x && ty === y) {
                  if (target.side === 0 && !skillError(b, caster, id, caster)) {
                    b.units = [caster, reserve];
                    s.battle = b;
                    return s;
                  }
                  continue;
                }
                target.x = tx;
                target.y = ty;
                for (let type = 0; type < 6; type++) {
                  target.type = type;
                  if (!skillError(b, caster, id, target)) {
                    if (id === 27) {
                      caster.x = target.x - 1;
                      caster.y = target.y;
                    }
                    s.battle = b;
                    return s;
                  }
                }
              }
        }
    }
  }
  throw Error(`找不到合法计谋测试场景：${id}`);
}
