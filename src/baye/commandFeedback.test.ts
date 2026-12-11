import { describe, expect, it } from "vitest";
import { newGame, here } from "./data";
import { execute, applyCommand } from "./strategy";
import { applyCommands } from "./commandBatch";
import {
  commandEffect,
  commandReceipt,
  developmentEstimate,
} from "./commandFeedback";
import type { Command } from "./types";
import { confiscateLines, rewardLines, rulerConfiscateLines, rulerRewardLines } from "./officerLines";
import { ruler } from "./data";
function fixture() {
  const s = newGame("1", 1, 42),
    city = s.cities.find((c) => c.forceId === 1)!;
  city.money = 20000;
  city.farming = 100;
  city.farmingLimit = 1000;
  city.food = 1000;
  return { s, city, people: here(s, city, true) };
}
describe("command result feedback", () => {
  it("gives the recipient an appropriate stable line without changing game state", () => {
    const { s, city, people } = fixture();
    const general = people.find((o) => o.id !== ruler(s, o.forceId)?.rulerId)!;
    const sovereign = people.find((o) => o.id === ruler(s, o.forceId)?.rulerId)!;
    const snapshot = JSON.stringify(s);
    for (const [officer, kind, lines] of [
      [general, "reward", rewardLines],
      [general, "confiscate", confiscateLines],
      [sovereign, "reward", rulerRewardLines],
      [sovereign, "confiscate", rulerConfiscateLines],
    ] as const) {
      const effect = commandEffect(s, s, { kind, cityId: city.id, officerId: officer.id });
      expect(effect.name).toBe(officer.name);
      expect(lines).toContain(effect.line);
      expect(lines.length).toBeGreaterThan(1);
    }
    expect(JSON.stringify(s)).toBe(snapshot);
  });
  it("reports actual capped gain rather than the formula gain", () => {
    const { s, city, people } = fixture();
    city.farming = 999;
    const c: Command = {
      kind: "assart",
      cityId: city.id,
      officerId: people[0].id,
    };
    const r = applyCommand(s, c),
      receipt = commandReceipt(s, r.state, [c], [commandEffect(s, r.state, c)]);
    expect(receipt.deferred).toBe(false);
    expect(receipt.metrics.find((m) => m.label === "农业")).toEqual({
      label: "农业",
      before: 999,
      after: 1000,
      limit: 1000,
    });
    expect(receipt.effects[0].details).toContain("农业 +1");
  });
  it("shows each executed officer and explains skipped officers at the limit", () => {
    const { s, city, people } = fixture();
    city.farming = 999;
    const commands = people.slice(0, 2).map((o) => ({
      kind: "assart" as const,
      cityId: city.id,
      officerId: o.id,
    }));
    const result = applyCommands(s, commands);
    const receipt = commandReceipt(
      s,
      result.state,
      result.executed,
      result.effects,
      result.skipped
    );
    expect(receipt.effects).toHaveLength(1);
    expect(receipt.skipped).toEqual([
      { name: people[1].name, error: "农业已达上限" },
    ]);
    expect(s.cities[city.id].farming).toBe(999);
  });
  it("distinguishes waiting for search results from immediate development", () => {
    const { s, city, people } = fixture();
    const c: Command = {
      kind: "search",
      cityId: city.id,
      officerId: people[0].id,
    };
    const result = applyCommand(s, c),
      receipt = commandReceipt(
        s,
        result.state,
        [c],
        [commandEffect(s, result.state, c)]
      );
    expect(receipt.deferred).toBe(true);
    expect(receipt.note).toContain("月底执行");
    expect(receipt.effects[0].details).toContain("本月行动已占用");
  });
  it("shows actual trade money and food changes", () => {
    const { s, city, people } = fixture();
    const c: Command = {
      kind: "trade",
      cityId: city.id,
      officerId: people[0].id,
      amount: 20,
      sell: false,
    };
    const result = applyCommand(s, c),
      receipt = commandReceipt(
        s,
        result.state,
        [c],
        [commandEffect(s, result.state, c)]
      );
    expect(receipt.deferred).toBe(false);
    expect(receipt.metrics.find((m) => m.label === "粮草")?.after).toBe(1020);
    expect(receipt.metrics.find((m) => m.label === "金钱")?.after).toBe(19900);
  });
  it("explains allocation of reserve and officer arms", () => {
    const { s, city, people } = fixture();
    city.reserve = 1000;
    people[0].arms = 100;
    const c: Command = {
      kind: "allocate",
      cityId: city.id,
      officerId: people[0].id,
      amount: 200,
    };
    const result = applyCommand(s, c),
      effect = commandEffect(s, result.state, c);
    expect(effect.details).toContain("本部兵力 100 → 200");
    expect(effect.details).toContain("预备役 −100");
  });
  it("feedback generation does not change the random sequence or game state", () => {
    const { s, city, people } = fixture();
    const c: Command = {
      kind: "assart",
      cityId: city.id,
      officerId: people[0].id,
    };
    const result = applyCommand(s, c),
      snapshot = JSON.stringify(result.state);
    commandReceipt(s, result.state, [c], [commandEffect(s, result.state, c)]);
    expect(JSON.stringify(result.state)).toBe(snapshot);
  });
});

// Retain coverage for the monthly feedback added during the earlier full walkthrough.
describe("monthly result messages", () => {
  it("reports every search result including no discovery", () => {
    for (let seed = 1; seed <= 12; seed++) {
      const { s, city, people } = fixture();
      s.rngState = seed;
      const r = applyCommand(s, {
        kind: "search",
        cityId: city.id,
        officerId: people[0].id,
      });
      const count = r.state.logs.length;
      execute(r.state, r.state.orders[0]);
      expect(r.state.logs.length).toBeGreaterThan(count);
      expect(r.state.logs.at(-1)?.text).toMatch(/搜索|发现/);
    }
  });
  it("reports plunder proceeds", () => {
    const { s, city, people } = fixture();
    const r = applyCommand(s, {
      kind: "plunder",
      cityId: city.id,
      officerId: people[0].id,
    });
    execute(r.state, r.state.orders[0]);
    expect(r.state.logs.at(-1)?.text).toMatch(/掠夺：金.*粮/);
  });
  it("reports a cancelled order when the executor is unavailable", () => {
    const { s, city, people } = fixture();
    const r = applyCommand(s, {
      kind: "search",
      cityId: city.id,
      officerId: people[0].id,
    });
    r.state.officers.find((o) => o.id === people[0].id)!.status = "dead";
    execute(r.state, r.state.orders[0]);
    expect(r.state.logs.at(-1)?.text).toContain("取消");
  });
});

describe("live development estimates", () => {
  it("updates the possible range with the selected officers without revealing a random roll", () => {
    const { s, city, people } = fixture();
    people[0].iq = 90;
    expect(
      developmentEstimate(s, city.id, "assart", [
        { kind: "assart", cityId: city.id, officerId: people[0].id },
      ])
    ).toEqual({ label: "农业", before: 100, min: 163, max: 190 });
  });
  it("clips the estimate at the development limit", () => {
    const { s, city, people } = fixture();
    city.farming = 999;
    expect(
      developmentEstimate(s, city.id, "assart", [
        { kind: "assart", cityId: city.id, officerId: people[0].id },
      ])
    ).toMatchObject({ min: 1000, max: 1000 });
  });
  it("leaves the value unchanged when no officer is selected", () => {
    const { s, city } = fixture();
    expect(developmentEstimate(s, city.id, "assart", [])).toMatchObject({
      before: 100,
      min: 100,
      max: 100,
    });
  });
});

describe("unchanged officer effects", () => {
  it("explicitly reports full stamina after a banquet", () => {
    const { s, city, people } = fixture();
    people[0].thew = 100;
    const c: Command = {
      kind: "treat",
      cityId: city.id,
      officerId: people[0].id,
    };
    const r = applyCommand(s, c);
    expect(commandEffect(s, r.state, c).details).toContain(
      "体力 100 → 100（未变化）"
    );
  });
  it("explicitly reports an unchanged allocation", () => {
    const { s, city, people } = fixture();
    const c: Command = {
      kind: "allocate",
      cityId: city.id,
      officerId: people[0].id,
      amount: people[0].arms,
    };
    const r = applyCommand(s, c);
    expect(commandEffect(s, r.state, c).details).toContain(
      `本部兵力 ${people[0].arms} → ${people[0].arms}（未变化）`
    );
  });
});
