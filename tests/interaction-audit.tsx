// Disposable UI fixtures. Storage is in memory; no player save is read or written.
import React, { useState } from "react";
import { createRoot } from "react-dom/client";
import App from "../src/baye/App";
import { data } from "../src/baye/data";
import { skillFixture } from "./audit-skills";
import { newGame, here, ruler } from "../src/baye/data";
import { startBattle } from "../src/baye/battle";
import type { Game, Order } from "../src/baye/types";
import "../src/index.css";
const memory = new Map<string, string>();
const backingStorage = window.localStorage;
const persistent = window.location.hash === "#persistent";
const auditPrefix = "sgby.interaction-audit.";
Object.defineProperty(window, "localStorage", {
  value: {
    getItem: (key: string) =>
      persistent
        ? backingStorage.getItem(auditPrefix + key)
        : memory.get(key) ?? null,
    setItem: (key: string, value: string) =>
      persistent
        ? backingStorage.setItem(auditPrefix + key, String(value))
        : memory.set(key, String(value)),
    removeItem: (key: string) =>
      persistent
        ? backingStorage.removeItem(auditPrefix + key)
        : memory.delete(key),
    clear: () => memory.clear(),
    key: (i: number) => [...memory.keys()][i] ?? null,
    get length() {
      return memory.size;
    },
  },
});
function fixture(kind: string): Game | null {
  if (kind === "菜单") return null;
  const s = newGame("1", 1, 42),
    from = s.cities.find((c) => c.forceId === 1)!;
  from.money = 20000;
  from.food = 20000;
  from.reserve = 5000;
  from.goods = [
    { id: 1, found: true },
    { id: 2, found: true },
  ];
  from.avoid = 40;
  from.state = 2;
  const people = here(s, from);
  people.forEach((o) => {
    o.arms = 1200;
    o.level = 20;
  });
  people[0].equip = [3];
  const ally = s.cities[from.neighbors.at(-1)!];
  if (ally) {
    const oldOwner = ally.forceId;
    const refuge = s.cities.find(
      (c) => c.id !== ally.id && c.forceId === oldOwner
    );
    if (refuge) here(s, ally).forEach((o) => (o.cityId = refuge.id));
    ally.forceId = 1;
    ally.satrapId = null;
  }
  const prisoner = s.officers.find(
    (o) =>
      o.forceId !== null &&
      o.forceId !== 1 &&
      o.id !== ruler(s, o.forceId)?.rulerId
  )!;
  prisoner.oldForceId = prisoner.forceId;
  prisoner.forceId = 1;
  prisoner.cityId = from.id;
  prisoner.status = "captive";
  prisoner.devotion = 25;
  if (kind === "兵力徽章") {
    /* 三档己方城：濮阳小/邺中/长安大（空城改隶，无武将冲突）；
       长安 6 位数兵力＋灾害红点，濮阳 5 位数。 */
    const big = s.cities.find((c) => c.id === 10)!;
    big.forceId = 1;
    big.satrapId = null;
    big.reserve = 123400;
    big.state = 2;
    from.reserve = 13400;
    from.state = 0;
    if (ally) ally.reserve = 56000;
  }
  if (kind === "接近上限") from.farming = from.farmingLimit - 1;
  if (kind === "部分资源") from.money = 50;
  if (kind === "资源不足") {
    from.money = 0;
    from.food = 0;
    from.reserve = 0;
    people[0].acted = true;
    people[1].thew = 0;
  }
  if (kind === "无武将")
    people.forEach((o) => {
      o.cityId = ally?.id ?? null;
    });
  if (kind === "继位") {
    s.phase = "succession";
    people[0].status = "dead";
    s.succession = people.slice(1).map((o) => o.id);
  }
  if (kind === "胜利") s.over = "win";
  if (kind === "灭亡") s.over = "lose";
  if (kind === "进攻战" || kind === "防守战" || kind === "交战中") {
    const defending = kind === "防守战";
    const enemyCity =
      s.cities[
        from.neighbors.find(
          (id) => s.cities[id].forceId !== null && s.cities[id].forceId !== 1
        )!
      ];
    const attackers = defending ? here(s, enemyCity) : people;
    const source = defending ? enemyCity : from,
      dest = defending ? from : enemyCity;
    const order: Order = {
      kind: "battle",
      cityId: source.id,
      targetId: dest.id,
      officerId: attackers[0].id,
      officerIds: attackers.map((o) => o.id),
      food: 10000,
      forceId: source.forceId!,
      slot: 170,
    };
    s.orders = [order];
    s.cursor = 1;
    s.phase = "battle";
    s.battle = startBattle(s, order);
    if (kind === "交战中") {
      const own = s.battle.units.filter((u) => u.side === 0),
        enemy = s.battle.units.filter((u) => u.side === 1);
      own.forEach((u, i) => {
        u.x = 10 + i;
        u.y = 10;
        u.state = 0;
        u.acted = false;
        u.type = 1;
        u.mp = u.maxMp = 200;
        u.specialty = 22;
      });
      enemy.forEach((u, i) => {
        u.x = 10 + i;
        u.y = 11;
        u.state = 0;
        u.acted = false;
      });
      s.battle.weather = 1;
    }
  }
  return s;
}
const kinds = [
  "菜单",
  "完整内政",
  "兵力徽章",
  "接近上限",
  "部分资源",
  "资源不足",
  "无武将",
  "进攻战",
  "防守战",
  "交战中",
  "继位",
  "胜利",
  "灭亡",
];
function Audit() {
  const [instance, setInstance] = useState({ key: 0, game: fixture("菜单") });
  const [skillId, setSkillId] = useState(1);
  return (
    <>
      <nav
        aria-label="走查测试场景"
        style={{
          height: 38,
          display: "flex",
          alignItems: "center",
          gap: 5,
          padding: "0 8px",
          background: "#16251e",
          overflowX: "auto",
        }}
      >
        <b style={{ whiteSpace: "nowrap" }}>操作走查 · 隔离存档</b>
        {kinds.map((kind) => (
          <button
            key={kind}
            onClick={() =>
              setInstance((v) => ({ key: v.key + 1, game: fixture(kind) }))
            }
          >
            {kind}
          </button>
        ))}
      </nav>
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: 10,
          height: 32,
          padding: "0 8px",
          background: "#21342a",
          fontSize: 12,
        }}
      >
        <label>
          计谋走查{" "}
          <select
            aria-label="计谋走查"
            value={skillId}
            onChange={(e) => {
              const id = +e.target.value;
              setSkillId(id);
              setInstance((v) => ({ key: v.key + 1, game: skillFixture(id) }));
            }}
          >
            {data.skills.map((sk) => (
              <option key={sk.id} value={sk.id}>
                {sk.id} · {sk.name}
              </option>
            ))}
          </select>
        </label>
        <a
          href="/tests/interaction-audit.html#persistent"
          onClick={() => {
            window.location.hash = "persistent";
            window.location.reload();
          }}
        >
          持久化测试（隔离档位）
        </a>
        <span>{persistent ? "独立前缀持久存储" : "临时内存存储"}</span>
        <button
          onClick={() =>
            setInstance((v) => ({
              key: v.key + 1,
              game: skillFixture(skillId),
            }))
          }
        >
          重置计谋场景
        </button>
        {instance.game?.battle && (
          <span>
            测试目标：(
            {
              instance.game.battle.units[
                instance.game.battle.units.length === 2 ? 0 : 1
              ].x
            }
            ,
            {
              instance.game.battle.units[
                instance.game.battle.units.length === 2 ? 0 : 1
              ].y
            }
            )
          </span>
        )}
      </div>
      <div style={{ height: "calc(100% - 70px)" }}>
        <App key={instance.key} initialGame={instance.game} />
      </div>
    </>
  );
}
createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <Audit />
  </React.StrictMode>
);
