// 一次性复现沙盒：内存态开局+两条内政令，供无头浏览器点击「结束月份」观察是否卡死。
import { createRoot } from "react-dom/client";
import App from "../src/baye/App";
import { newGame, here } from "../src/baye/data";
import type { Game, Order } from "../src/baye/types";
import "../src/index.css";
import "../src/baye/baye.css";

const s: Game = newGame("1", 1, 42);
const from = s.cities.find((c) => c.forceId === 1)!;
from.money = 20000;
from.food = 20000;
const people = here(s, from);
const orders: Order[] = [
  {
    kind: "assart",
    cityId: from.id,
    officerId: people[0].id,
    officerIds: [people[0].id],
    forceId: 1,
    slot: 10,
  },
  {
    kind: "business",
    cityId: from.id,
    officerId: people[1].id,
    officerIds: [people[1].id],
    forceId: 1,
    slot: 20,
  },
];
s.orders = orders;
createRoot(document.getElementById("root")!).render(<App initialGame={s} />);