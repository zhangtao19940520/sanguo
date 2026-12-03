// 一次性城市规模验收沙盒：内存态剧本1全图 + 三档模型放大对比条。不读写玩家存档。
import { useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { WorldMap } from "../src/baye/WorldMap";
import { newGame } from "../src/baye/data";
import { drawCity, tierNames } from "../src/baye/art";
import "../src/index.css";
import "../src/baye/baye.css";

const s = newGame("1", 1, 42);
function Harness() {
  const [selected, setSelected] = useState<number | null>(null);
  const strip = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = strip.current!;
    const ctx = c.getContext("2d")!;
    ctx.setTransform(2, 0, 0, 2, 0, 0);
    ctx.clearRect(0, 0, 480, 130);
    ctx.fillStyle = "#12211d";
    ctx.fillRect(0, 0, 480, 130);
    const samples = [22969, 120000, 402696];
    for (let t = 0; t < 3; t++) {
      ctx.save();
      ctx.translate(80 + t * 160, 95);
      ctx.scale(1.6, 1.6);
      drawCity(ctx, 0, 0, "#c7a76f", t as 0 | 1 | 2);
      ctx.restore();
      ctx.fillStyle = "#d9cda8";
      ctx.font = 'bold 12px "Noto Serif SC", serif';
      ctx.textAlign = "center";
      ctx.fillText(
        `${tierNames[t]} · 人口示例 ${samples[t].toLocaleString()}`,
        80 + t * 160,
        122
      );
    }
  }, []);
  return (
    <div style={{ padding: 12, display: "flex", gap: 12, alignItems: "flex-start" }}>
      <div style={{ width: 700, height: 560 }}>
        <WorldMap
          state={s}
          selected={selected}
          onSelect={setSelected}
          onBlank={() => setSelected(null)}
        />
      </div>
      <canvas ref={strip} width={960} height={260} style={{ width: 480, height: 130 }} />
    </div>
  );
}
createRoot(document.getElementById("root")!).render(<Harness />);