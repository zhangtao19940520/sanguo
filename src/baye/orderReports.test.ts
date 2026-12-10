import { describe, expect, it } from "vitest";
import { newGame, here } from "./data";
import { execute } from "./strategy";
import { endMonth } from "./turn";
import {
  surrenderJoinLine,
  searchJoinLines,
  searchRefuseLines,
} from "./officerLines";
import type { Game, Order, OrderKind, OrderReport } from "./types";

const lineTexts = new Set<string>([
  surrenderJoinLine,
  ...searchJoinLines,
  ...searchRefuseLines,
]);

function fixture(seed = 42) {
  const s = newGame("1", 1, seed),
    city = s.cities.find((c) => c.forceId === s.playerForceId)!;
  city.money = 20000;
  city.food = 5000;
  return { s, city, people: here(s, city, true) };
}
function order(
  s: Game,
  cityId: number,
  officerId: number,
  kind: OrderKind,
  extra: Partial<Order> = {}
): Order {
  return { kind, cityId, officerId, forceId: s.playerForceId, slot: 0, ...extra };
}
function run(s: Game, c: Order): OrderReport[] {
  const reports: OrderReport[] = [];
  execute(s, c, reports);
  return reports;
}
/* 遍历种子直到出现指定 tone 的回报，返回该次状态与回报。 */
function findOutcome(
  kind: OrderKind,
  want: OrderReport["tone"],
  setup: (s: Game, cityId: number, officerId: number) => Partial<Order>,
  match?: (text: string) => boolean
) {
  for (let seed = 0; seed < 400; seed++) {
    const { s, city, people } = fixture(seed);
    const extra = setup(s, city.id, people[0].id);
    const reports = run(s, order(s, city.id, people[0].id, kind, extra));
    if (
      reports.length === 1 &&
      reports[0].tone === want &&
      (!match || match(reports[0].text))
    )
      return { s, report: reports[0] };
  }
  throw new Error(`no seed produced ${kind}/${want}`);
}
describe("month-end order reports", () => {
  it("collecting reports leaves state, logs and RNG identical", () => {
    const { s, city, people } = fixture();
    // 隔离电脑主动出征，专门验证玩家指令回报。
    for (const officer of s.officers)
      if (officer.forceId !== s.playerForceId) officer.acted = true;
    const kinds: OrderKind[] = ["search", "search", "plunder", "move"];
    kinds.forEach((kind, i) =>
      s.orders.push(
        order(s, city.id, people[i].id, kind, {
          slot: i,
          targetId: city.neighbors[0],
        })
      )
    );
    const control = structuredClone(s);
    const reports: OrderReport[] = [];
    const a = endMonth(s, reports);
    const b = endMonth(control);
    expect(JSON.stringify(a)).toEqual(JSON.stringify(b));
    /* 台词回报为纯表现层追加：机械回报序列仍与指令一一对应。 */
    const mechanical = reports.filter((r) => !lineTexts.has(r.text));
    expect(mechanical).toHaveLength(kinds.length);
    expect(mechanical.map((r) => r.kind)).toEqual(kinds);
    for (const r of reports) {
      expect(r.cityId).toBe(city.id);
      expect(r.cityName).toBe(city.name);
      expect(r.text).toBeTruthy();
    }
  });
  it("report text is identical to the monthly log entry", () => {
    const { s, report } = findOutcome("plunder", "info", () => ({}));
    expect(report.text).toContain("掠夺");
    expect(s.logs.at(-1)!.text).toBe(report.text);
  });
  it("search yields money/food gain or nothing, never a fake discovery", () => {
    const gain = findOutcome("search", "good", () => ({}), (t) =>
      t.includes("获得")
    );
    expect(gain.s.logs.at(-1)!.text).toBe(gain.report.text);
    const none = findOutcome("search", "info", () => ({}), (t) =>
      t.includes("未有发现")
    );
    expect(none.report.text).toContain("未有发现");
  });
  it("search discovery reports the find, then the officer's own join line", () => {
    for (let seed = 0; seed < 400; seed++) {
      const { s, city, people } = fixture(seed);
      const actor = s.officers.find((o) => o.id === people[0].id)!;
      actor.iq = 150;
      const free = s.officers.find((o) => o.status === "free")!;
      free.cityId = city.id;
      free.bole = actor.id;
      /* 移开其余在野武将，保证必得 planted 者，便于断言说话人。 */
      for (const o of s.officers)
        if (o.status === "free" && o.id !== free.id)
          o.cityId = (city.id + 1) % s.cities.length;
      const reports = run(s, order(s, city.id, actor.id, "search"));
      if (reports.length === 2 && reports[0].text.includes("搜索得将")) {
        expect(reports[0].officerId).toBe(actor.id);
        expect(reports[0].tone).toBe("good");
        expect(s.logs.at(-1)!.text).toBe(reports[0].text);
        expect(reports[1].officerId).toBe(free.id);
        expect(reports[1].officerName).toBe(free.name);
        expect(reports[1].tone).toBe("good");
        expect(searchJoinLines).toContain(reports[1].text);
        /* 台词纯表现层：不写日志。 */
        expect(s.logs.some((l) => l.text === reports[1].text)).toBe(false);
        return;
      }
    }
    throw new Error("no seed produced search discovery");
  });
  it("search visit-but-refused reports the visit and the officer's refusal line", () => {
    for (let seed = 0; seed < 400; seed++) {
      const { s, city, people } = fixture(seed);
      const actor = s.officers.find((o) => o.id === people[0].id)!;
      /* iq=55 使「过 150 发现门」与「110 门被拒」同时大概率成立。 */
      actor.iq = 55;
      const free = s.officers.find((o) => o.status === "free")!;
      free.cityId = city.id;
      free.bole = null;
      for (const o of s.officers)
        if (o.status === "free" && o.id !== free.id)
          o.cityId = (city.id + 1) % s.cities.length;
      const reports = run(s, order(s, city.id, actor.id, "search"));
      if (reports.length === 2 && reports[0].text.includes("访到")) {
        expect(reports[0].tone).toBe("info");
        expect(reports[0].text).toContain(free.name);
        expect(s.logs.at(-1)!.text).toBe(reports[0].text);
        expect(reports[1].officerId).toBe(free.id);
        expect(reports[1].tone).toBe("bad");
        expect(searchRefuseLines).toContain(reports[1].text);
        expect(free.status).toBe("free");
        expect(s.logs.some((l) => l.text === reports[1].text)).toBe(false);
        return;
      }
    }
    throw new Error("no seed produced search refusal");
  });
  it("transport reports success and total loss", () => {
    const setup = (s: Game, cityId: number) => {
      const dest = s.cities[s.cities[cityId].neighbors[0]];
      dest.forceId = s.playerForceId;
      return { targetId: dest.id, food: 100, money: 100, arms: 0 };
    };
    const ok = findOutcome("transport", "good", setup, (t) =>
      t.includes("输送成功")
    );
    expect(ok.report.text).toContain("输送成功");
    const bad = findOutcome("transport", "bad", setup, (t) =>
      t.includes("输送失败，物资全损")
    );
    expect(bad.s.logs.at(-1)!.text).toBe(bad.report.text);
  });
  it("move reports arrival or forced return", () => {
    const arrive = findOutcome(
      "move",
      "good",
      (s, cityId) => {
        const dest = s.cities[s.cities[cityId].neighbors[0]];
        dest.forceId = null;
        return { targetId: dest.id };
      },
      (t) => t.includes("已抵达")
    );
    expect(arrive.report.text).toContain("已抵达");
    const back = findOutcome(
      "move",
      "bad",
      (s, cityId) => ({ targetId: s.cities[cityId].neighbors[0] }),
      (t) => t.includes("移动失败")
    );
    expect(back.report.text).toContain("已返回");
  });
  it("surrender reports acceptance plus the captive's own line, and refusal", () => {
    const setup = (s: Game, cityId: number, officerId: number) => {
      s.officers.find((o) => o.id === officerId)!.iq = 150;
      const captive = s.officers.find(
        (o) => o.forceId !== s.playerForceId && o.status === "active"
      )!;
      captive.status = "captive";
      captive.cityId = cityId;
      captive.devotion = 30;
      captive.iq = 40;
      return { targetId: captive.id };
    };
    let accepted = false;
    for (let seed = 0; seed < 400 && !accepted; seed++) {
      const { s, city, people } = fixture(seed);
      const extra = setup(s, city.id, people[0].id);
      const captive = s.officers.find((o) => o.id === extra.targetId)!;
      const reports = run(
        s,
        order(s, city.id, people[0].id, "surrender", extra)
      );
      if (reports.length === 2 && reports[0].text.includes("接受招降")) {
        expect(reports[0].tone).toBe("good");
        expect(reports[1].officerId).toBe(captive.id);
        expect(reports[1].officerName).toBe(captive.name);
        expect(reports[1].text).toBe(surrenderJoinLine);
        expect(reports[1].tone).toBe("good");
        expect(s.logs.some((l) => l.text === surrenderJoinLine)).toBe(false);
        accepted = true;
      }
    }
    expect(accepted).toBe(true);
    const bad = findOutcome("surrender", "bad", setup);
    expect(bad.report.text).toMatch(/拒降|未成功/);
  });
  it("surrender attempts stack devotion reduction in order", () => {
    const { s, city, people } = fixture();
    const captive = s.officers.find(
      (o) => o.forceId !== s.playerForceId && o.status === "active"
    )!;
    captive.status = "captive";
    captive.cityId = city.id;
    captive.devotion = 70;
    captive.iq = 40;
    captive.character = 0;
    const actors = people.slice(0, 2);
    actors.forEach((o) => (o.iq = 150));
    const reports: OrderReport[] = [];
    actors.forEach((o, i) =>
      execute(
        s,
        order(s, city.id, o.id, "surrender", {
          slot: i,
          targetId: captive.id,
        }),
        reports
      )
    );
    expect(reports.map((r) => r.tone)).toEqual(["bad", "bad"]);
    expect(reports[0].text).toContain("拒降，忠诚降至63");
    expect(reports[1].text).toContain("拒降，忠诚降至57");
    expect(s.officers.find((o) => o.id === captive.id)!.devotion).toBe(57);
  });
  it("later surrender orders cancel once the captive has joined", () => {
    const { s, city, people } = fixture();
    const captive = s.officers.find(
      (o) => o.forceId !== s.playerForceId && o.status === "active"
    )!;
    captive.status = "captive";
    captive.cityId = city.id;
    captive.devotion = 1;
    captive.iq = 40;
    captive.character = 0;
    const actors = people.slice(0, 2);
    actors.forEach((o) => (o.iq = 150));
    const reports: OrderReport[] = [];
    actors.forEach((o, i) =>
      execute(
        s,
        order(s, city.id, o.id, "surrender", {
          slot: i,
          targetId: captive.id,
        }),
        reports
      )
    );
    expect(reports).toHaveLength(3);
    expect(reports[0].tone).toBe("good");
    expect(reports[0].text).toContain("接受招降");
    expect(reports[1].tone).toBe("good");
    expect(reports[1].officerId).toBe(captive.id);
    expect(reports[1].text).toBe(surrenderJoinLine);
    expect(reports[2].tone).toBe("info");
    expect(reports[2].text).toContain("已归降");
    expect(reports[2].text).toContain("招降取消");
    const joined = s.officers.find((o) => o.id === captive.id)!;
    expect(joined.forceId).toBe(s.playerForceId);
    expect(joined.status).toBe("active");
    expect(s.logs.at(-1)!.text).toBe(reports[2].text);
  });
  it("alienate reports success and failure", () => {
    const setup = (s: Game, _cityId: number, officerId: number) => {
      s.officers.find((o) => o.id === officerId)!.iq = 150;
      const target = s.officers.find(
        (o) =>
          o.status === "active" &&
          o.forceId !== null &&
          o.forceId !== s.playerForceId &&
          o.id !== s.forces.find((f) => f.id === o.forceId)?.rulerId
      )!;
      target.devotion = 5;
      target.iq = 40;
      target.character = 0;
      return { targetId: target.id };
    };
    const ok = findOutcome("alienate", "good", setup, (t) =>
      t.includes("离间成功")
    );
    expect(ok.report.text).toContain("离间成功");
    const bad = findOutcome("alienate", "bad", setup, (t) =>
      t.includes("未成功")
    );
    expect(bad.report.text).toContain("未成功");
  });
  it("does not collect AI orders or battle orders", () => {
    const { s, city, people } = fixture();
    const enemy = s.forces.find((f) => f.id !== s.playerForceId)!;
    const ai = order(s, city.id, people[0].id, "search");
    ai.forceId = enemy.id;
    expect(run(s, ai)).toHaveLength(0);
    const battle = order(s, city.id, people[0].id, "battle", {
      targetId: city.neighbors[0],
      food: 100,
    });
    expect(run(s, battle)).toHaveLength(0);
  });
  it("reports cancellation when the executor left the force", () => {
    const { s, city, people } = fixture();
    people[0].status = "captive";
    const reports = run(s, order(s, city.id, people[0].id, "search"));
    expect(reports).toHaveLength(1);
    expect(reports[0].tone).toBe("bad");
    expect(reports[0].text).toContain("取消");
    expect(s.logs.at(-1)!.text).toBe(reports[0].text);
  });
});
