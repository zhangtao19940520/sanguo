import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import type { GameState, ID } from '../engine';

interface Props {
  state: GameState;
  selectedCityId: ID | null;
  onSelect: (id: ID) => void;
  /* 就地下钻菜单：MapCanvas 负责锚定定位与逐帧跟随（战棋 orderMenu 同款模式） */
  menuCityId?: ID | null;
  cityMenu?: ReactNode;
  onBlank?: () => void;
}

/* 世界坐标系：以剧本城池实际范围为基准（x 60-620，y 90-640） */
const WORLD = { x0: -80, y0: -60, x1: 720, y1: 720 };
const FIT = { cx: 340, cy: 365 }; // 城池簇中心
const MAP_RECT = { x: -50, y: -50, size: 850 }; // 背景图绘制范围（世界单位）
const MARGIN = 46;
const ZOOM_MS = 180;
/* 缩放基准为 fitK（全图适配）。默认放大 1.35 倍：城池间距更舒展；
   缩小下限 = 全图适配，上限 ≈ 默认的 3.2 倍 */
const DEFAULT_ZOOM = 1.35;
const MIN_ZOOM = 1.0;
const MAX_ZOOM = 4.3;

/* 小视口缩小标记；放大地图时限制标记尺寸，让城池间距真正增大。 */
function cityScale(k: number, fit: number, w: number, h: number) {
  const maxScale = clamp(Math.min(w / 1200, h / 700), 0.85, 1.35);
  return Math.min(k / fit, maxScale);
}

/* 视觉色值，与 index.css 设计令牌（UI 规格 v2）同步，非交互逻辑 */
const C = {
  bgFill: '#152c28',
  regionFill: 'rgba(236, 229, 211, 0.04)',
  regionEdge: 'rgba(236, 229, 211, 0.12)',
  regionLabel: 'rgba(245, 228, 179, 0.65)',
  link: 'rgba(244, 221, 169, 0.48)',
  label: '#ece5d3',
  troops: 'rgba(236, 229, 211, 0.55)',
  empty: '#565d68',
  gold: '#e5c77f',
  goldSoft: 'rgba(201, 162, 39, 0.25)',
  ownRing: 'rgba(236, 229, 211, 0.55)',
  gate: '#14161b',
  halo: 'rgba(10, 11, 14, 0.75)',
  plaqueFill: 'rgba(17, 27, 22, 0.92)',
  plaqueEdge: 'rgba(218, 194, 140, 0.52)',
  plaqueEdgeSel: 'rgba(201, 162, 39, 0.85)',
  disc: 'rgba(13, 15, 19, 0.5)',
};

/* 圆角矩形路径（roundRect 的兼容封装） */
function roundRectPath(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

/* 十三州区域（中心/半径按剧本城位对齐，装饰性舆图色块） */
const REGIONS = [
  { n: '凉州', x: 105, y: 140, r: 120, seed: 1 },
  { n: '并州', x: 380, y: 125, r: 95, seed: 2 },
  { n: '幽州', x: 605, y: 110, r: 95, seed: 3 },
  { n: '冀州', x: 485, y: 180, r: 105, seed: 4 },
  { n: '青州', x: 575, y: 248, r: 75, seed: 5 },
  { n: '司隶', x: 295, y: 240, r: 115, seed: 6 },
  { n: '兖州', x: 425, y: 250, r: 75, seed: 7 },
  { n: '豫州', x: 380, y: 308, r: 90, seed: 8 },
  { n: '徐州', x: 508, y: 300, r: 70, seed: 9 },
  { n: '益州', x: 200, y: 445, r: 155, seed: 10 },
  { n: '荆州', x: 400, y: 445, r: 125, seed: 11 },
  { n: '扬州', x: 520, y: 445, r: 105, seed: 12 },
  { n: '交州', x: 400, y: 600, r: 105, seed: 13 },
];

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

/* ============ 悬浮情报卡：己方/空城全量状态，敌城迷雾版（仅城名/势力/武将数） ============ */
function CityTooltip({ state, cityId, left, top }: { state: GameState; cityId: ID; left: number; top: number }) {
  const city = state.cities[cityId];
  const force = city.forceId !== null ? state.forces[city.forceId] : null;
  const officers = state.officers.filter(
    (o) => o.status === 'active' && o.cityId === cityId && o.forceId === city.forceId,
  );
  const idle = officers.filter((o) => !o.acted).length;
  const governor = officers.find((o) => o.id === force?.rulerId)?.name ?? officers[0]?.name ?? '—';
  const full = city.forceId === state.playerForceId || city.forceId === null;
  return (
    <div className="city-tooltip" style={{ left, top }} role="status">
      <div className="city-tooltip-head">
        <span className="dot" style={{ background: force?.color ?? '#565d68' }} />
        <b>{city.name}</b>
        <small>{force?.name ?? '空城'}</small>
      </div>
      {full ? (
        <>
          <div className="city-tooltip-grid">
            <span>农业<b>{city.agriculture}</b></span>
            <span>商业<b>{city.commerce}</b></span>
            <span>治安<b>{city.security}</b></span>
            <span>城防<b>{city.defense}</b></span>
            <span>兵力<b>{city.troops.toLocaleString()}</b></span>
            <span>金<b>{city.gold.toLocaleString()}</b></span>
            <span>粮<b>{city.food.toLocaleString()}</b></span>
            <span>太守<b>{governor}</b></span>
          </div>
          <div className="city-tooltip-foot"><span>武将 {officers.length}</span><span>待命 {idle}</span></div>
        </>
      ) : (
        <div className="city-tooltip-foot"><span>武将 {officers.length}</span><span>点击查看详情</span></div>
      )}
    </div>
  );
}

interface View {
  k: number;
  ox: number;
  oy: number;
}

/* ============ 城池图标：城楼（飞檐 + 城身 + 垛口城墙 + 城门） ============ */

function drawCityGlyph(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  color: string,
  selected: boolean,
  isPlayer: boolean,
  m: number, // 城池标记缩放比
  cityImage: HTMLImageElement | null,
) {
  // 用低调的地面阴影承托城郭；选中状态放在图像之后方。
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(m, m);
  ctx.beginPath();
  ctx.ellipse(0, 6, 25, 7, 0, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(10, 17, 12, .56)';
  ctx.fill();
  if (selected || isPlayer) {
    ctx.strokeStyle = selected ? '#f0d18a' : 'rgba(235, 220, 179, .65)';
    ctx.lineWidth = selected ? 1.5 : .8;
    ctx.stroke();
  }

  if (cityImage) {
    ctx.shadowColor = 'rgba(0, 0, 0, .8)';
    ctx.shadowBlur = 4;
    ctx.shadowOffsetY = 2;
    ctx.drawImage(cityImage, -28, -22, 56, 28);
    ctx.shadowColor = 'transparent';
    ctx.shadowOffsetY = 0;
  }
  // 小旗保持清晰的势力色，避免覆盖城门。
  ctx.strokeStyle = '#f1dfae';
  ctx.lineWidth = 1;
  ctx.beginPath(); ctx.moveTo(20, -10); ctx.lineTo(20, -22); ctx.stroke();
  ctx.fillStyle = color;
  ctx.beginPath(); ctx.moveTo(20, -22); ctx.lineTo(27, -21); ctx.lineTo(25, -17); ctx.lineTo(20, -18); ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#28271e'; ctx.lineWidth = .6; ctx.stroke();
  ctx.restore();
}

/* ============ 十三州：不规则色块 + 竖排水印名 ============ */

function drawRegions(ctx: CanvasRenderingContext2D, v: View) {
  const { k, ox, oy } = v;
  for (const r of REGIONS) {
    // 州名：竖排水印（加墨底光晕保证压底图可读），屏幕恒定字号
    const chars = r.n.split('');
    const fs = 17;
    const cx = r.x * k + ox;
    const cy = r.y * k + oy - ((chars.length - 1) * fs * 1.15) / 2;
    ctx.font = `bold ${fs}px "SGBY Serif", "Songti SC", serif`;
    ctx.textAlign = 'center';
    chars.forEach((ch, i) => {
      const ly = cy + i * fs * 1.15;
      ctx.lineWidth = 4;
      ctx.strokeStyle = C.halo;
      ctx.strokeText(ch, cx, ly);
      ctx.fillStyle = C.regionLabel;
      ctx.fillText(ch, cx, ly);
    });
  }
}

export function MapCanvas({ state, selectedCityId, onSelect, menuCityId = null, cityMenu = null, onBlank }: Props) {
  const ref = useRef<HTMLCanvasElement>(null);
  const viewRef = useRef<View>({ k: 1, ox: 0, oy: 0 });
  const animRef = useRef<{ from: View; to: View; t0: number } | null>(null);
  const rafRef = useRef(0);
  const dragRef = useRef<{ moved: number; lastX: number; lastY: number } | null>(null);
  const imgRef = useRef<HTMLImageElement | null>(null);
  const cityImgRef = useRef<HTMLImageElement | null>(null);
  /* 记录已适配的容器尺寸：仅尺寸变化时重置视图，状态变化（点城/回合推进）保持当前缩放 */
  const sizeRef = useRef<{ w: number; h: number } | null>(null);
  /* 暴露给界面按钮的命令（effect 内赋值） */
  const zoomByRef = useRef<((factor: number) => void) | null>(null);
  const resetRef = useRef<(() => void) | null>(null);
  /* 悬浮情报卡：仅记录命中城 id，位置在渲染期由当前视图换算（命中不变不触发重渲染） */
  const [hoverId, setHoverId] = useState<ID | null>(null);
  const menuAnchorRef = useRef<HTMLDivElement>(null);
  const menuCityIdRef = useRef<ID | null>(null);
  const placeMenuRef = useRef<(() => void) | null>(null);
  menuCityIdRef.current = menuCityId;

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const view = () => viewRef.current;

    const fitK = (w: number, h: number) => Math.min((w - MARGIN * 2) / 560, (h - MARGIN * 2) / 550);

    const fitValues = (w: number, h: number): View => {
      const k = fitK(w, h) * DEFAULT_ZOOM;
      return { k, ox: w / 2 - FIT.cx * k, oy: h / 2 - FIT.cy * k };
    };

    const clampPan = (w: number, h: number) => {
      const v = view();
      v.ox = clamp(v.ox, -WORLD.x1 * v.k, w - WORLD.x0 * v.k);
      v.oy = clamp(v.oy, -WORLD.y1 * v.k, h - WORLD.y0 * v.k);
    };

    /* 点击/悬浮命中判定：与标记大小同步的半径，覆盖城名牌匾 */
    const hitCity = (px: number, py: number): ID | null => {
      const parent = canvas.parentElement!;
      const w = parent.clientWidth;
      const h = parent.clientHeight;
      const v = view();
      const mHit = cityScale(v.k, fitK(w, h), w, h);
      let best: ID | null = null;
      let bestDist = 32 * mHit;
      for (const c of state.cities) {
        const dScreen = Math.hypot(c.x * v.k + v.ox - px, c.y * v.k + v.oy - py);
        if (dScreen < bestDist) {
          bestDist = dScreen;
          best = c.id;
        }
      }
      return best;
    };

    /* 菜单锚定：跟随城池屏幕位置，边缘翻转/钳制（战棋 unit-orders-anchor 同款） */
    const placeMenu = () => {
      const el = menuAnchorRef.current;
      const id = menuCityIdRef.current;
      if (!el || id === null) return;
      const parent = canvas.parentElement!;
      const w = parent.clientWidth;
      const h = parent.clientHeight;
      const c = state.cities[id];
      const v = view();
      const x = c.x * v.k + v.ox;
      const y = c.y * v.k + v.oy;
      const m = cityScale(v.k, fitK(w, h), w, h);
      const mw = el.offsetWidth || 230;
      const mh = el.offsetHeight || 220;
      let left = x + 34 * m;
      if (left + mw > w - 8) left = x - 34 * m - mw;
      left = clamp(left, 8, Math.max(8, w - mw - 8));
      const top = clamp(y - mh / 2, 8, Math.max(8, h - mh - 8));
      el.style.left = `${left}px`;
      el.style.top = `${top}px`;
    };
    placeMenuRef.current = placeMenu;

    /* ---------- 绘制 ---------- */
    const draw = () => {
      const parent = canvas.parentElement!;
      const dpr = window.devicePixelRatio || 1;
      const w = parent.clientWidth;
      const h = parent.clientHeight;
      canvas.width = w * dpr;
      canvas.height = h * dpr;
      canvas.style.width = `${w}px`;
      canvas.style.height = `${h}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);

      const v = view();

      // 底图（古舆图）：世界坐标系内绘制，随缩放平移同步
      ctx.fillStyle = C.bgFill;
      ctx.fillRect(0, 0, w, h);
      const img = imgRef.current;
      if (img) {
        ctx.drawImage(img, MAP_RECT.x * v.k + v.ox, MAP_RECT.y * v.k + v.oy, MAP_RECT.size * v.k, MAP_RECT.size * v.k);
      } else {
        ctx.fillStyle = '#1a1d24';
        ctx.fillRect(MAP_RECT.x * v.k + v.ox, MAP_RECT.y * v.k + v.oy, MAP_RECT.size * v.k, MAP_RECT.size * v.k);
      }

      // 压低底图亮度，保证城名和路线在复杂地形上保持清晰
      ctx.fillStyle = 'rgba(10, 20, 15, 0.28)';
      ctx.fillRect(0, 0, w, h);

      // 十三州名称
      drawRegions(ctx, v);

      // 城池连线（随世界缩放）
      ctx.strokeStyle = C.link;
      ctx.lineWidth = 1.2;
      ctx.setLineDash([4, 4]);
      const drawn = new Set<string>();
      for (const c of state.cities) {
        for (const n of c.neighbors) {
          const key = c.id < n ? `${c.id}-${n}` : `${n}-${c.id}`;
          if (drawn.has(key)) continue;
          drawn.add(key);
          const t = state.cities[n];
          ctx.beginPath();
          ctx.moveTo(c.x * v.k + v.ox, c.y * v.k + v.oy);
          ctx.lineTo(t.x * v.k + v.ox, t.y * v.k + v.oy);
          ctx.stroke();
        }
      }

      ctx.setLineDash([]);

      // 城池位置随地图缩放，标记尺寸受视口限制，放大后密集区域更易辨认。
      const m = cityScale(v.k, fitK(w, h), w, h);
      for (const c of state.cities) {
        const x = c.x * v.k + v.ox;
        const y = c.y * v.k + v.oy;
        const color = c.forceId !== null ? state.forces[c.forceId].color : C.empty;
        const selected = c.id === selectedCityId;

        // 城楼背后的暗色圆盘：把图标从山水底图上托出
        const disc = ctx.createRadialGradient(x, y, 0, x, y, 16 * m);
        disc.addColorStop(0, C.disc);
        disc.addColorStop(1, 'rgba(13, 15, 19, 0)');
        ctx.fillStyle = disc;
        ctx.beginPath();
        ctx.arc(x, y, 16 * m, 0, Math.PI * 2);
        ctx.fill();

        drawCityGlyph(ctx, x, y, color, selected, c.forceId === state.playerForceId, m, cityImgRef.current);

        // 城名牌匾：深色半透明底 + 细描边（选中描边变金），保证文字不被底图混淆
        const nameY = y + 25 * m;
        ctx.font = `${12 * m}px "SGBY Serif", "Songti SC", serif`;
        ctx.textAlign = 'center';
        const tw = ctx.measureText(c.name).width;
        const bw = tw + 16 * m;
        const bh = 17 * m;
        const bx = x - bw / 2;
        const by = nameY - 12 * m;
        roundRectPath(ctx, bx, by, bw, bh, 2 * m);
        ctx.fillStyle = C.plaqueFill;
        ctx.fill();
        ctx.strokeStyle = selected ? C.plaqueEdgeSel : C.plaqueEdge;
        ctx.lineWidth = (selected ? 1.4 : 1) * m;
        ctx.stroke();
        // 城名牌左侧细色条在远景下补充势力辨识。
        ctx.fillStyle = color;
        ctx.fillRect(bx + 1 * m, by + 2 * m, 2 * m, bh - 4 * m);
        ctx.fillStyle = C.label;
        ctx.fillText(c.name, x + 1 * m, nameY);

        // 兵力：仅本势力城池显示（敌情不明——点击敌城面板视为侦察）；任何缩放级别常驻，放大后空间更充裕
        if (c.forceId === state.playerForceId) {
          ctx.font = `${10 * m}px "PingFang SC", sans-serif`;
          ctx.lineWidth = 3 * m;
          ctx.strokeStyle = C.halo;
          ctx.strokeText(String(c.troops), x, y - 26 * m);
          ctx.fillStyle = C.troops;
          ctx.fillText(String(c.troops), x, y - 26 * m);
        }
      }

      // 菜单锚点随绘制逐帧同步（拖拽/缩放时菜单跟随城池）
      placeMenu();
    };

    /* ---------- 缩放动画（统一管道） ---------- */
    const animate = () => {
      const a = animRef.current;
      if (!a) return;
      const parent = canvas.parentElement!;
      const t = Math.min(1, (performance.now() - a.t0) / ZOOM_MS);
      const e = 1 - Math.pow(1 - t, 3);
      const v = view();
      v.k = a.from.k + (a.to.k - a.from.k) * e;
      v.ox = a.from.ox + (a.to.ox - a.from.ox) * e;
      v.oy = a.from.oy + (a.to.oy - a.from.oy) * e;
      clampPan(parent.clientWidth, parent.clientHeight);
      draw();
      if (t < 1) rafRef.current = requestAnimationFrame(animate);
      else animRef.current = null;
    };

    const startAnim = (to: View) => {
      animRef.current = { from: { ...view() }, to, t0: performance.now() };
      cancelAnimationFrame(rafRef.current);
      rafRef.current = requestAnimationFrame(animate);
    };

    const zoomTo = (mx: number, my: number, k1: number) => {
      setHoverId(null); // 缩放期间隐藏情报卡
      const parent = canvas.parentElement!;
      const w = parent.clientWidth;
      const h = parent.clientHeight;
      const v = view();
      const target = clamp(k1, fitK(w, h) * MIN_ZOOM, fitK(w, h) * MAX_ZOOM);      const wx = (mx - v.ox) / v.k;
      const wy = (my - v.oy) / v.k;
      startAnim({ k: target, ox: mx - wx * target, oy: my - wy * target });
    };

    /* 按钮命令 */
    zoomByRef.current = (factor: number) => {
      const parent = canvas.parentElement!;
      zoomTo(parent.clientWidth / 2, parent.clientHeight / 2, view().k * factor);
    };
    resetRef.current = () => {
      const parent = canvas.parentElement!;
      startAnim(fitValues(parent.clientWidth, parent.clientHeight));
    };

    /* ---------- 事件 ---------- */
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const rect = canvas.getBoundingClientRect();
      // deltaMode=1 为行滚动（老式鼠标），折算为像素；系数 0.004 保证滚轮与触控板都有感
      const dy = e.deltaMode === 1 ? e.deltaY * 33 : e.deltaY;
      const factor = Math.exp(-dy * 0.004);
      zoomTo(e.clientX - rect.left, e.clientY - rect.top, view().k * factor);
    };

    const onPointerDown = (e: PointerEvent) => {
      canvas.setPointerCapture(e.pointerId);
      dragRef.current = { moved: 0, lastX: e.clientX, lastY: e.clientY };
      animRef.current = null;
      cancelAnimationFrame(rafRef.current);
      setHoverId(null); // 拖拽开始隐藏情报卡
      canvas.style.cursor = 'grabbing';
    };

    const onPointerMove = (e: PointerEvent) => {
      const d = dragRef.current;
      if (!d) {
        /* 悬浮情报卡：仅鼠标、菜单打开时抑制；命中城不变则不触发重渲染 */
        if (e.pointerType === 'mouse' && menuCityIdRef.current === null) {
          const rect = canvas.getBoundingClientRect();
          const hit = hitCity(e.clientX - rect.left, e.clientY - rect.top);
          canvas.style.cursor = hit !== null ? 'pointer' : 'grab';
          setHoverId((prev) => (prev === hit ? prev : hit));
        }
        return;
      }
      const dx = e.clientX - d.lastX;
      const dy = e.clientY - d.lastY;
      d.lastX = e.clientX;
      d.lastY = e.clientY;
      d.moved += Math.abs(dx) + Math.abs(dy);
      const parent = canvas.parentElement!;
      const v = view();
      v.ox += dx;
      v.oy += dy;
      clampPan(parent.clientWidth, parent.clientHeight);
      draw();
    };

    const onPointerUp = (e: PointerEvent) => {
      const d = dragRef.current;
      dragRef.current = null;
      canvas.style.cursor = 'grab';
      setHoverId(null);
      if (!d || d.moved >= 6) return; // 拖拽不算点击
      const rect = canvas.getBoundingClientRect();
      const best = hitCity(e.clientX - rect.left, e.clientY - rect.top);
      if (best !== null) onSelect(best);
      else onBlank?.(); // 点空地：收起下钻菜单
    };

    const onPointerLeave = () => {
      setHoverId(null);
      if (!dragRef.current) canvas.style.cursor = 'grab';
    };

    const onDblClick = (e: MouseEvent) => {
      const rect = canvas.getBoundingClientRect();
      zoomTo(e.clientX - rect.left, e.clientY - rect.top, view().k * 1.5);
    };

    /* ---------- 初始化：仅容器尺寸变化时重置视图，否则保留用户当前缩放/平移 ---------- */
    const parent = canvas.parentElement!;
    const w0 = parent.clientWidth;
    const h0 = parent.clientHeight;
    const last = sizeRef.current;
    if (!last || last.w !== w0 || last.h !== h0) {
      viewRef.current = fitValues(w0, h0);
      sizeRef.current = { w: w0, h: h0 };
    }
    draw();

    if (!imgRef.current) {
      const img = new Image();
      img.src = '/maps/terrain-atlas.png';
      img.onload = () => {
        imgRef.current = img;
        draw();
      };
    }

    if (!cityImgRef.current || !cityImgRef.current.src.endsWith('/maps/citadel-v2.png')) {
      const cityImg = new Image();
      cityImg.src = '/maps/citadel-v2.png';
      cityImg.onload = () => { cityImgRef.current = cityImg; draw(); };
    }

    let alive = true;
    document.fonts.ready.then(() => {
      if (alive) draw();
    });

    canvas.addEventListener('wheel', onWheel, { passive: false });
    canvas.addEventListener('pointerdown', onPointerDown);
    canvas.addEventListener('pointermove', onPointerMove);
    canvas.addEventListener('pointerup', onPointerUp);
    canvas.addEventListener('pointercancel', onPointerUp);
    canvas.addEventListener('pointerleave', onPointerLeave);
    canvas.addEventListener('dblclick', onDblClick);
    const ro = new ResizeObserver(() => {
      const nw = parent.clientWidth;
      const nh = parent.clientHeight;
      const prev = sizeRef.current;
      if (prev && prev.w === nw && prev.h === nh) return;
      const v = viewRef.current;
      if (prev) {
        // 保持世界中心与缩放不变（侧栏拖拽/窗口调整时地图不跳），仅重排原点并收敛边界
        const cx = (prev.w / 2 - v.ox) / v.k;
        const cy = (prev.h / 2 - v.oy) / v.k;
        const k2 = clamp(v.k, fitK(nw, nh) * MIN_ZOOM, fitK(nw, nh) * MAX_ZOOM);
        viewRef.current = { k: k2, ox: nw / 2 - cx * k2, oy: nh / 2 - cy * k2 };
        clampPan(nw, nh); // 就地收敛平移边界
      } else {
        viewRef.current = fitValues(nw, nh);
      }
      sizeRef.current = { w: nw, h: nh };
      draw();
    });
    ro.observe(parent);

    return () => {
      alive = false;
      cancelAnimationFrame(rafRef.current);
      canvas.removeEventListener('wheel', onWheel);
      canvas.removeEventListener('pointerdown', onPointerDown);
      canvas.removeEventListener('pointermove', onPointerMove);
      canvas.removeEventListener('pointerup', onPointerUp);
      canvas.removeEventListener('pointercancel', onPointerUp);
      canvas.removeEventListener('pointerleave', onPointerLeave);
      canvas.removeEventListener('dblclick', onDblClick);
      ro.disconnect();
    };
  }, [state, selectedCityId, onSelect, menuCityId, cityMenu, onBlank]);

  /* 菜单内容变化（L1→L2→L3）立即重定位；锚点尺寸变化由 ResizeObserver 兜底 */
  useLayoutEffect(() => {
    placeMenuRef.current?.();
  }, [cityMenu, menuCityId]);
  useEffect(() => {
    const el = menuAnchorRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => placeMenuRef.current?.());
    ro.observe(el);
    return () => ro.disconnect();
  }, [cityMenu, menuCityId]);

  /* 悬浮卡位置：锚定城池屏幕坐标，边缘翻转/钳制；菜单打开时隐藏 */
  let tooltip: { id: ID; left: number; top: number } | null = null;
  if (hoverId !== null && menuCityId === null) {
    const parent = ref.current?.parentElement;
    if (parent) {
      const c = state.cities[hoverId];
      const v = viewRef.current;
      const w = parent.clientWidth;
      const h = parent.clientHeight;
      const x = c.x * v.k + v.ox;
      const y = c.y * v.k + v.oy;
      const TW = 208;
      const TH = c.forceId === state.playerForceId || c.forceId === null ? 196 : 84;
      let left = x + 30;
      if (left + TW > w - 8) left = x - 30 - TW;
      left = clamp(left, 8, Math.max(8, w - TW - 8));
      const top = clamp(y - TH / 2, 8, Math.max(8, h - TH - 8));
      tooltip = { id: hoverId, left, top };
    }
  }

  return (
    <>
      <canvas ref={ref} style={{ display: 'block', cursor: 'grab', touchAction: 'none' }} />
      <div className="mapctl">
        <button onClick={() => zoomByRef.current?.(1.45)} aria-label="放大" title="放大">+</button>
        <button onClick={() => zoomByRef.current?.(1 / 1.45)} aria-label="缩小" title="缩小">−</button>
        <button onClick={() => resetRef.current?.()} aria-label="复位" title="复位">⌂</button>
      </div>
      {tooltip && <CityTooltip state={state} cityId={tooltip.id} left={tooltip.left} top={tooltip.top} />}
      {cityMenu && menuCityId !== null && (
        <div ref={menuAnchorRef} className="city-menu-anchor">{cityMenu}</div>
      )}
    </>
  );
}
