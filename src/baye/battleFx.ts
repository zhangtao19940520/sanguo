/* 战斗演出层：原版彩色素材播放 + 伤害/升级飘字 + 矢量降级特效。
 * 纯表现层，不读取也不修改战斗数值。素材许可见 public/battle/fx/manifest.json。
 * 演出框内布局使用播放指令前两字节作为 130×64 框内 x/y（依据 020 步兵冲锋
 * x=3→45 的位移序列推断），越界钳制；其余未命名字段不使用。 */
import type { BattleEvent } from "./types";

type Manifest = {
  box: { w: number; h: number };
  resources: Record<
    string,
    {
      frames: string[];
      sequences: Record<string, number[]>;
      poses: Record<string, { x: number; y: number }[]>;
    }
  >;
};
export type FxPose = { frame: number; x: number; y: number };
export interface FxAssets {
  box: { w: number; h: number };
  images: Record<string, HTMLImageElement[]>;
  sequences: Record<string, Record<string, FxPose[]>>;
}

let loading: Promise<FxAssets> | null = null;
export function loadFx(): Promise<FxAssets> {
  if (!loading)
    loading = (async () => {
      const base = import.meta.env.BASE_URL || "/";
      const m: Manifest = await (
        await fetch(`${base}battle/fx/manifest.json`)
      ).json();
      const images: Record<string, HTMLImageElement[]> = {};
      const sequences: FxAssets["sequences"] = {};
      await Promise.all(
        Object.entries(m.resources).map(async ([res, r]) => {
          images[res] = await Promise.all(
            r.frames.map(
              (f) =>
                new Promise<HTMLImageElement>((ok, fail) => {
                  const img = new Image();
                  img.onload = () => ok(img);
                  img.onerror = () => fail(new Error(`fx ${f}`));
                  img.src = `${base}battle/fx/${f}`;
                })
            )
          );
          sequences[res] = {};
          for (const [name, idx] of Object.entries(r.sequences))
            sequences[res][name] = idx.map((frame, i) => ({
              frame,
              x: r.poses[name][i].x,
              y: r.poses[name][i].y,
            }));
        })
      );
      return { box: m.box, images, sequences };
    })().catch((err) => {
      loading = null;
      throw err;
    });
  return loading;
}

/* 普攻演出选择：目标在河流→资源025；否则攻击方兵种+19，按目标兵种取指令区间。 */
export function attackSeq(
  fx: FxAssets,
  ev: Extract<BattleEvent, { kind: "attack" }>
): { res: string; seq: FxPose[] } | null {
  const res = ev.targetLand === 7 ? "025" : String(19 + ev.actorType).padStart(3, "0");
  const key = ev.targetLand === 7 ? "water" : `vs${ev.targetType}`;
  const seq = fx.sequences[res]?.[key];
  return seq ? { res, seq } : null;
}

const STAGE = 3; /* 130×64 演出框放大 3 倍 = 390×192，居中于 768 战场 */

export function drawStage(
  ctx: CanvasRenderingContext2D,
  fx: FxAssets,
  res: string,
  seq: FxPose[],
  t: number,
  names?: [string, string],
  damage?: number
) {
  const w = fx.box.w * STAGE,
    h = fx.box.h * STAGE,
    x = (768 - w) / 2,
    y = (768 - h) / 2;
  ctx.save();
  ctx.fillStyle = "#12211d";
  ctx.strokeStyle = "#e6c46b";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 6);
  ctx.fill();
  ctx.stroke();
  ctx.strokeStyle = "#e6c46b44";
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.roundRect(x + 4, y + 4, w - 8, h - 8, 4);
  ctx.stroke();
  const i = Math.max(0, Math.min(seq.length - 1, Math.floor(t * seq.length)));
  const pose = seq[i];
  const img = fx.images[res][pose.frame];
  if (img) {
    const px = Math.max(0, Math.min(pose.x, fx.box.w - img.width));
    const py = Math.max(0, Math.min(pose.y, fx.box.h - img.height));
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(
      img,
      x + px * STAGE,
      y + py * STAGE,
      img.width * STAGE,
      img.height * STAGE
    );
    ctx.imageSmoothingEnabled = true;
  }
  if (names) {
    ctx.font = 'bold 13px "Noto Serif SC", serif';
    ctx.fillStyle = "#d9cda8";
    ctx.textAlign = "left";
    ctx.fillText(names[0], x + 10, y + h - 10);
    ctx.textAlign = "right";
    ctx.fillStyle = "#e39171";
    ctx.fillText(names[1], x + w - 10, y + h - 10);
    ctx.textAlign = "left";
  }
  if (damage !== undefined) {
    ctx.font = 'bold 24px "Noto Serif SC", serif';
    ctx.textAlign = 'right';
    ctx.lineWidth = 4;
    ctx.strokeStyle = '#12211d';
    ctx.fillStyle = '#ffd98a';
    const text = `−${damage}`;
    ctx.strokeText(text, x + w - 18, y + h - 38);
    ctx.fillText(text, x + w - 18, y + h - 38);
  }
  ctx.restore();
}

/* 原版「获得经验：N」居中短消息框（field.c:494 show_action_message，
   文本资源22 dFgtGetExp；show_short_message row=0xff 屏幕居中）。 */
export function drawExpMessage(
  ctx: CanvasRenderingContext2D,
  amount: number
) {
  const text = `获得经验：${amount}`;
  ctx.save();
  ctx.font = 'bold 16px "Noto Serif SC", serif';
  const w = Math.max(192, Math.ceil(ctx.measureText(text).width) + 56),
    h = 52,
    x = (768 - w) / 2,
    y = (768 - h) / 2;
  ctx.fillStyle = "#12211d";
  ctx.strokeStyle = "#e6c46b";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 6);
  ctx.fill();
  ctx.stroke();
  ctx.strokeStyle = "#e6c46b44";
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.roundRect(x + 3, y + 3, w - 6, h - 6, 4);
  ctx.stroke();
  ctx.fillStyle = "#f4df9e";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(text, 768 / 2, 768 / 2 + 1);
  ctx.restore();
}

/* 单位格上的特效帧（升级/退场），scale 倍放大居中于 (cx,cy)。 */
export function drawUnitFx(
  ctx: CanvasRenderingContext2D,
  fx: FxAssets,
  res: string,
  seqName: string,
  t: number,
  cx: number,
  cy: number,
  scale = 2
) {
  const seq = fx.sequences[res]?.[seqName];
  if (!seq) return;
  const i = Math.max(0, Math.min(seq.length - 1, Math.floor(t * seq.length)));
  const img = fx.images[res][seq[i].frame];
  if (!img) return;
  ctx.save();
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(
    img,
    cx - (img.width * scale) / 2,
    cy - (img.height * scale) / 2,
    img.width * scale,
    img.height * scale
  );
  ctx.restore();
}

export interface Float {
  x: number;
  y: number;
  text: string;
  color: string;
  born: number;
  life: number;
  size: number;
  motion?: 'settle';
}
export function drawFloats(
  ctx: CanvasRenderingContext2D,
  floats: Float[],
  now: number
) {
  ctx.save();
  ctx.textAlign = "center";
  for (const f of floats) {
    const p = (now - f.born) / f.life;
    if (p < 0 || p >= 1) continue;
    const alpha = p < 0.65 ? 1 : 1 - (p - 0.65) / 0.35;
    ctx.globalAlpha = alpha;
    ctx.font = `bold ${f.size}px "Noto Serif SC", serif`;
    // Skill outcomes stay beside the impact. A long rising number can read as
    // another deduction after the troop count has already changed.
    const settled = f.motion === 'settle';
    const y = f.y - (settled ? 3 * (1 - Math.pow(1 - p, 3)) : 24 * p);
    if (settled) {
      const width = ctx.measureText(f.text).width + 6;
      ctx.fillStyle = '#172b26e8';
      ctx.beginPath();
      ctx.roundRect(f.x - width / 2, y - f.size - 2, width, f.size + 6, 2);
      ctx.fill();
    }
    ctx.lineWidth = 3;
    ctx.strokeStyle = "#172b26";
    ctx.strokeText(f.text, f.x, y);
    ctx.fillStyle = f.color;
    ctx.fillText(f.text, f.x, y);
  }
  ctx.restore();
}

/* 扩散光环（升级金环 / 计谋紫环 / 受击闪）。 */
export function drawRing(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  t: number,
  color: string,
  maxR = 18
) {
  ctx.save();
  ctx.globalAlpha = 1 - t;
  ctx.strokeStyle = color;
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.arc(cx, cy, 4 + maxR * t, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
}

export function drawLabel(
  ctx: CanvasRenderingContext2D,
  text: string,
  cx: number,
  cy: number,
  color: string,
  t: number,
  size = 14
) {
  ctx.save();
  ctx.globalAlpha = t < 0.7 ? 1 : 1 - (t - 0.7) / 0.3;
  ctx.font = `bold ${size}px "Noto Serif SC", serif`;
  ctx.textAlign = "center";
  ctx.lineWidth = 3;
  ctx.strokeStyle = "#172b26";
  const y = cy - 10 * t;
  ctx.strokeText(text, cx, y);
  ctx.fillStyle = color;
  ctx.fillText(text, cx, y);
  ctx.restore();
}

/* 素材未就绪时的矢量降级攻击演出：突进 + 刀光/箭矢 + 受击闪。 */
export function drawFallbackAttack(
  ctx: CanvasRenderingContext2D,
  ax: number,
  ay: number,
  tx: number,
  ty: number,
  t: number,
  actorType: number
) {
  const cx = tx * 24 + 12,
    cy = ty * 24 + 12;
  ctx.save();
  if (actorType === 2) {
    /* 弓兵：箭矢从攻方飞向目标 */
    const p = Math.min(1, t / 0.6);
    const x = ax * 24 + 12 + (cx - ax * 24 - 12) * p,
      y = ay * 24 + 12 + (cy - ay * 24 - 12) * p;
    ctx.strokeStyle = "#f1dfa6";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x - (cx - ax * 24) * 0.06, y - (cy - ay * 24) * 0.06);
    ctx.lineTo(x, y);
    ctx.stroke();
  } else {
    /* 近战：攻方格向目标突进再回位 */
    const lunge = Math.sin(Math.min(1, t / 0.7) * Math.PI) * 6;
    const dx = Math.sign(tx - ax) * lunge,
      dy = Math.sign(ty - ay) * lunge;
    ctx.strokeStyle = "#fff1b2";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(ax * 24 + dx, ay * 24 + dy, 24, 24, 5);
    ctx.stroke();
  }
  if (t > 0.5) {
    const p = (t - 0.5) / 0.5;
    ctx.globalAlpha = 1 - p;
    ctx.strokeStyle = "#ffd98a";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(cx, cy, 6 + 10 * p, -0.6, 1.8);
    ctx.stroke();
    ctx.fillStyle = "#ffffff";
    ctx.globalAlpha = (1 - p) * 0.5;
    ctx.fillRect(tx * 24, ty * 24, 24, 24);
  }
  ctx.restore();
}
