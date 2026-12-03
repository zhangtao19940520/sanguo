// 一次性战斗演出验收沙盒：内存态夹具，不读写玩家存档。
// 用法：/tests/battle-fx-audit.html?case=attack|levelup|kill|enemy|flow|wait|shift|exp|defend
// 自动以真实鼠标/键盘事件驱动：点将 → A 攻击 → 点目标（enemy/defend 案例按 E 结束回合）。
import { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { BattleScreen } from "../src/baye/BattleScreen";
import { newGame, here } from "../src/baye/data";
import { startBattle, reachable, grid } from "../src/baye/battle";
import type { Battle, Order } from "../src/baye/types";
import "../src/index.css";
import "../src/baye/baye.css";

const kind = new URLSearchParams(window.location.search).get("case") ?? "attack";

function fixture(): Battle {
  const s = newGame("1", 1, 42),
    city = s.cities.find((c) => c.forceId === 1)!;
  city.money = 20000;
  city.food = 10000;
  city.devotion = 80;
  const dest = s.cities[city.neighbors[0]];
  dest.forceId = 0;
  const def = s.officers.find((p) => p.forceId === 0)!;
  def.cityId = dest.id;
  const o = here(s, city)[0];
  const order: Order = {
    kind: "battle",
    cityId: city.id,
    targetId: dest.id,
    officerId: o.id,
    officerIds: [o.id],
    food: 500,
    forceId: o.forceId!,
    slot: 170,
  };
  const b = startBattle(s, order);
  const u = b.units.find((x) => x.side === b.playerSide)!,
    t = b.units.find((x) => x.side !== b.playerSide)!;
  if (kind === "defend") {
    /* 单守将据城：玩家步兵贴城，守将步兵在城格（阵型首将），结束回合看守方行动 */
    const idx = grid(b).flat().indexOf(3);
    u.type = 0;
    t.type = 0;
    t.iq = 0; /* 迫使守方 AI 走普攻而非计谋 */
    u.arms = u.initialArms = 3000; /* 撑住守将一击，避免退场演出拉长窗口 */
    u.x = (idx % 32) + 1;
    u.y = Math.floor(idx / 32);
    return b;
  }
  u.type = 1;
  t.type = 1;
  u.x = 10;
  u.y = 10;
  t.x = 11;
  t.y = 10;
  if (kind === "levelup") u.experience = 99;
  if (kind === "kill") t.arms = 1;
  return b;
}

function Harness() {
  const [b, setB] = useState(fixture);
  const [commits, setCommits] = useState(0);
  const [err, setErr] = useState("");
  useEffect(() => {
    document.title = `commits:${commits} day:${b.day} err:${err || "无"}`;
  }, [commits, b, err]);
  useEffect(() => {
    const canvas = () => document.querySelector("canvas")!;
    const clickCell = (x: number, y: number) => {
      const c = canvas(),
        r = c.getBoundingClientRect();
      c.dispatchEvent(
        new MouseEvent("click", {
          bubbles: true,
          button: 0,
          clientX: r.left + ((x + 0.5) / 32) * r.width,
          clientY: r.top + ((y + 0.5) / 32) * r.height,
        })
      );
    };
    const key = (k: string) =>
      window.dispatchEvent(new KeyboardEvent("keydown", { key: k, bubbles: true }));
    const timers: number[] = [];
    const at = (ms: number, fn: () => void) =>
      timers.push(window.setTimeout(fn, ms));
    if (kind === "terrain") {
      // 地形悬浮验收保持初始局面，由浏览器探针驱动鼠标。
    } else if (kind === "enemy" || kind === "defend") {
      at(1000, () => key("e"));
    } else if (kind === "flow") {
      at(400, () => clickCell(10, 10));
      at(700, () => {
        const cap = document.querySelector(".baye-board-caption")?.textContent ?? "";
        console.log(cap.includes("左键落点行军") ? "MOVE_MODE_OK" : "MOVE_MODE_FAIL");
      });
      at(900, () => {
        const u = b.units.find((x) => x.side === b.playerSide)!;
        const key0 = [...reachable(b, u).keys()].find((k) => k !== `${u.x},${u.y}`)!;
        const [x, y] = key0.split(",").map(Number);
        clickCell(x, y);
      });
      at(1500, () =>
        console.log(
          document.querySelector(".baye-unit-command-menu")
            ? "FLOW_MENU_OK"
            : "FLOW_MENU_FAIL"
        )
      );
    } else if (kind === "wait") {
      at(400, () => clickCell(10, 10));
      at(900, () => {
        const btn = [...document.querySelectorAll("button")].find((x) =>
          x.textContent?.startsWith("待机")
        );
        console.log(btn ? "WAIT_BTN_OK" : "WAIT_BTN_FAIL");
        btn?.click();
      });
      at(1500, () =>
        console.log(
          document.body.innerText.includes("今日已行动")
            ? "WAIT_OK"
            : "WAIT_FAIL"
        )
      );
    } else if (kind === "shift") {
      const top = () =>
        document.querySelector("canvas")!.getBoundingClientRect().top;
      const capH = () =>
        (document.querySelector(".baye-board-caption") as HTMLElement)
          .offsetHeight;
      let t0 = 0;
      at(400, () => {
        t0 = top();
        console.log(`CAPTION_H0 ${capH()}`);
        clickCell(10, 10);
      });
      at(700, () => {
        const d = Math.abs(top() - t0);
        console.log(d < 0.5 ? "SHIFT_SELECT_OK" : `SHIFT_SELECT_FAIL ${d}`);
        console.log(`CAPTION_H1 ${capH()}`);
        key("Escape");
      });
      at(1000, () => {
        const d = Math.abs(top() - t0);
        console.log(d < 0.5 ? "SHIFT_MENU_OK" : `SHIFT_MENU_FAIL ${d}`);
        console.log(
          document.querySelector(".baye-unit-command-menu")
            ? "SHIFT_MENU_OPEN_OK"
            : "SHIFT_MENU_OPEN_FAIL"
        );
        key("Escape");
      });
      at(1300, () => {
        const d = Math.abs(top() - t0);
        console.log(d < 0.5 ? "SHIFT_CLOSE_OK" : `SHIFT_CLOSE_FAIL ${d}`);
        console.log(`CAPTION_H2 ${capH()}`);
      });
    } else {
      at(400, () => clickCell(10, 10));
      at(700, () => key("a"));
      at(1000, () => clickCell(11, 10));
    }
    return () => timers.forEach(clearTimeout);
  }, []);
  return (
    <BattleScreen
      battle={b}
      onCommit={(next) => {
        setCommits((n) => n + 1);
        console.log(
          `COMMIT#${commits + 1} day=${next.day} arms=${next.units
            .map((u) => u.arms)
            .join(",")}`
        );
        if (kind === "defend") {
          const idx = grid(next).flat().indexOf(3);
          const d = next.units.find((x) => x.side !== next.playerSide)!;
          console.log(
            d.x === idx % 32 && d.y === Math.floor(idx / 32)
              ? "DEFEND_STAY_OK"
              : `DEFEND_STAY_FAIL ${d.x},${d.y}`
          );
        }
        setB(next);
      }}
      onError={(m) => {
        console.log(`ERROR_TOAST ${m}`);
        setErr(m);
      }}
      onFinish={() => console.log("FINISH")}
    />
  );
}
createRoot(document.getElementById("root")!).render(<Harness />);
