import { CityName } from "./CityName";
import { CitySatrap, SatrapBadge, satrapFirst } from "./CitySatrap";
import {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { drawAtlasCaptions, cityTier, tierNames, cityDimensions } from './art';
import atlasUrl from './assets/world-atlas-mist-v2.png';
import smallCitadelUrl from './assets/citadel-small-v2.png';
import mediumCitadelUrl from './assets/citadel-medium-v2.png';
import largeCitadelUrl from './assets/citadel-large-v2.png';
import citadelBounds from './assets/citadel-bounds.json';
import { here, ruler } from './data';
import { corpsForCity, corpsName } from './corps';
import { CityState, IconLabel } from './GameIcon';
import { CityProgress } from './CityProgress';
import { playGameCue } from './GameAudio';
import { recruitMax, populationMonth } from './population';
import type { Game } from './types';
import { MAP_WIDTH as W, MAP_HEIGHT as H, DEFAULT_MAP_ZOOM, cityPoint, boundCamera, focusCamera, zoomCamera, cameraViewport } from './mapCamera';
export { cityPoint } from './mapCamera';

interface MapBadge {
  cityId: number;
  x: number;
  y: number;
  halfWidth: number;
  halfHeight: number;
  text: string;
}

const flagBadge = { x: 10, y: 17 };
const flagBadgeRadius = (corpsId?: number) => corpsId !== undefined && corpsId >= 10 ? 7 : 5.5;
export function WorldMap({
  state,
  roads = true,
  selected,
  onSelect,
  onBlank,
  cityMenu,
}: {
  state: Game;
  roads?: boolean;
  selected: number | null;
  onSelect: (id: number) => void;
  onBlank: () => void;
  cityMenu?: ReactNode;
}) {
  const homeCity = state.cities.find((city) => city.id === state.officers.find((o) => o.id === ruler(state, state.playerForceId)?.rulerId)?.cityId && city.forceId === state.playerForceId)
    ?? state.cities.find((city) => city.forceId === state.playerForceId)
    ?? state.cities[0];
  const shell = useRef<HTMLDivElement>(null),
    [size, setSize] = useState({ w: 1000, h: 670 }),
    canvas = useRef<HTMLCanvasElement>(null),
    [minimapOpen, setMinimapOpen] = useState(true),
    [legendOpen, setLegendOpen] = useState(true),
    [atlas, setAtlas] = useState<HTMLImageElement | null>(null),
    [citadels, setCitadels] = useState<(HTMLImageElement | null)[]>([null, null, null]),
    [hover, setHover] = useState<number | null>(null),
    [view, setView] = useState(() => focusCamera(cityPoint(homeCity.x, homeCity.y), DEFAULT_MAP_ZOOM)),
    drag = useRef<{
      x: number;
      y: number;
      ox: number;
      oy: number;
      moved: boolean;
    } | null>(null);
  const [badgeTip, setBadgeTip] = useState<{ text: string; left: number; top: number } | null>(null);
  const armyBadges = useRef<MapBadge[]>([]);
  const hoverTimeout = useRef<number | undefined>(undefined);
  const hoverShowTimeout = useRef<number | undefined>(undefined);
  const pendingHover = useRef<number | null>(null);
  const cancelHoverShow = () => {
    window.clearTimeout(hoverShowTimeout.current);
    hoverShowTimeout.current = undefined;
    pendingHover.current = null;
  };
  const cancelHoverDismissal = () => {
    window.clearTimeout(hoverTimeout.current);
    hoverTimeout.current = undefined;
  };
  const dismissHoverSoon = () => {
    cancelHoverShow();
    if (hoverTimeout.current !== undefined) return;
    hoverTimeout.current = window.setTimeout(() => {
      hoverTimeout.current = undefined;
      setHover(null);
    }, 350);
  };
  useEffect(() => () => {
    window.clearTimeout(hoverTimeout.current);
    window.clearTimeout(hoverShowTimeout.current);
  }, []);
  useEffect(() => setBadgeTip(null), [view, size, state, selected]);
  useEffect(() => {
    if (selected === null) return;
    cancelHoverShow();
    const target = state.cities[selected];
    const point = cityPoint(target.x, target.y);
    setView((current) => {
      const x = current.x + point.x * current.scale;
      const y = current.y + point.y * current.scale;
      return x < 90 || x > W - 90 || y < 90 || y > H - 90
        ? focusCamera(point, current.scale) : current;
    });
    setHover(null);
  }, [selected]);
  // Grow city details gently while the distance between cities grows faster.
  const detailScale = 1 / Math.sqrt(view.scale);
  const viewport = cameraViewport(view);
  const selectedPoint = selected === null ? null : cityPoint(state.cities[selected].x, state.cities[selected].y);
  const selectedVisible = selectedPoint && selectedPoint.x >= viewport.x && selectedPoint.x <= viewport.x + viewport.width && selectedPoint.y >= viewport.y && selectedPoint.y <= viewport.y + viewport.height;
  useEffect(() => {
    const sheet = new Image();
    sheet.onload = () => setAtlas(sheet);
    sheet.src = atlasUrl;
    const cities = [smallCitadelUrl, mediumCitadelUrl, largeCitadelUrl].map((url, tier) => {
      const city = new Image();
      city.onload = () => setCitadels((loaded) => loaded.map((image, index) => index === tier ? city : image));
      city.src = url;
      return city;
    });
    return () => { sheet.onload = null; cities.forEach((city) => { city.onload = null; }); };
  }, []);
  useEffect(() => {
    const el = shell.current;
    if (!el) return;
    const ro = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect;
      setSize({ w: Math.max(1, width), h: Math.max(1, height) });
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  // Bake image filters once at source resolution, rather than filtering enlarged
  // images again on every camera/hover update.
  const atlasLayer = useMemo(() => {
    if (!atlas) return null;
    const layer = document.createElement('canvas');
    layer.width = atlas.naturalWidth;
    layer.height = atlas.naturalHeight;
    const ctx = layer.getContext('2d')!;
    ctx.filter = 'saturate(.82) brightness(.96) contrast(1.03)';
    ctx.drawImage(atlas, 0, 0);
    return layer;
  }, [atlas]);
  const citadelLayers = useMemo(() => citadels.map((image, tier) => {
    if (!image) return null;
    const source = citadelBounds[tier];
    const layer = document.createElement('canvas');
    layer.width = source.width;
    layer.height = source.height;
    const ctx = layer.getContext('2d')!;
    ctx.filter = 'contrast(1.08) saturate(.9)';
    ctx.drawImage(image, source.x, source.y, source.width, source.height,
      0, 0, source.width, source.height);
    return layer;
  }), [citadels]);
  useLayoutEffect(() => {
    const c = canvas.current;
    if (!c) return;
    const frame = requestAnimationFrame(() => {
      const density = Math.max(
        1,
        Math.min(3, Math.max(size.w / W, size.h / H) * (window.devicePixelRatio || 1))
      );
      const width = Math.round(W * density), height = Math.round(H * density);
      if (c.width !== width) c.width = width;
      if (c.height !== height) c.height = height;
      const ctx = c.getContext('2d')!;
      ctx.setTransform(density, 0, 0, density, 0, 0);
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.clearRect(0, 0, W, H);
      ctx.fillStyle = atlas ? '#d7d8c9' : '#101413';
      ctx.fillRect(0, 0, W, H);
      armyBadges.current = [];
      // Keep the loading frame dark until the atlas can be drawn with its overlays.
      if (!atlas) return;
      ctx.save();
      ctx.translate(view.x, view.y);
      ctx.scale(view.scale, view.scale);
      if (atlasLayer) {
        // Sample only the visible source rectangle into the fixed-size viewport.
        ctx.drawImage(atlasLayer,
          viewport.x / W * atlasLayer.width, viewport.y / H * atlasLayer.height,
          viewport.width / W * atlasLayer.width, viewport.height / H * atlasLayer.height,
          viewport.x, viewport.y, viewport.width, viewport.height);
        drawAtlasCaptions(ctx);
      }
      for (const city of state.cities) {
        const p = cityPoint(city.x, city.y);
        for (const id of roads ? city.neighbors : []) {
          if (id < city.id) continue;
          const t = state.cities[id],
            q = cityPoint(t.x, t.y);
          ctx.beginPath();
          ctx.moveTo(p.x, p.y);
          ctx.quadraticCurveTo(
            (p.x + q.x) / 2 + 4,
            (p.y + q.y) / 2 - 5,
            q.x,
            q.y
          );
          ctx.lineWidth = 1.7;
          ctx.strokeStyle = '#b2a68970';
          ctx.stroke();
          ctx.lineWidth = 0.7;
          ctx.strokeStyle = city.forceId === t.forceId ? '#786d51a0' : '#786d5166';
          ctx.stroke();
          ctx.setLineDash([]);
        }
      }
      for (const city of state.cities) {
        const p = cityPoint(city.x, city.y),
          tier = cityTier(city.population);
        // Include room for the town, troop badge and name beyond its anchor.
        const margin = 80 * detailScale;
        if (p.x < viewport.x - margin || p.x > viewport.x + viewport.width + margin ||
            p.y < viewport.y - margin || p.y > viewport.y + viewport.height + margin) continue;
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.scale(detailScale, detailScale);
        ctx.translate(-p.x, -p.y);
        if (city.id === selected || city.id === hover) {
          ctx.fillStyle = '#a44d3420';
          ctx.beginPath();
          ctx.ellipse(p.x, p.y + 6, [22, 26, 31][tier], [9, 11, 13][tier], 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = '#a44d34b0';
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.ellipse(p.x, p.y + 6, [22, 26, 31][tier], [9, 11, 13][tier], 0, 0, Math.PI * 2);
          ctx.stroke();
        }
        // Each population tier has its own town layout, anchored to the same city point.
        const citadel = citadelLayers[tier];
        if (citadel) {
          const width = [43, 57, 74][tier];
          // Ignore generated transparent margins so every tier keeps its intended footprint.
          const source = citadelBounds[tier];
          const height = width * source.height / source.width;
          // Keep warm masonry distinct from the cooler ink-wash mountain layer.
          ctx.drawImage(citadel, p.x - width / 2, p.y + 11 - height, width, height);
        }
        // Keep the default label size, then scale names in proportion to the map.
        ctx.save();
        ctx.translate(p.x, p.y + 28);
        const nameScale = Math.sqrt(view.scale / DEFAULT_MAP_ZOOM);
        ctx.scale(nameScale, nameScale);
        ctx.font = 'bold 14px "Kaiti SC","STKaiti","KaiTi","SGBY Serif",serif';
        ctx.textAlign = 'center';
        // Names sit directly on the silk; a soft light halo preserves mountain contrast.
        ctx.shadowColor = '#eeeee0';
        ctx.shadowBlur = 2;
        ctx.lineJoin = 'round';
        ctx.lineWidth = 1;
        ctx.strokeStyle = '#eeeee099';
        ctx.strokeText(city.name, 0, 0);
        ctx.fillStyle = city.forceId === state.playerForceId ? '#8f3829' : '#303d33';
        ctx.fillText(city.name, 0, 0);
        ctx.restore();
        ctx.shadowBlur = 0;
        /* 己方兵力以暗底金字保留辨识度，按水墨城池屋顶高度留出间距。 */
        let badgeLeft: number | null = null,
          badgeBottom = 0;
        if (city.forceId === state.playerForceId) {
          ctx.font = 'bold 10px sans-serif';
          ctx.textAlign = 'center';
          const arms = here(state, city)
              .reduce((v, o) => v + o.arms, city.reserve)
              .toLocaleString(),
            bottom = p.y - [18, 25, 34][tier],
            bw = ctx.measureText(arms).width + 10;
          badgeLeft = p.x - bw / 2;
          badgeBottom = bottom;
          armyBadges.current.push({
            cityId: city.id, x: p.x, y: p.y + (bottom - 8 - p.y) * detailScale,
            halfWidth: bw / 2 * detailScale, halfHeight: 8 * detailScale,
            text: `${city.name}总兵力：${arms}（驻城武将兵力＋预备役）`,
          });
          ctx.fillStyle = '#142923';
          ctx.beginPath();
          ctx.roundRect(badgeLeft, bottom - 16, bw, 16, 5);
          ctx.fill();
          ctx.strokeStyle = '#b2ab7544';
          ctx.lineWidth = 0.5;
          ctx.stroke();
          ctx.fillStyle = '#f1d391';
          ctx.fillText(arms, p.x, bottom - 5);
        }
        if (city.state) {
          /* 灾害红点：己方贴徽章左缘外，敌城/空城维持原位。 */
          ctx.fillStyle = '#d47759';
          ctx.beginPath();
          ctx.arc(
            badgeLeft === null ? p.x - 21 : badgeLeft - 6,
            badgeLeft === null ? p.y - 22 : badgeBottom - 8,
            2.5,
            0,
            Math.PI * 2
          );
          ctx.fill();
        }
        ctx.restore();
      }
      ctx.restore();
    });
    return () => cancelAnimationFrame(frame);
  }, [state, selected, hover, view, roads, size, atlas, atlasLayer, citadelLayers, detailScale]);
  const point = (e: React.PointerEvent | React.MouseEvent) => {
    const r = canvas.current!.getBoundingClientRect();
    return {
      x: ((e.clientX - r.left) / r.width) * W,
      y: ((e.clientY - r.top) / r.height) * H,
    };
  };
  const flagBadges = useMemo(() => state.cities.flatMap((city): MapBadge[] => {
    if (city.forceId !== state.playerForceId) return [];
    const corps = corpsForCity(state, city);
    const idle = here(state, city, true).length;
    if (!corps && idle === 0) return [];
    const town = cityPoint(city.x, city.y);
    const { scale, wallW } = cityDimensions[cityTier(city.population)];
    const markerScale = scale * detailScale;
    const radius = flagBadgeRadius(corps?.id) * markerScale;
    return [{
      cityId: city.id,
      x: town.x + (wallW / 2 - 2 + flagBadge.x) * markerScale,
      y: town.y + (-20 + flagBadge.y) * markerScale,
      halfWidth: radius,
      halfHeight: radius,
      text: corps
        ? `「${corps.id}」是军团编号，${city.name}已委任给${corpsName(corps.id)}`
        : `「待」表示${city.name}有 ${idle} 名武将本月尚未行动`,
    }];
  }), [state, detailScale]);
  const badgeAt = (p: { x: number; y: number }) => {
    const x = (p.x - view.x) / view.scale, y = (p.y - view.y) / view.scale;
    return flagBadges.find(badge => Math.hypot(x - badge.x, y - badge.y) <= badge.halfWidth)
      ?? armyBadges.current.find(badge => Math.abs(x - badge.x) <= badge.halfWidth && Math.abs(y - badge.y) <= badge.halfHeight);
  };
  const hitCity = (p: { x: number; y: number }) => state.cities.find((city) => {
    const q = cityPoint(city.x, city.y), tier = cityTier(city.population);
    return Math.abs((p.x - view.x) / view.scale - q.x) < [24, 28, 33][tier] * detailScale
      && Math.abs((p.y - view.y) / view.scale - q.y) < [29, 33, 39][tier] * detailScale;
  })?.id ?? null;
  const [menuAnchor, setMenuAnchor] = useState<{ cityId: number; x: number; y: number } | null>(null);
  /* 锚定换算：默认城右优先（四门浮层），右缘溢出翻转城左；
     side:'left' 城左优先（悬浮卡），左缘溢出翻转城右；
     lift 抬高：卡底边≈城中心略下（+12 世界像素），整卡位于城左上方。
     四周钳制 shell 内。 */
  const place = (
    cityId: number,
    el: HTMLElement,
    opts?: { side?: "left" | "right"; lift?: boolean; menu?: boolean }
  ) => {
    const shellEl = shell.current,
      canvasEl = canvas.current;
    if (!shellEl || !canvasEl) return null;
    const sr = shellEl.getBoundingClientRect(),
      cr = canvasEl.getBoundingClientRect(),
      p = opts?.menu && menuAnchor?.cityId === cityId
        ? menuAnchor
        : cityPoint(state.cities[cityId].x, state.cities[cityId].y),
      rx = cr.width / W,
      ry = cr.height / H,
      sx = cr.left - sr.left + (view.x + p.x * view.scale) * rx,
      sy = cr.top - sr.top + (view.y + p.y * view.scale) * ry,
      gap = opts?.menu ? 12 : 36 * rx * view.scale * detailScale,
      mw = el.offsetWidth,
      mh = el.offsetHeight,
      side = opts?.side ?? "right";
    let left = side === "left" ? sx - gap - mw : sx + gap;
    if (side === "left" ? left < 4 : left + mw > sr.width - 4)
      left = side === "left" ? sx + gap : sx - gap - mw;
    left = Math.max(4, Math.min(left, sr.width - mw - 4));
    const firstButton = opts?.menu ? el.querySelector('button') : null;
    const firstCenter = firstButton
      ? firstButton.getBoundingClientRect().top - el.getBoundingClientRect().top + firstButton.offsetHeight / 2
      : mh / 2;
    const anchorTop = opts?.menu ? sy - firstCenter : opts?.lift
      ? sy + 12 * ry * view.scale - mh
      : sy - mh / 2;
    const top = Math.max(4, Math.min(anchorTop, sr.height - mh - 4));
    return { left, top };
  };
  /* 四门菜单浮层：第一项对齐点击位置，随平移/缩放跟随。 */
  const menuRef = useRef<HTMLDivElement>(null);
  const [menuPos, setMenuPos] = useState<{ left: number; top: number } | null>(
    null
  );
  useLayoutEffect(() => {
    const el = menuRef.current;
    if (selected === null || !selectedVisible || !cityMenu || !el) return;
    const pos = place(selected, el, { menu: true });
    if (pos)
      setMenuPos((prev) =>
        prev && prev.left === pos.left && prev.top === pos.top ? prev : pos
      );
  }, [view, size, selected, cityMenu, state, menuAnchor]);
  /* 悬浮情报卡：选中城也显示；左上优先，边缘翻转后避让同城菜单。 */
  const hoverRef = useRef<HTMLDivElement>(null);
  const [hoverPos, setHoverPos] = useState<{ left: number; top: number } | null>(
    null
  );
  useLayoutEffect(() => {
    const el = hoverRef.current;
    if (hover === null || !el) return;
    const pos = place(hover, el, { side: "left", lift: true });
    const menu = menuRef.current;
    if (pos && hover === selected && cityMenu && menu && shell.current) {
      const left = menu.offsetLeft, top = menu.offsetTop;
      const right = left + menu.offsetWidth, bottom = top + menu.offsetHeight;
      const w = el.offsetWidth, h = el.offsetHeight;
      if (pos.left < right && pos.left + w > left && pos.top < bottom && pos.top + h > top) {
        // 同侧翻转时将情报卡移至菜单外侧，空间不足再尝试上下错开。
        const shellWidth = shell.current.clientWidth, shellHeight = shell.current.clientHeight;
        if (right + 8 + w <= shellWidth - 4) pos.left = right + 8;
        else if (left - 8 - w >= 4) pos.left = left - 8 - w;
        else if (top - 8 - h >= 4) pos.top = top - 8 - h;
        else if (bottom + 8 + h <= shellHeight - 4) pos.top = bottom + 8;
      }
    }
    if (pos)
      setHoverPos((prev) =>
        prev && prev.left === pos.left && prev.top === pos.top ? prev : pos
      );
  }, [view, size, hover, selected, state, cityMenu, menuPos]);
  const city = hover === null ? null : state.cities[hover];
  const ownCity = city?.forceId === state.playerForceId;
  const stationed = city && ownCity ? here(state, city) : [];
  const stationedArms = stationed.reduce((sum, o) => sum + o.arms, 0);
  return (
    <div ref={shell} className={`baye-map-shell${atlas ? ' is-ready' : ''}`} aria-busy={!atlas}>
      <canvas
        style={{ width: size.w, height: size.h }}
        ref={canvas}
        width={W}
        height={H}
        aria-label="天下舆图，38城按原版坐标与道路布局"
        onPointerDown={(e) => {
          if (e.button !== 0) return;
          cancelHoverDismissal();
          cancelHoverShow();
          setBadgeTip(null);
          const p = point(e);
          drag.current = { ...p, ox: view.x, oy: view.y, moved: false };
          e.currentTarget.setPointerCapture(e.pointerId);
        }}
        onPointerMove={(e) => {
          if (drag.current) {
            const p = point(e),
              d = drag.current;
            if (Math.abs(p.x - d.x) + Math.abs(p.y - d.y) > 5) d.moved = true;
            if (d.moved) setHover(null);
            if (d.moved)
              setView((v) => boundCamera({
                ...v,
                x: d.ox + p.x - d.x,
                y: d.oy + p.y - d.y,
              }));
          } else {
            const p = point(e);
            const badge = badgeAt(p);
            if (badge && shell.current) {
              cancelHoverDismissal();
              cancelHoverShow();
              setHover(null);
              const bounds = shell.current.getBoundingClientRect();
              const surface = e.currentTarget.getBoundingClientRect();
              const x = surface.left - bounds.left + (view.x + badge.x * view.scale) * surface.width / W;
              const y = surface.top - bounds.top + (view.y + badge.y * view.scale) * surface.height / H;
              const left = Math.max(8, Math.min(x + 12, bounds.width - 232));
              const top = y + 62 > bounds.height ? Math.max(4, y - 56) : y + 14;
              setBadgeTip(previous => previous?.text === badge.text && previous.left === left && previous.top === top
                ? previous : { text: badge.text, left, top });
              return;
            }
            setBadgeTip(null);
            const id = hitCity(p);
            if (id === null) dismissHoverSoon();
            else {
              cancelHoverDismissal();
              if (id !== hover && pendingHover.current !== id) {
                cancelHoverShow();
                setHover(null);
                pendingHover.current = id;
                hoverShowTimeout.current = window.setTimeout(() => {
                  hoverShowTimeout.current = undefined;
                  pendingHover.current = null;
                  setHover(id);
                }, 400);
              }
            }
          }
        }}
        onPointerUp={(e) => {
          if (e.button !== 0) return;
          if (!drag.current?.moved) {
            const p = point(e);
            const id = badgeAt(p)?.cityId ?? hitCity(p);
            if (id !== null) {
              setMenuAnchor({ cityId: id, x: (p.x - view.x) / view.scale, y: (p.y - view.y) / view.scale });
              playGameCue();
              onSelect(id);
            } else {
              setMenuAnchor(null);
              onBlank();
            }
          }
          drag.current = null;
        }}
        onPointerCancel={() => {
          drag.current = null;
          cancelHoverShow();
        }}
        onPointerLeave={() => {
          setBadgeTip(null);
          dismissHoverSoon();
        }}
        onWheel={(e) => {
          cancelHoverShow();
          const rect = e.currentTarget.getBoundingClientRect(),
            p = {
              x: ((e.clientX - rect.left) / rect.width) * W,
              y: ((e.clientY - rect.top) / rect.height) * H,
            };
          setHover(null);
          setView((v) => zoomCamera(v, v.scale * (e.deltaY > 0 ? 0.9 : 1.1), p));
        }}
      />
      <svg className="baye-map-standards" width={size.w} height={size.h} viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" aria-hidden="true">
        <g transform={`translate(${view.x} ${view.y}) scale(${view.scale})`}>
          {state.cities.map((city) => {
            if (city.forceId === null) return null;
            const point = cityPoint(city.x, city.y);
            const margin = 80 * detailScale;
            if (point.x < viewport.x - margin || point.x > viewport.x + viewport.width + margin ||
                point.y < viewport.y - margin || point.y > viewport.y + viewport.height + margin) return null;
            const { scale, wallW } = cityDimensions[cityTier(city.population)];
            const idleCount = city.forceId === state.playerForceId ? here(state, city, true).length : 0;
            const corps = corpsForCity(state, city);
            return <g key={city.id} transform={`translate(${point.x} ${point.y}) scale(${scale * detailScale}) translate(${wallW / 2 - 2} -20)`}>
              <path d="M0 19V-2" stroke="#24342b" strokeWidth="2.4"/>
              <path d="M0 19V-2" stroke="#75634b" strokeWidth="1"/>
              <path d="m0 -5 1.6 2.4L0 0l-1.6-2.6Z" fill="#9b805b"/>
              <g className="baye-flag-cloth" style={{ animationDelay: `${-city.id * 0.37}s` }}>
                <path d="M0 0Q4 -1.7 8 .3T17 0l-3 5 3 3Q13 10 8 8T0 9Z"
                  fill={ruler(state, city.forceId)?.color ?? '#999a83'} stroke="#64594a" strokeWidth=".85"/>
                <path d="M1 1.5Q4 .2 7 1.5v5Q4 5.5 1 7Z" fill="#fff1bc" opacity=".22"/>
                <path d="m4 2 2 1.8L4 6 2.2 4Z" fill="#fff0c0"/>
              </g>
              {(corps || idleCount > 0) && <g className="baye-city-idle-marker" transform={`translate(${flagBadge.x} ${flagBadge.y})`}>
                <circle r={flagBadgeRadius(corps?.id)} fill={corps ? '#244f4a' : '#a33f30'} stroke="#fff0ce" strokeWidth="1"/>
                <text textAnchor="middle" dy=".35em" fill="#fff4db" fontSize="7" fontWeight="bold" fontFamily="sans-serif">{corps ? corps.id : '待'}</text>
              </g>}
            </g>;
          })}
        </g>
      </svg>
      <div className={`baye-map-legend${legendOpen ? '' : ' is-collapsed'}`} onKeyDown={e => e.stopPropagation()}>
        <button type="button" className="baye-map-legend-toggle"
          aria-expanded={legendOpen}
          aria-label={legendOpen ? '收起天下舆图工具栏' : '展开天下舆图工具栏'}
          title={legendOpen ? '收起工具栏' : '展开工具栏'}
          onClick={() => { setHover(null); setLegendOpen(open => !open); }}>
          <b>{legendOpen ? '天下舆图' : '舆图'}</b>
          <span aria-hidden="true">{legendOpen ? '‹' : '＋'}</span>
        </button>
        {legendOpen && <>
        <div className="baye-map-zoom">
          <button aria-label="缩小地图" disabled={view.scale <= 1} onClick={() => { setHover(null); setView((v) => zoomCamera(v, v.scale / 1.2)); }}>−</button>
          <span aria-live="polite">{Math.round(view.scale * 100)}%</span>
          <button aria-label="放大地图" disabled={view.scale >= 3} onClick={() => { setHover(null); setView((v) => zoomCamera(v, v.scale * 1.2)); }}>＋</button>
        </div>
        <button onClick={() => { setHover(null); setView({ scale: 1, x: 0, y: 0 }); }}>全图</button>
        <button onClick={() => {
          const city = selected === null ? homeCity : state.cities[selected];
          setHover(null);
          setView(focusCamera(cityPoint(city.x, city.y), DEFAULT_MAP_ZOOM));
        }}>本城</button>
        </>}
      </div>
      <aside className="baye-minimap" aria-label="势力小地图">
        <button type="button" aria-expanded={minimapOpen}
          aria-label={minimapOpen ? '收起势力小地图' : '展开势力小地图'}
          onClick={() => setMinimapOpen(open => !open)}>
          势力小地图<span aria-hidden="true">{minimapOpen ? '−' : '＋'}</span>
        </button>
        {minimapOpen && (
          <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" tabIndex={0} role="group"
            aria-label="势力小地图，点击或拖动定位，方向键移动视角"
            onKeyDown={(e) => {
              const delta = { ArrowLeft: [-60, 0], ArrowRight: [60, 0], ArrowUp: [0, -60], ArrowDown: [0, 60] }[e.key];
              if (!delta) return;
              e.preventDefault();
              e.stopPropagation();
              setHover(null);
              setView((v) => {
                const frame = cameraViewport(v);
                return focusCamera({ x: frame.x + frame.width / 2 + delta[0], y: frame.y + frame.height / 2 + delta[1] }, Math.max(DEFAULT_MAP_ZOOM, v.scale));
              });
            }}
            onPointerDown={(e) => {
              if (e.button !== 0) return;
              e.currentTarget.setPointerCapture(e.pointerId);
              e.currentTarget.focus();
              const rect = e.currentTarget.getBoundingClientRect();
              const point = { x: (e.clientX - rect.left) / rect.width * W, y: (e.clientY - rect.top) / rect.height * H };
              setHover(null);
              setView((v) => focusCamera(point, Math.max(DEFAULT_MAP_ZOOM, v.scale)));
            }}
            onPointerMove={(e) => {
              if (!e.currentTarget.hasPointerCapture(e.pointerId)) return;
              const rect = e.currentTarget.getBoundingClientRect();
              const point = { x: (e.clientX - rect.left) / rect.width * W, y: (e.clientY - rect.top) / rect.height * H };
              setView((v) => focusCamera(point, Math.max(DEFAULT_MAP_ZOOM, v.scale)));
            }}
            onPointerUp={(e) => { if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId); }}>
            <title>点击或拖动切换视角</title>
            <image href={atlasUrl} width={W} height={H} opacity=".85" />
            {state.cities.map(city => {
              const p = cityPoint(city.x, city.y);
              const force = ruler(state, city.forceId);
              return (
                <circle key={city.id} cx={p.x} cy={p.y} r={15}
                  fill={force?.color ?? '#a6aaa4'} stroke="#15251f" strokeWidth={4}>
                  <title>{city.name} · {force?.name ?? '空城'}</title>
                </circle>
              );
            })}
            <rect className="baye-minimap-viewport" x={viewport.x} y={viewport.y} width={viewport.width} height={viewport.height} />
          </svg>
        )}
      </aside>
      {selected !== null && selectedVisible && cityMenu && (
        <div
          ref={menuRef}
          className="baye-city-float"
          style={
            menuPos
              ? { left: menuPos.left, top: menuPos.top }
              : { visibility: "hidden" }
          }
        >
          {cityMenu}
        </div>
      )}
      {badgeTip && <div className="baye-map-badge-tip" role="tooltip"
        style={{ left: badgeTip.left, top: badgeTip.top }}>{badgeTip.text}</div>}
      {city && (
        <div
          ref={hoverRef}
          onPointerEnter={cancelHoverDismissal}
          onPointerLeave={dismissHoverSoon}
          className={`baye-hover${size.h < 550 ? ' is-compact' : ''}`}
          role="tooltip"
          aria-label={`${city.name}城池情报`}
          style={
            hoverPos
              ? { left: hoverPos.left, top: hoverPos.top }
              : { visibility: "hidden" }
          }
        >
          <div className="baye-hover-head">
            <b><CityName city={city} /></b>
            <span style={{ color: ruler(state, city.forceId)?.color }}>
              {ruler(state, city.forceId)?.name ?? '空城'}
            </span>
            {ownCity && corpsForCity(state, city) && <small>{corpsName(corpsForCity(state, city)!.id)}</small>}
            <small><CityState state={city.state} /></small>
          </div>
          <CitySatrap compact officer={here(state, city).find((o) => o.id === city.satrapId)} />
          {ownCity ? <CityProgress city={city} kind="population" compact /> : <div className="baye-hover-population">
            <span><IconLabel label="人口" /> · {tierNames[cityTier(city.population)]}</span>
            <b>{city.population.toLocaleString()}</b>
          </div>}
          {ownCity ? (
            <>
            <div className="baye-hover-stats">
              <span>
                <IconLabel label="金钱" /><b>{city.money.toLocaleString()}</b>
              </span>
              <span>
                <IconLabel label="粮草" /><b>{city.food.toLocaleString()}</b>
              </span>
              <CityProgress city={city} kind="farming" compact />
              <CityProgress city={city} kind="commerce" compact />
              <span>
                <IconLabel label="民忠" /><b>{city.devotion} / 100</b>
              </span>
              <span>
                <IconLabel label="防灾" /><b>{city.avoid} / 100</b>
              </span>
              <span>
                <IconLabel label="驻军兵力" /><b>{stationedArms.toLocaleString()}</b>
              </span>
              <span>
                <IconLabel label="预备役" /><b>{city.reserve.toLocaleString()}</b>
              </span>
              <span>
                <IconLabel label="每月耗粮" /><b>{Math.floor((stationedArms + city.reserve) / 50).toLocaleString()}</b>
              </span>
              <span>
                <IconLabel label="本月可征" /><b>{populationMonth(city).recruited > 0 ? '已征兵' : recruitMax(city).toLocaleString()}</b>
              </span>
              <span>
                待命 / 在任<b>{stationed.filter((o) => !o.acted).length} / {stationed.length}</b>
              </span>
              <span>
                俘虏<b>{state.officers.filter((o) => o.status === 'captive' && o.cityId === city.id).length}</b>
              </span>
            </div>
            {stationed.length > 0 && (
              <div className="baye-hover-officers">
                <small>驻将概览 · 太守优先{stationed.length > 3 ? ` · 另有${stationed.length - 3}将` : ''}</small>
                {satrapFirst(city, [...stationed].sort((a, b) => b.arms - a.arms)).slice(0, 3).map((o) => (
                  <div key={o.id}>
                    <b>{o.name} {o.id === city.satrapId && <SatrapBadge />}</b><span>{o.level}级 · {o.arms.toLocaleString()}兵</span><small>{o.acted ? '已令' : '待命'}</small>
                  </div>
                ))}
              </div>
            )}
            </>
          ) : (
            <small>
              {city.forceId === null
                ? '空城 · 移动可占领'
                : '左键查看 · 详细物资需侦察'}
            </small>
          )}
          <div className="baye-hover-neighbors">
            邻城 · {city.neighbors.map((id) => state.cities[id].name).join('、') || '无'}
          </div>
        </div>
      )}
    </div>
  );
}
