// 招降多选走查沙盒：内存态开局，濮阳两俘虏（低忠必降/高忠拒降），供无头浏览器走查。
import { createRoot } from "react-dom/client";
import App from "../src/baye/App";
import { newGame, here, ruler } from "../src/baye/data";
import type { Game } from "../src/baye/types";
import "../src/index.css";
import "../src/baye/baye.css";

const s: Game = newGame("1", 1, 42);
const city = s.cities.find((c) => c.forceId === 1)!;
city.money = 20000;
city.food = 20000;
/* 执行者智力抬到95：对智力40俘虏的智力门恒过，首将必收编，便于验证后续「已归降取消」。 */
here(s, city).forEach((o) => {
  o.iq = Math.max(o.iq, 95);
});
const enemies = s.officers.filter(
  (o) =>
    o.status === "active" &&
    o.forceId !== null &&
    o.forceId !== 1 &&
    o.id !== ruler(s, o.forceId)?.rulerId
);
const low = enemies[0];
low.oldForceId = low.forceId;
low.forceId = null;
low.status = "captive";
low.cityId = city.id;
low.devotion = 1;
low.iq = 40;
low.character = 0;
const high = enemies.find((o) => o.id !== low.id)!;
high.oldForceId = high.forceId;
high.forceId = null;
high.status = "captive";
high.cityId = city.id;
high.devotion = 85;
high.iq = 70;
createRoot(document.getElementById("root")!).render(<App initialGame={s} />);