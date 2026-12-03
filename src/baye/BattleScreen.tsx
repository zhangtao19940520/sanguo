import { BattleWeather } from './BattleWeather';
import { BattleMinimap } from './BattleMinimap';
import { BattleDayTransition } from './BattleDayTransition';
import { BATTLE_DEFAULT_ZOOM, battleCamera, battleFrame, battleOverlayTransform, battleWheelZoom, zoomBattleCamera } from './battleCamera';
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { GameIcon, IconLabel, unitStateIcons } from "./GameIcon";
import { SkillIcon } from './SkillIcon';
import { SkillHelp } from './SkillHelp';
import { skillSymbol } from './skillSymbols';
import { playGameCue } from './GameAudio';
import type { Battle, BattleCommand, BattleEvent, Unit } from "./types";
import {
  data,
  armsNames,
  stateNames,
  terrainNames,
} from "./data";
import {
  grid,
  land,
  reachable,
  canAttack,
  attackRangeCells,
  damage,
  attackPower,
  defence,
  skillIds,
  skillError,
  skillSuccessChance,
  formatSkillChance,
  applyBattle,
} from "./battle";
import { drawBattlefield, drawSoldier } from "./art";
import { loadBattleArtwork, drawAtlasUnit, type BattleArtwork } from "./battleArtwork";
import {
  loadFx,
  drawUnitFx,
  drawFloats,
  drawRing,
  drawExpMessage,
  type FxAssets,
  type Float,
} from "./battleFx";
import { OfficerAvatar } from "../ui/OfficerAvatar";
import {
  battleDefeatLines,
  battleLevelUpLines,
  pickLine,
} from "./officerLines";
import { Dialog } from "./Dialog";
import { BattleTroopIcon } from "./BattleTroopIcon";
import { terrainDescriptions, terrainCombatModifiers, formatTerrainBonus } from "./terrain";
import { ATTACK_HIT_PROGRESS, SKILL_HIT_PROGRESS, playbackArms, troopChanges } from './battlePresentation';
import { drawSkillEffect, skillVisuals } from './battleSkillFx';
import { ATTACK_DURATION, attackDisplacement, drawInkAttack } from './battleAttackFx';

function TerrainDetails({ terrain, selectedType }: { terrain: number; selectedType?: number }) {
  return <section className="baye-terrain-details">
    <b>{terrainNames[terrain]} · 地形情报</b>
    <p>{terrainDescriptions[terrain]}</p>
    <table>
      <thead><tr><th>兵种</th><th>攻击加成</th><th>防御加成</th></tr></thead>
      <tbody>{armsNames.map((name, type) => {
        const modifiers = terrainCombatModifiers(type, terrain);
        return <tr key={type} className={type === selectedType ? "is-selected" : ""}>
          <th scope="row">{name}{type === selectedType ? " · 当前" : ""}</th>
          {[modifiers.attack, modifiers.defence].map((value, index) =>
            <td key={index} className={value > 1 ? "bonus" : value < 1 ? "penalty" : ""}>{formatTerrainBonus(value)}</td>
          )}
        </tr>;
      })}</tbody>
    </table>
    <small>相对各兵种基础攻防；防御已包含地形防御系数。仅适用于普通攻击，计谋另行计算。</small>
  </section>;
}
export function BattleScreen({
  battle: b,
  onCommit,
  onError,
  onFinish,
  audioSettings,
}: {
  battle: Battle;
  onCommit: (next: Battle) => void;
  onError: (msg: string) => void;
  onFinish: () => void;
  audioSettings?: ReactNode;
}) {
  const previousDay = useRef(b.day);
  const [dayTransition, setDayTransition] = useState<number | null>(null);
  const finishDayTransition = useCallback(() => setDayTransition(null), []);
  useLayoutEffect(() => {
    if (previousDay.current === b.day) return;
    previousDay.current = b.day;
    if (!b.result) setDayTransition(b.day);
  }, [b.day, b.result]);
  const [selected, setSelected] = useState<number | null>(null),
    [menu, setMenu] = useState<"commands" | "skills" | null>(null),
    [mode, setMode] = useState<"info" | "move" | "attack" | "skill">("info"),
    [skill, setSkill] = useState<number | null>(null),
    [confirm, setConfirm] = useState(false),
    [settings, setSettings] = useState(false),
    [help, setHelp] = useState(false),
    [animations, setAnimations] = useState(true),
    [fast, setFast] = useState(false),
    [enemyMoves, setEnemyMoves] = useState(true),
    [cursor, setCursor] = useState(() => {
      const initial = b.units.find((u) => u.side === b.playerSide);
      return { x: initial?.x ?? 0, y: initial?.y ?? 0 };
    });
  /* 演出播放：先播放后提交。pending 期间画面保持行动前局面，队列播完或跳过后才 onCommit。 */
  const [pending, setPending] = useState<{
    next: Battle;
    events: BattleEvent[];
  } | null>(null);
  const [presentedArms, setPresentedArms] = useState<Map<number, number> | null>(null);
  const shownArms = (unit: Unit) => pending ? presentedArms?.get(unit.officerId) ?? unit.arms : unit.arms;
  /* 战场台词条：升级/击溃演出期间定时显示（原版 ShowGReport），纯表现层。 */
  const [line, setLine] = useState<{
    name: string;
    text: string;
    kind: "levelup" | "defeat";
  } | null>(null);
  const [fx, setFx] = useState<FxAssets | null>(null);
  const [artwork, setArtwork] = useState<BattleArtwork | null>(null);
  const [artworkLoading, setArtworkLoading] = useState(true);
  useEffect(() => {
    let active = true;
    loadBattleArtwork().then((art) => {
      if (active) { setArtwork(art); setArtworkLoading(false); }
    }).catch(() => {
      // Keep the procedural terrain available if textures cannot be loaded.
      if (active) setArtworkLoading(false);
    });
    return () => { active = false; };
  }, []);
  const reducedMotion = window.matchMedia(
    "(prefers-reduced-motion: reduce)"
  ).matches;
  const playRef = useRef({
    idx: 0,
    start: 0,
    floats: [] as Float[],
    moved: new Map<number, { x: number; y: number }>(),
    gone: new Set<number>(),
    spawned: new Set<string>(),
    committing: false,
    lineIdx: -1,
  });
  // Instant settlement still needs damage feedback, independent of the animation queue.
  const instantFloats = useRef<Float[]>([]);
  const showInstantChanges = (next: Battle, events: BattleEvent[]) => {
    const born = performance.now();
    const changes = new Map<string, { id: number; amount: number; heal: boolean }>();
    for (const event of events) {
      if (event.kind === 'skill') {
        skillVisuals(event).forEach((visual, index) => {
          const target = next.units.find(unit => unit.officerId === visual.id);
          if (target) instantFloats.current.push({ x: target.x * 24 + 12, y: target.y * 24 - index * 6,
            text: visual.text, color: visual.color, born, life: 1200, size: 7 });
        });
        continue;
      }
      for (const change of troopChanges(event)) {
        const key = `${change.id}:${change.heal}`;
        const previous = changes.get(key);
        changes.set(key, { ...change, amount: (previous?.amount ?? 0) + change.amount });
      }
    }
    for (const change of changes.values()) {
        const target = next.units.find(unit => unit.officerId === change.id);
        if (!target || !change.amount) continue;
        instantFloats.current.push({
          x: target.x * 24 + 12, y: target.y * 24 + 6,
          text: `${change.heal ? '+' : '−'}${change.amount}`,
          color: change.heal ? '#9fd48a' : target.side === b.playerSide ? '#ff8f6b' : '#ffd98a',
          born, life: 1200, size: 9.5,
        });
    }
  };
  useEffect(() => {
    playRef.current = {
      idx: 0,
      start: performance.now(),
      floats: [],
      moved: new Map(),
      gone: new Set(),
      spawned: new Set<string>(),
      committing: false,
      lineIdx: -1,
    };
    setLine(null);
    setPresentedArms(null);
  }, [pending]);
  useEffect(() => {
    loadFx()
      .then(setFx)
      .catch(() => setFx(null));
  }, []);
  const skipPending = () => {
    if (!pending || playRef.current.committing) return;
    playRef.current.committing = true;
    setLine(null);
    const next = pending.next;
    const current = pending.events[playRef.current.idx];
    const alreadyShown = current?.kind === 'attack'
      ? playRef.current.spawned.has(`${playRef.current.idx}:hit`)
      : current?.kind === 'skill' && playRef.current.spawned.has(`${playRef.current.idx}:0`);
    if (current)
      showInstantChanges(next, pending.events.slice(playRef.current.idx + (alreadyShown ? 1 : 0)));
    instantFloats.current.push(...playRef.current.floats);
    playRef.current.floats = [];
    setPending(null);
    onCommit(next);
  };
  useEffect(() => {
    if (pending && (!animations || reducedMotion)) skipPending();
  }, [pending, animations, reducedMotion]);
  const issue = (c: BattleCommand) => {
    if (dayTransition !== null || artworkLoading) return;
    if (pending) {
      if (c.kind === "retreat") {
        const r = applyBattle(pending.next, c);
        setPending(null);
        if (r.error) onError(r.error);
        else onCommit(r.battle);
      }
      return;
    }
    const r = applyBattle(b, c);
    if (r.error) {
      onError(r.error);
      return;
    }
    const animate =
      animations &&
      !reducedMotion &&
      r.events.length > 0 &&
      (c.kind !== "end" || enemyMoves);
    if (animate) setPending({ next: r.battle, events: r.events });
    else {
      showInstantChanges(r.battle, r.events);
      onCommit(r.battle);
    }
  };
  const eventDuration = (ev: BattleEvent) => {
    const k = fast ? 0.5 : 1;
    switch (ev.kind) {
      case "attack":
        return ATTACK_DURATION * k;
      case "skill":
        return 850 * k;
      case "exp":
        /* 原版「获得经验：N」短消息框（约1秒、可跳过），网页取800ms。 */
        return 800 * k;
      case "levelup":
        /* 含台词阅读时间（原版 ShowGReport 定时显示）。 */
        return 2800 * k;
      case "defeat":
        return 2600 * k;
      case "move":
        return 320 * k;
    }
  };
  const board = useRef<HTMLDivElement>(null),
    [boardDimensions, setBoardDimensions] = useState({ width: 768, height: 768 }),
    [camera, setCamera] = useState(() => {
      const initial = b.units.find((unit) => unit.side === b.playerSide && unit.ruler)
        ?? b.units.find((unit) => unit.side === b.playerSide);
      return { zoom: BATTLE_DEFAULT_ZOOM, x: ((initial?.x ?? 16) + 0.5) / 32, y: ((initial?.y ?? 16) + 0.5) / 32 };
    }),
    [panning, setPanning] = useState(false),
    [hoverCell, setHoverCell] = useState<{ x: number; y: number } | null>(null);
  const pan = useRef<{ x: number; y: number; centerX: number; centerY: number; moved: boolean } | null>(null);
  const dragged = useRef(false);
  const boardSize = Math.max(1, Math.floor(Math.min(boardDimensions.width, boardDimensions.height)));
  const view = battleCamera(camera, boardDimensions);
  const mapFrame = battleFrame(view, boardDimensions);
  const cameraRef = useRef(view);
  useLayoutEffect(() => { cameraRef.current = view; });
  const wheelMotion = useRef<{ frame: number; target: number; anchor: { x: number; y: number } } | null>(null);
  const stopWheelZoom = () => {
    if (wheelMotion.current) cancelAnimationFrame(wheelMotion.current.frame);
    wheelMotion.current = null;
  };
  useEffect(() => {
    const el = board.current;
    if (!el) return;
    const wheel = (event: WheelEvent) => {
      if (event.target !== canvas.current || !event.deltaY) return;
      event.preventDefault();
      setHoverCell(null);
      const rect = el.getBoundingClientRect();
      const target = battleWheelZoom(wheelMotion.current?.target ?? cameraRef.current.zoom, event.deltaY, event.deltaMode, boardDimensions.height);
      const anchor = { x: event.clientX - rect.left, y: event.clientY - rect.top };
      if (wheelMotion.current) {
        wheelMotion.current.target = target;
        wheelMotion.current.anchor = anchor;
        return;
      }
      const motion = { frame: 0, target, anchor };
      wheelMotion.current = motion;
      let previous = performance.now();
      const tick = (now: number) => {
        const current = cameraRef.current;
        const amount = 1 - Math.exp(-Math.min(64, now - previous) / 45);
        previous = now;
        const done = Math.abs(motion.target - current.zoom) < .0005;
        const next = zoomBattleCamera(current, done ? motion.target : current.zoom + (motion.target - current.zoom) * amount, boardDimensions, motion.anchor);
        cameraRef.current = next;
        setCamera(next);
        if (done) wheelMotion.current = null;
        else motion.frame = requestAnimationFrame(tick);
      };
      motion.frame = requestAnimationFrame(tick);
    };
    el.addEventListener('wheel', wheel, { passive: false });
    return () => { el.removeEventListener('wheel', wheel); stopWheelZoom(); };
  }, [boardDimensions]);
  const focusMap = (x: number, y: number, zoom?: number) => {
    stopWheelZoom();
    setHoverCell(null);
    setCamera((current) => battleCamera({ x, y, zoom: zoom ?? current.zoom }, boardDimensions));
  };
  useEffect(() => {
    const el = board.current;
    if (!el) return;
    const observer = new ResizeObserver(([entry]) =>
      setBoardDimensions({ width: Math.max(1, entry.contentRect.width), height: Math.max(1, entry.contentRect.height) })
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  const terrainCanvas = useRef<{
    id: number;
    artwork: BattleArtwork | null;
    canvas: HTMLCanvasElement;
  } | null>(null);
  const canvas = useRef<HTMLCanvasElement>(null),
    map = grid(b),
    u = b.units.find((u) => u.officerId === selected);
  useEffect(() => {
    if (!u) return;
    const x = (u.x + 0.5) / 32, y = (u.y + 0.5) / 32;
    setCamera((current) => {
      const visible = battleFrame(current, boardDimensions);
      return x < visible.x + 1 / 32 || x > visible.x + visible.width - 1 / 32 || y < visible.y + 1 / 32 || y > visible.y + visible.height - 1 / 32
        ? battleCamera({ ...current, x, y }, boardDimensions) : current;
    });
    setHoverCell(null);
  }, [selected, u?.x, u?.y]);
  const selectedInView = !!u && (u.x + 0.5) / 32 >= mapFrame.x && (u.x + 0.5) / 32 <= mapFrame.x + mapFrame.width && (u.y + 0.5) / 32 >= mapFrame.y && (u.y + 0.5) / 32 <= mapFrame.y + mapFrame.height;
  const hoverUnit = !pending && !panning && !(menu && selectedInView) && hoverCell
    ? b.units.find((unit) => unit.x === hoverCell.x && unit.y === hoverCell.y && unit.state !== 8 && unit.arms > 0) : undefined;
  const hoverX = hoverUnit ? mapFrame.left + (hoverUnit.x + 0.5) / 32 * mapFrame.side : 0;
  const hoverY = hoverUnit ? mapFrame.top + (hoverUnit.y + 0.5) / 32 * mapFrame.side : 0;
  const tooltipWidth = Math.min(260, boardDimensions.width - 16);
  const tooltipLeft = Math.max(8, Math.min(boardDimensions.width - tooltipWidth - 8, hoverX + 24 + tooltipWidth <= boardDimensions.width ? hoverX + 24 : hoverX - tooltipWidth - 24));
  const tooltipTop = Math.max(8, Math.min(boardDimensions.height - 205, hoverY - 65));
  const moves =
      u && mode === "move" ? reachable(b, u) : new Map<string, number>(),
    available =
      u && u.side === b.playerSide && !u.acted && ![1, 6, 8].includes(u.state);
  const [inspectCell, setInspectCell] = useState<{ x: number; y: number } | null>(null);
  const inspectedUnit = inspectCell && b.units.find(
    (t) => t.x === inspectCell.x && t.y === inspectCell.y && t.state !== 8
  );
  const inspect = (cell: { x: number; y: number }) => {
    if (!pending && !b.result && land(b, cell) >= 0) setInspectCell(cell);
  };
  const menuRef = useRef<HTMLDivElement>(null);
  const [menuPosition, setMenuPosition] = useState({
    left: 12,
    top: 12,
    maxHeight: 300,
  });
  const selectUnit = (target: Unit) => {
    if (u?.origin && target.officerId !== u.officerId)
      issue({ kind: "undo", id: u.officerId });
    setSelected(target.officerId);
    setCursor({ x: target.x, y: target.y });
    const actionable =
      target.side === b.playerSide &&
      !target.acted &&
      ![1, 6, 8].includes(target.state);
    // Ready troops enter movement immediately; moved troops keep their adjacent commands.
    const canMove = actionable && !target.origin;
    setMode(canMove ? "move" : "info");
    setMenu(actionable && !canMove ? "commands" : null);
  };
  const cancel = () => {
    if (pending) {
      skipPending();
      return;
    }
    if (menu === "skills" || mode !== "info") {
      setMode("info");
      setMenu(available ? "commands" : null);
    } else if (u?.origin) {
      issue({ kind: "undo", id: u.officerId });
      setMenu("commands");
    } else {
      setSelected(null);
      setMenu(null);
    }
  };
  useLayoutEffect(() => {
    if (!menu || !u || !selectedInView || !board.current || !canvas.current || !menuRef.current)
      return;
    const bounds = board.current.getBoundingClientRect(),
      rect = canvas.current.getBoundingClientRect();
    const width = menuRef.current.offsetWidth;
    const maxHeight = Math.max(120, Math.min(340, bounds.height - 24));
    const height = Math.min(menuRef.current.scrollHeight + 2, maxHeight);
    const x = rect.left - bounds.left + ((u.x + 0.5) / 32) * rect.width;
    const y = rect.top - bounds.top + ((u.y + 0.5) / 32) * rect.height;
    const offset = rect.width / 64 + 10;
    setMenuPosition({
      left: Math.max(
        12,
        Math.min(
          bounds.width - width - 12,
          x + offset + width < bounds.width ? x + offset : x - width - offset
        )
      ),
      top: Math.max(12, Math.min(bounds.height - height - 12, y - 24)),
      maxHeight,
    });
  }, [menu, selected, u?.x, u?.y, boardSize, camera, boardDimensions]);
  useEffect(() => {
    if (menu && available) {
      menuRef.current?.querySelector<HTMLButtonElement>('button:not(:disabled)')?.focus({ preventScroll: true });
    }
  }, [menu, selected]);
  const endTurn = () => {
    setMenu(null);
    setMode("info");
    setSelected(null);
    issue({ kind: "end" });
  };
  const choose = (x: number, y: number) => {
    if (pending) {
      skipPending();
      return;
    }
    setCursor({ x, y });
    const target = b.units.find((t) => t.x === x && t.y === y && t.state !== 8);
    if (mode === "move" && u) {
      if (x === u.x && y === u.y) {
        setMode("info");
        setMenu("commands");
        return;
      }
      const legal = reachable(b, u).has(`${x},${y}`);
      if (!legal) {
        setMode("info");
        setMenu(available ? "commands" : null);
        return;
      }
      issue({ kind: "move", id: u.officerId, x, y });
      setMode("info");
      setMenu("commands");
    } else if (mode === "attack" && u && target) {
      issue({ kind: "attack", id: u.officerId, target: target.officerId });
      if (canAttack(u, target)) {
        setMode("info");
        setMenu(null);
      }
    } else if (mode === "skill" && u && target && skill) {
      const legal = !skillError(b, u, skill, target);
      issue({
        kind: "skill",
        id: u.officerId,
        target: target.officerId,
        skill,
      });
      if (legal) {
        setMode("info");
        setMenu(null);
      }
    } else if (mode === "info") {
      if (target) selectUnit(target);
      else {
        if (u?.origin) issue({ kind: "undo", id: u.officerId });
        setSelected(null);
        setMenu(null);
      }
    }
  };
  useLayoutEffect(() => {
    const c = canvas.current;
    if (!c) return;
    // During an idle wheel gesture the existing bitmap follows the camera via
    // its CSS transform. Refresh labels/idle animation when the gesture settles;
    // active battle presentations must continue drawing throughout.
    if (wheelMotion.current && !pending) return;
    const density = Math.max(
      1,
      Math.min(4096 / 768, (boardSize * 3 / 768) * (window.devicePixelRatio || 1))
    );
    // Keep the backing store stable through zoom: resizing clears and reallocates it.
    const resolution = Math.round(768 * density);
    if (c.width !== resolution) c.width = resolution;
    if (c.height !== resolution) c.height = resolution;
    const ctx = c.getContext("2d")!;
    ctx.setTransform(density, 0, 0, density, 0, 0);
    // Avoid showing procedural terrain for a frame before the ink textures arrive.
    if (artworkLoading) {
      ctx.fillStyle = '#101413';
      ctx.fillRect(0, 0, 768, 768);
      return;
    }
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    // Same crossed-sword silhouette as the battle command icon.
    const attackSwords = new Path2D('M4 3 8 4 20 19 18 21 5 7ZM20 3 16 4 4 19 6 21 19 7ZM3 16 8 21M16 20 21 16');
    const selectedSkillSymbol = skillSymbol(skill ?? 0);
    const skillPath = new Path2D(selectedSkillSymbol.path);
    const drawTargetMarker = (target: { x: number; y: number }, isSkill: boolean, chance?: number) => {
      const x = target.x * 24 + (isSkill ? 1 : 15.1), y = target.y * 24 + 8;
      ctx.save();
      ctx.fillStyle = isSkill ? '#322743f5' : '#38281df5';
      ctx.strokeStyle = isSkill ? selectedSkillSymbol.color : '#ffe4ab';
      ctx.lineWidth = .5;
      ctx.beginPath();
      ctx.roundRect(x, y, isSkill ? 22 : 8, 8, 1.2);
      ctx.fill();
      ctx.stroke();
      ctx.translate(x + .65, y + .65);
      ctx.scale(.28, .28);
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';
      if (!isSkill) {
        ctx.fillStyle = '#d5a75988';
        ctx.fill(attackSwords);
      }
      ctx.lineWidth = 1.7;
      ctx.stroke(isSkill ? skillPath : attackSwords);
      ctx.restore();
      if (chance !== undefined) {
        ctx.save();
        ctx.font = '600 4.6px "SGBY Serif", serif';
        ctx.textAlign = 'right'; ctx.textBaseline = 'middle';
        ctx.fillStyle = '#f2e0b8';
        ctx.fillText(formatSkillChance(chance), x + 21, y + 4.2, 13.5);
        ctx.restore();
      }
    };
    if (!terrainCanvas.current || terrainCanvas.current.id !== b.mapId || terrainCanvas.current.artwork !== artwork || terrainCanvas.current.canvas.width < c.width) {
      const surface = document.createElement("canvas");
      // Cache at the screen's physical resolution; grow in steps and reuse when zooming out.
      surface.width = surface.height = Math.min(4096, Math.max(1536, Math.ceil(c.width / 768) * 768));
      const backgroundContext = surface.getContext("2d")!;
      backgroundContext.scale(surface.width / 768, surface.height / 768);
      backgroundContext.imageSmoothingQuality = 'high';
      drawBattlefield(backgroundContext, map, 24, artwork);
      terrainCanvas.current = { id: b.mapId, artwork, canvas: surface };
    }
    const animateReady =
      animations &&
      !b.result &&
      !window.matchMedia("(prefers-reduced-motion: reduce)").matches &&
      b.units.some(
        (t) => !t.acted && ![1, 6, 8].includes(t.state) && t.arms > 0
      );
    let frame = 0,
      lastFrame = -Infinity;
    const draw = (time: number) => {
      ctx.clearRect(0, 0, 768, 768);
      ctx.drawImage(terrainCanvas.current!.canvas, 0, 0, 768, 768);
      // A restrained grid keeps tactical coordinates readable over the continuous terrain.
      ctx.beginPath();
      for (let i = 0; i <= 32; i++) {
        ctx.moveTo(i * 24, 0);
        ctx.lineTo(i * 24, 768);
        ctx.moveTo(0, i * 24);
        ctx.lineTo(768, i * 24);
      }
      ctx.strokeStyle = "#4853472b";
      ctx.lineWidth = 0.5;
      ctx.stroke();
      if (mode === "move")
        for (const key of moves.keys()) {
          const [x, y] = key.split(",").map(Number);
          ctx.fillStyle = "#688b8c42";
          ctx.beginPath();
          ctx.roundRect(x * 24 + 1, y * 24 + 1, 22, 22, 3);
          ctx.fill();
          ctx.strokeStyle = "#e0ddbfaa";
          ctx.lineWidth = 0.5;
          ctx.stroke();
        }
      if (mode === "attack" && u && !pending) {
        for (const cell of attackRangeCells(u)) {
          ctx.fillStyle = '#efb16b40';
          ctx.strokeStyle = '#f5c686b0';
          ctx.lineWidth = .8;
          ctx.beginPath();
          ctx.roundRect(cell.x * 24 + 1, cell.y * 24 + 1, 22, 22, 2);
          ctx.fill();
          ctx.stroke();
        }
        for (const t of b.units)
          if (canAttack(u, t)) {
            ctx.fillStyle = "#de694a88";
            ctx.fillRect(t.x * 24, t.y * 24, 24, 24);
          }
      }
      if (mode === "skill" && u && skill && !pending) {
        const matrix = data.skills.find((s) => s.id === skill)?.range_9x9;
        matrix?.forEach((row, y) =>
          row.forEach((v, x) => {
            if (v) {
              ctx.fillStyle = "#b7a9de55";
              ctx.fillRect((u.x + x - 4) * 24, (u.y + y - 4) * 24, 24, 24);
            }
          })
        );
      }
      const play = playRef.current;
      const unitOf = (id: number) => b.units.find((x) => x.officerId === id);
      const cellOf = (id: number) => {
        const un = unitOf(id);
        const mv = play.moved.get(id);
        return {
          x: (mv?.x ?? un?.x ?? 0) * 24 + 12,
          y: (mv?.y ?? un?.y ?? 0) * 24 + 12,
        };
      };
      let curEv: BattleEvent | null = null;
      let curT = 0;
      if (pending && !play.committing) {
        let elapsed = Math.max(0, time - play.start);
        let ev: BattleEvent | undefined = pending.events[play.idx];
        while (ev && elapsed >= eventDuration(ev)) {
          // A stalled/background frame can cross the whole hit window. Preserve
          // the measured outcome feedback even when no impact frame was painted.
          const feedbackKey = ev.kind === 'attack' ? `${play.idx}:hit` : `${play.idx}:0`;
          if ((ev.kind === 'attack' || ev.kind === 'skill') && !play.spawned.has(feedbackKey))
            showInstantChanges(pending.next, [ev]);
          if (ev.kind === "move") play.moved.set(ev.unit, ev.to);
          if (ev.kind === "defeat") play.gone.add(ev.unit);
          play.idx++;
          play.start = time;
          elapsed = 0;
          ev = pending.events[play.idx];
        }
        if (!ev) skipPending();
        else {
          curEv = ev;
          /* 台词条：事件开始选句一次并缓存（Math.random 纯表现层，
             不入 BattleEvent、不耗游戏 RNG）；切到其它事件即清理。 */
          if (ev.kind === "levelup" || ev.kind === "defeat") {
            if (play.lineIdx !== play.idx) {
              play.lineIdx = play.idx;
              setLine({
                name: unitOf(ev.unit)?.name ?? "",
                text: pickLine(
                  ev.kind === "levelup"
                    ? battleLevelUpLines
                    : battleDefeatLines
                ),
                kind: ev.kind,
              });
            }
          } else if (play.lineIdx !== -1) {
            play.lineIdx = -1;
            setLine(null);
          }
          const dur = eventDuration(ev);
          curT = Math.min(1, elapsed / dur);
          const spawn = (key: string, f: Omit<Float, "born">) => {
            if (play.spawned.has(key)) return;
            play.spawned.add(key);
            play.floats.push({ ...f, born: time });
          };
          if (ev.kind === "attack") {
            const d = cellOf(ev.target);
            if (curT >= ATTACK_HIT_PROGRESS)
              spawn(`${play.idx}:hit`, {
                x: d.x,
                y: d.y - 6,
                text: `−${ev.damage}`,
                color:
                  unitOf(ev.target)?.side === b.playerSide
                    ? "#ff8f6b"
                    : "#ffd98a",
                life: 1000,
                size: 9.5,
              });
          } else if (ev.kind === "skill" && curT >= SKILL_HIT_PROGRESS) {
            skillVisuals(ev).forEach((visual, i) =>
              spawn(`${play.idx}:${i}`, {
                x: cellOf(visual.id).x,
                y: cellOf(visual.id).y - 12 - i * 6,
                text: visual.text,
                color: visual.color,
                life: 1000,
                size: 7,
              })
            );
          } else if (ev.kind === "levelup" && curT > 0.15) {
            spawn(`${play.idx}:level`, {
              x: cellOf(ev.unit).x,
              y: cellOf(ev.unit).y - 14,
              text: `升级 Lv${ev.from}→${ev.to}`,
              color: "#f4df9e",
              life: 1500,
              size: 14,
            });
          }
        }
      }
      play.floats = play.floats.filter((f) => time - f.born < f.life);
      const visibleArms = pending
        ? playbackArms(b.units, pending.events, play.idx, curT)
        : null;
      if (visibleArms && (!presentedArms || [...visibleArms].some(([id, arms]) => presentedArms.get(id) !== arms)))
        setPresentedArms(visibleArms);
      for (const t of b.units) {
        if (t.state === 8 || play.gone.has(t.officerId)) continue;
        let ux = t.x,
          uy = t.y;
        const mv = play.moved.get(t.officerId);
        if (mv) {
          ux = mv.x;
          uy = mv.y;
        }
        if (curEv?.kind === "move" && curEv.unit === t.officerId) {
          const e = curT * curT * (3 - 2 * curT);
          ux = curEv.from.x + (curEv.to.x - curEv.from.x) * e;
          uy = curEv.from.y + (curEv.to.y - curEv.from.y) * e;
        }
        ctx.save();
        if (curEv?.kind === "defeat" && curEv.unit === t.officerId)
          ctx.globalAlpha = 1 - curT;
        const color = t.side === b.playerSide ? "#b8ae70" : "#c56851";
        const ready =
          animateReady &&
          !t.acted &&
          ![1, 6, 8].includes(t.state) &&
          t.arms > 0;
        const phase = time / 800 + t.officerId * 0.7;
        // Keep the hit cell and soldier bar still; only the ready figure gently floats.
        const bob = ready ? Math.sin(phase) * 0.65 : 0;
        let figureX = ux * 24 + 12, figureY = uy * 24 + 12;
        if (curEv?.kind === 'attack' && curEv.actor === t.officerId) {
          const target = cellOf(curEv.target);
          const angle = Math.atan2(target.y - figureY, target.x - figureX);
          const lunge = attackDisplacement(curT, curEv.actorType);
          figureX += Math.cos(angle) * lunge;
          figureY += Math.sin(angle) * lunge;
        }
        if (curEv?.kind === 'attack' && curEv.target === t.officerId && curT >= ATTACK_HIT_PROGRESS) {
          const hit = (curT - ATTACK_HIT_PROGRESS) / (1 - ATTACK_HIT_PROGRESS);
          figureX += Math.sin(hit * Math.PI * 6) * (1 - hit) * 1.2;
        }
        if (artwork) drawAtlasUnit(ctx, artwork.units, figureX, figureY, t.type, {
          floatY: bob, enemy: t.side !== b.playerSide, embarked: land(b, t) === 7,
          disrupted: [1, 6].includes(t.state), acted: t.acted,
        });
        else drawSoldier(
          ctx,
          figureX,
          figureY - 1,
          t.type,
          t.acted ? "#758079" : color,
          {
            floatY: bob,
            enemy: t.side !== b.playerSide,
            embarked: land(b, t) === 7,
            disrupted: [1, 6].includes(t.state),
          }
        );
        if (t.officerId === selected) {
          ctx.strokeStyle = "#fff1b2";
          ctx.lineWidth = 1;
          ctx.shadowColor = "#c3a46a";
          ctx.shadowBlur = 2;
          ctx.beginPath();
          ctx.roundRect(ux * 24 + .6, uy * 24 + .6, 22.8, 22.8, 1);
          ctx.stroke();
          ctx.shadowBlur = 0;
        }
        if (t.ruler) {
          ctx.fillStyle = "#f4df9e";
          ctx.fillRect(ux * 24 + 2, uy * 24 + 2, 3, 3);
        }
        ctx.restore();
      }
      // Draw names after every sprite so adjacent troops cannot cover the labels.
      for (const t of b.units) {
        if (t.state === 8 || play.gone.has(t.officerId)) continue;
        let position = play.moved.get(t.officerId) ?? t;
        if (curEv?.kind === 'move' && curEv.unit === t.officerId) {
          const progress = curT * curT * (3 - 2 * curT);
          position = { x: curEv.from.x + (curEv.to.x - curEv.from.x) * progress,
            y: curEv.from.y + (curEv.to.y - curEv.from.y) * progress };
        }
        const x = position.x * 24, y = position.y * 24;
        ctx.save();
        if (curEv?.kind === 'defeat' && curEv.unit === t.officerId) ctx.globalAlpha = 1 - curT;
        // At overview scale only the selected unit keeps labels; sprites still occupy one cell.
        const detailed = mapFrame.side / 32 >= 36 || t.officerId === selected;
        if (detailed) {
          ctx.fillStyle = t.side === b.playerSide ? '#233c35ed' : '#663d32ed';
          ctx.fillRect(x + .5, y + .5, 23, 6);
          ctx.font = '600 6px "SGBY Serif", serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillStyle = t.officerId === selected ? '#fff0bd' : '#f0e5c8';
          ctx.fillText(t.name, x + 12, y + 3.7, 22);
          ctx.fillStyle = '#24352deb';
          ctx.fillRect(x + .5, y + 18.5, 23, 5);
          ctx.font = '500 4.8px "SGBY Serif", serif';
          ctx.textAlign = 'left';
          ctx.fillStyle = '#c5b68f';
          ctx.fillText(armsNames[t.type], x + 1.2, y + 21, 9);
          ctx.textAlign = 'right';
          ctx.fillStyle = '#eee1bc';
          ctx.fillText(`${visibleArms?.get(t.officerId) ?? t.arms}`, x + 22.8, y + 21, 11.5);
        }
        ctx.fillStyle = t.side === b.playerSide ? '#d8c28d' : '#b77862';
        ctx.fillRect(x + 1, y + 23, 22 * Math.min(1, (visibleArms?.get(t.officerId) ?? t.arms) / Math.max(1, t.initialArms)), .7);
        ctx.restore();
      }
      const cityIndex = map.flat().indexOf(3);
      if (mapFrame.side / 32 >= 36) {
        const cityX = (cityIndex % 32) * 24, cityY = Math.floor(cityIndex / 32) * 24;
        ctx.save();
        ctx.fillStyle = '#e2d5b4f2'; ctx.fillRect(cityX - 3, cityY - 7, 30, 6);
        ctx.fillStyle = '#673c2c'; ctx.font = '600 4.8px "SGBY Serif", serif';
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        const cityName = data.cities.find(city => city.id === b.cityId + 1)?.name ?? '城池';
        ctx.fillText(`${cityName} · 目标`, cityX + 12, cityY - 3.8, 28);
        ctx.restore();
      }
      if (mode === 'attack' && u && !pending) {
        ctx.strokeStyle = '#ffad85';
        ctx.lineWidth = 1.3;
        for (const target of b.units.filter(t => canAttack(u, t))) {
          ctx.strokeRect(target.x * 24 + .7, target.y * 24 + .7, 22.6, 22.6);
          drawTargetMarker(target, false);
        }
      }
      if (mode === 'skill' && u && skill && !pending && ![22, 30].includes(skill)) {
        for (const target of b.units.filter(t => !skillError(b, u, skill, t))) {
          ctx.strokeStyle = '#d8b8ff';
          ctx.lineWidth = 1.3;
          ctx.strokeRect(target.x * 24 + .7, target.y * 24 + .7, 22.6, 22.6);
          drawTargetMarker(target, true, skillSuccessChance(u, target, skill));
        }
      }
      ctx.strokeStyle = "#e6c46b";
      ctx.lineWidth = 2;
      ctx.strokeRect(
        (cityIndex % 32) * 24,
        Math.floor(cityIndex / 32) * 24,
        24,
        24
      );
      ctx.strokeStyle = "#e0ddbc99";
      ctx.lineWidth = 1;
      ctx.strokeRect(cursor.x * 24, cursor.y * 24, 24, 24);
      if (curEv) {
        const overlay = battleOverlayTransform(mapFrame, boardDimensions);
        const inViewport = (paint: () => void) => {
          ctx.save();
          ctx.translate(overlay.x, overlay.y);
          ctx.scale(overlay.scale, overlay.scale);
          ctx.translate(-384, -384);
          paint();
          ctx.restore();
        };
        if (curEv.kind === "attack") {
          const am = play.moved.get(curEv.actor),
            tm = play.moved.get(curEv.target),
            a = unitOf(curEv.actor),
            d = unitOf(curEv.target);
          drawInkAttack(
            ctx,
            am?.x ?? a?.x ?? 0,
            am?.y ?? a?.y ?? 0,
            tm?.x ?? d?.x ?? 0,
            tm?.y ?? d?.y ?? 0,
            curT,
            curEv.actorType
          );
        }
        if (curEv.kind === "skill") {
          drawSkillEffect(ctx, curEv, curT, cellOf);
        }
        if (curEv.kind === "levelup") {
          const c = cellOf(curEv.unit);
          if (fx)
            drawUnitFx(
              ctx,
              fx,
              "027",
              "levelup",
              Math.min(1, curT / 0.6),
              c.x,
              c.y,
              2
            );
          drawRing(ctx, c.x, c.y, curT, "#f4df9e", 16);
        }
        if (curEv.kind === "defeat") {
          const c = cellOf(curEv.unit);
          if (fx) drawUnitFx(ctx, fx, "027", "defeat", curT, c.x, c.y, 2);
        }
        if (curEv.kind === "exp") {
          const amount = curEv.amount;
          inViewport(() => drawExpMessage(ctx, amount));
        }
      }
      drawFloats(ctx, play.floats, time);
      instantFloats.current = instantFloats.current.filter(f => time - f.born < f.life);
      drawFloats(ctx, instantFloats.current, time);
    };
    draw(performance.now());
    if (animateReady || pending || instantFloats.current.length) {
      const tick = (time: number) => {
        if (time - lastFrame >= 1000 / 30) {
          draw(time);
          lastFrame = time;
        }
        if (animateReady || pending || instantFloats.current.length)
          frame = requestAnimationFrame(tick);
      };
      frame = requestAnimationFrame(tick);
    }
    return () => cancelAnimationFrame(frame);
  });
  useEffect(() => {
    if (confirm || settings || help || inspectCell || b.result) return;
    const key = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLElement && e.target.closest("select,input"))
        return;
      const k = e.key.toLowerCase();
      if (
        (k === "enter" || k === " ") &&
        e.target instanceof HTMLElement &&
        e.target.closest("button")
      )
        return;
      if (pending) {
        if (["enter", " ", "escape"].includes(k)) {
          e.preventDefault();
          skipPending();
        }
        if (k === "r") setConfirm(true);
        return;
      }
      if (
        [
          "arrowup",
          "arrowdown",
          "arrowleft",
          "arrowright",
          "tab",
          "enter",
          " ",
          "escape",
          "m",
          "a",
          "t",
          "w",
          "e",
          "r",
          "s",
        ].includes(k)
      )
        e.preventDefault();
      if (k.startsWith("arrow")) {
        const next = {
          x: Math.max(0, Math.min(31, cursor.x + (k === "arrowright" ? 1 : k === "arrowleft" ? -1 : 0))),
          y: Math.max(0, Math.min(31, cursor.y + (k === "arrowdown" ? 1 : k === "arrowup" ? -1 : 0))),
        };
        setCursor(next);
        const x = (next.x + 0.5) / 32, y = (next.y + 0.5) / 32;
        if (x < mapFrame.x + 1 / 32 || x > mapFrame.x + mapFrame.width - 1 / 32 || y < mapFrame.y + 1 / 32 || y > mapFrame.y + mapFrame.height - 1 / 32)
          focusMap(x, y);
      }
      if (k === "enter" || k === " ") choose(cursor.x, cursor.y);
      if (k === "tab") {
        const list = b.units.filter(
            (t) => t.side === b.playerSide && t.state !== 8
          ),
          i = list.findIndex((t) => t.officerId === selected),
          next = list[(i + 1) % list.length];
        if (next) selectUnit(next);
      }
      if (k === "escape") cancel();
      if (k === "i") inspect(cursor);
      if (available && u) {
        if (k === "m" && !u.origin) {
          setMode("move");
          setMenu(null);
        }
        if (k === "a") {
          setMode("attack");
          setMenu(null);
        }
        if (k === "t") {
          setSkill(skillIds(u)[0]);
          setMode("skill");
          setMenu("skills");
        }
        if (k === "w") {
          issue({ kind: "wait", id: u.officerId });
          setMode("info");
          setMenu(null);
        }
      }

      if (k === "h" || k === "f1") {
        e.preventDefault();
        setHelp(true);
      }
      if (k === "e") endTurn();
      if (k === "r") setConfirm(true);
      if (k === "s") focusMap(((u?.x ?? cursor.x) + 0.5) / 32, ((u?.y ?? cursor.y) + 0.5) / 32);
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  });
  const pointerCell = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const axis = (offset: number, size: number) =>
      Math.max(0, Math.min(31, Math.floor(offset / size * 32)));
    return { x: axis(e.clientX - rect.left, rect.width), y: axis(e.clientY - rect.top, rect.height) };
  };
  const own = b.units.filter((t) => t.side === b.playerSide && t.state !== 8);
  // Commands remain anchored beside the troop and use the engine availability checks.
  const commandControls = u && (<>
                  <div className="baye-orders-grid">
                    <button
                      disabled={!!u.origin || reachable(b, u).size <= 1}
                      className={mode === "move" ? "primary" : ""}
                      title={u.origin ? "提交行动前可撤销移动" : "选择移动位置"}
                      onClick={() => {
                        focusMap((u.x + .5) / 32, (u.y + .5) / 32, view.zoom);
                        setMode("move");
                        setMenu(null);
                      }}
                    >
                      <GameIcon name="move" size={18} />移动 M
                    </button>
                    <button
                      disabled={!b.units.some((t) => canAttack(u, t))}
                      className={mode === "attack" ? "primary" : ""}
                      title="攻击射程内敌军"
                      onClick={() => {
                        focusMap((u.x + .5) / 32, (u.y + .5) / 32, view.zoom);
                        setMode("attack");
                        setMenu(null);
                      }}
                    >
                      <GameIcon name="attack" size={18} />攻击 A
                    </button>
                    <button
                      disabled={!skillIds(u).length}
                      onClick={() => {
                        focusMap((u.x + .5) / 32, (u.y + .5) / 32, view.zoom);
                        setMode("skill");
                        setMenu("skills");
                      }}
                    >
                      <GameIcon name="skill" size={18} />计谋 T
                    </button>
                    <button
                      onClick={() => {
                        issue({ kind: "wait", id: u.officerId });
                        setMode("info");
                        setMenu(null);
                      }}
                    >
                      <GameIcon name="wait" size={18} />待机 W
                    </button>
                  </div>
                  {u.origin && (
                    <button
                      className="baye-menu-back"
                      onClick={() => {
                        issue({ kind: "undo", id: u.officerId });
                        setMode("info");
                      }}
                    >
                      撤销本次移动
                    </button>
                  )}
  </>);
  return (
    <div
      className={`baye-game baye-battle ${animations ? "baye-animate" : ""} ${
        fast ? "baye-fast" : ""
      }`}
      onContextMenu={(e) => {
        e.preventDefault();
        playGameCue('cancel');
        cancel();
      }}
    >
      <header className="topbar">
        <b>
          {data.cities.find((c) => c.id === b.cityId + 1)?.name ?? "城池"}之战
        </b>
        <span>第 {b.day} / 30 天</span>
        <BattleWeather weather={b.weather} />
        <span>
          我军粮 {b.food[b.playerSide]} · 敌粮{" "}
          {b.intelligence ? b.food[b.playerSide === 0 ? 1 : 0] : "未知"}
        </span>
        <span className="spacer" />
        <button onClick={() => setSettings(true)}><GameIcon name="settings" size={18} />战场设置</button>
        <button onClick={() => setConfirm(true)}><GameIcon name="retreat" size={18} />全军撤退</button>
        <button className="primary" disabled={!!b.result || !!pending} onClick={endTurn}>
          <GameIcon name="calendar" size={18} />结束回合 E
        </button>
      </header>
      <div className={`baye-battle-layout${artworkLoading ? '' : ' is-ready'}`} aria-busy={artworkLoading}>
        <div ref={board} className="baye-board">
          <canvas
            ref={canvas}
            style={{ width: 768, height: 768, left: 0, top: 0, transformOrigin: '0 0', transform: `translate(${mapFrame.left}px, ${mapFrame.top}px) scale(${mapFrame.side / 768})`, cursor: panning ? "grabbing" : "crosshair" }}
            width={768}
            height={768}
            onClick={(e) => {
              if (e.button !== 0 || dragged.current) return;
              playGameCue();
              const cell = pointerCell(e);
              choose(cell.x, cell.y);
            }}
            onPointerDown={(e) => {
              if (e.button !== 0) return;
              stopWheelZoom();
              dragged.current = false;
              pan.current = { x: e.clientX, y: e.clientY, centerX: view.x, centerY: view.y, moved: false };
              e.currentTarget.setPointerCapture(e.pointerId);
            }}
            onPointerMove={(e) => {
              const drag = pan.current;
              if (drag && (drag.moved || Math.abs(e.clientX - drag.x) + Math.abs(e.clientY - drag.y) > 5)) {
                drag.moved = true; dragged.current = true;
                setPanning(true); setHoverCell(null);
                setCamera((current) => battleCamera({ ...current, x: drag.centerX - (e.clientX - drag.x) / mapFrame.side, y: drag.centerY - (e.clientY - drag.y) / mapFrame.side }, boardDimensions));
                return;
              }
              const cell = pointerCell(e);
              setCursor(old => old.x === cell.x && old.y === cell.y ? old : cell);
              setHoverCell(old => old?.x === cell.x && old?.y === cell.y ? old : cell);
            }}
            onPointerUp={() => { pan.current = null; setPanning(false); }}
            onPointerCancel={() => { pan.current = null; dragged.current = true; setPanning(false); setHoverCell(null); }}
            onPointerLeave={() => setHoverCell(null)}
            onContextMenu={(e) => {
              if (mode !== "info" || menu || pending || u?.origin) return;
              e.preventDefault();
              e.stopPropagation();
              const cell = pointerCell(e);
              setCursor(cell);
              inspect(cell);
            }}
            tabIndex={0}
            aria-label="32乘32原版布局战场，滚轮缩放，拖动平移，悬浮武将查看简报，左键确认，空闲时右键查看地形，指令中右键取消，I 查看光标格情报，方向键移动光标，回车选择"
          />

          <div className="baye-battle-map-tools" aria-label="战场视角" title="滚轮缩放 · 拖动平移 · 小地图定位">
            <button aria-label="缩小战斗地图" disabled={view.zoom <= 1} onClick={() => { stopWheelZoom(); setHoverCell(null); setCamera((current) => zoomBattleCamera(current, current.zoom / 1.2, boardDimensions)); }}>−</button>
            <span>{Math.round(view.zoom * 100)}%</span>
            <button aria-label="放大战斗地图" disabled={view.zoom >= 3} onClick={() => { stopWheelZoom(); setHoverCell(null); setCamera((current) => zoomBattleCamera(current, current.zoom * 1.2, boardDimensions)); }}>＋</button>
            <button onClick={() => focusMap(0.5, 0.5, 1)}>全图</button>
            <button onClick={() => {
              const target = u ?? b.units.find((unit) => unit.side === b.playerSide && unit.state !== 8);
              if (target) focusMap((target.x + 0.5) / 32, (target.y + 0.5) / 32, BATTLE_DEFAULT_ZOOM);
            }}>本将</button>
          </div>
          <BattleMinimap battle={b} map={map} artwork={artwork} viewport={mapFrame} selected={selected}
            onFocus={(x, y) => focusMap(x, y, Math.max(BATTLE_DEFAULT_ZOOM, view.zoom))} />
          {hoverUnit && <div className="baye-unit-tooltip baye-battle-unit-tooltip" role="tooltip" aria-label={`${hoverUnit.name}武将简报`}
            style={{ left: tooltipLeft, top: tooltipTop, width: tooltipWidth }}>
            <div className="baye-battle-tooltip-identity">
              <OfficerAvatar name={hoverUnit.name} size={44} />
              <div><b>{hoverUnit.name}</b><small>{armsNames[hoverUnit.type]} · {hoverUnit.level}级</small></div>
              <span className={hoverUnit.side === b.playerSide ? 'ally' : 'enemy'}>{hoverUnit.side === b.playerSide ? '我军' : '敌军'}</span>
            </div>
            <div className="baye-hover-stats">
              <span>兵力<b>{hoverUnit.arms.toLocaleString()}</b></span>
              <span>技力<b>{hoverUnit.mp} / {hoverUnit.maxMp}</b></span>
              <span>武力<b>{hoverUnit.war}</b></span>
              <span>智力<b>{hoverUnit.iq}</b></span>
            </div>
            <div className="baye-battle-tooltip-status">{stateNames[hoverUnit.state]} · {hoverUnit.acted ? '今日已行动' : hoverUnit.origin ? '移动待提交' : '尚未行动'}</div>
            {mode === 'attack' && u && u.side !== hoverUnit.side && canAttack(u, hoverUnit) && <small>预计损兵 {Math.min(hoverUnit.arms, damage(b, u, hoverUnit)).toLocaleString()}</small>}
            {mode === 'skill' && u && skill && !skillError(b, u, skill, hoverUnit) && <small>计谋成功率 {formatSkillChance(skillSuccessChance(u, hoverUnit, skill))}</small>}
          </div>}
          {line && (
            <div
              className={`baye-battle-line ${line.kind}`}
              role="status"
              aria-live="polite"
            >
              <OfficerAvatar key={line.name} name={line.name} size={40} />
              <div className="baye-battle-line-body">
                <b>{line.name}</b>
                <p>{line.text}</p>
              </div>
            </div>
          )}
          {u && available && selectedInView && menu && !b.result && !pending && (
            <div
              ref={menuRef}
              className="baye-unit-command-menu"
              role="group"
              aria-label={`${u.name}的战场指令`}
              style={menuPosition}
              onKeyDown={(e) => {
                if (!["ArrowUp", "ArrowDown"].includes(e.key)) return;
                e.preventDefault();
                e.stopPropagation();
                const buttons = [
                  ...e.currentTarget.querySelectorAll<HTMLButtonElement>(
                    "button:not(:disabled)"
                  ),
                ];
                const index = buttons.findIndex(
                  (button) => button === document.activeElement
                );
                buttons[
                  (index + (e.key === "ArrowDown" ? 1 : -1) + buttons.length) %
                    buttons.length
                ]?.focus();
              }}
            >
              <div className="baye-command-menu-head">
                <BattleTroopIcon image={artwork?.units} type={u.type} size={22} />
                <b>{u.name}</b>
                <small>
                  {menu === "skills"
                    ? "选择计谋"
                    : u.origin
                    ? "移动后军令"
                    : "军令"}
                </small>
              </div>
              {menu === "commands" ? (
                <>
                  {commandControls}
                  <button className="baye-menu-back" onClick={cancel}>
                    取消 · Esc
                  </button>
                </>
              ) : (
                <>
                  <div className="baye-skills">
                    {skillIds(u).map((id) => {
                      const sk = data.skills.find((s) => s.id === id)!;
                      const err = skillError(b, u, id);
                      const gate = err && err !== "请选择目标" ? err : null;
                      return (
                        <div className="baye-skill-row" key={id}>
                        <button
                          disabled={!!gate}
                          onClick={() => {
                            setSkill(id);
                            setMenu(null);
                            if ([22, 30].includes(id)) {
                              issue({
                                kind: "skill",
                                id: u.officerId,
                                skill: id,
                              });
                              setMode("info");
                            }
                          }}
                        >
                          <span className="baye-skill-name"><SkillIcon id={id}/>{sk.name}</span>
                          <small>{gate ?? `${sk.ef.useMp} 技力`}</small>
                        </button>
                        <SkillHelp id={id} unavailable={gate}/>
                        </div>
                      );
                    })}
                  </div>
                  <button
                    className="baye-menu-back"
                    onClick={() => {
                      setMode("info");
                      setMenu("commands");
                    }}
                  >
                    ← 返回军令
                  </button>
                </>
              )}
            </div>
          )}

        </div>
        <aside className="baye-battle-panel">
          <div className="baye-panel-title">
            军令{u ? ` · ${u.name}` : ""} <small>{b.playerSide === 0 ? "我方进攻" : "我方防守"}</small>
          </div>
          {u ? (
            <>
              <div className="baye-general">
                <OfficerAvatar key={u.name} name={u.name} size={112} />
                <div>
                  <h3>{u.name}</h3>
                  <span>
                    <BattleTroopIcon image={artwork?.units} type={u.type} size={20} /> {armsNames[u.type]} ·
                    Lv{u.level} · <GameIcon name={unitStateIcons[u.state] ?? 'govern'} size={15} />{stateNames[u.state]}
                  </span>
                  <small>
                    {u.acted ? "今日已行动" : u.origin ? "移动待提交" : "待命"}
                  </small>
                </div>
              </div>
              <div className="baye-stats">
                <span>
                  <IconLabel label="武力" /><b>{u.war}</b>
                </span>
                <span>
                  <IconLabel label="智力" /><b>{u.iq}</b>
                </span>
                <span>
                  <IconLabel label="兵力" /><b>{shownArms(u)}</b>
                </span>
                <span>
                  <IconLabel label="技力" />
                  <b>
                    {u.mp}/{u.maxMp}
                  </b>
                </span>
                <span>
                  <IconLabel label="经验" /><b>{u.experience}/100</b>
                </span>
                <span>
                  <IconLabel label="移动" /><b>{u.state === 3 ? 1 : u.move}</b>
                </span>
              </div>
              <div
                className={`baye-terrain-defense ${
                  land(b, u) === 5 ? "in-city" : ""
                }`}
              >
                <div>
                  <span>
                    {land(b, u) === 5 ? "城池驻守" : "驻守地形"} ·{" "}
                    {terrainNames[land(b, u)]}
                  </span>
                  <strong>
                    防御 ×
                    {(data.constants.terrainDefence[land(b, u)] ?? 1).toFixed(
                      2
                    )}
                  </strong>
                </div>
                <p>
                  当前攻击力 <b>{attackPower(b, u).toLocaleString()}</b>
                </p>
                <p>
                  当前防御力 <b>{defence(b, u).toLocaleString()}</b>
                  {land(b, u) === 5 ? " · 城池地形加成 +50%" : ""}
                </p>
                {land(b, u) === 5 && (
                  <small>仅驻守城池格生效，周边部队不享受此加成。</small>
                )}
              </div>
              {mode === "attack" && (
                <p className="muted">
                  <span className="baye-attack-range-key">金色格为普攻范围，双剑标记为可攻击敌军。{u.type === 2 ? '弓兵不能攻击相邻格。' : ''}</span>
                  {b.units
                    .filter((t) => canAttack(u, t))
                    .map(
                      (t) =>
                        `${t.name} 预计−${Math.min(t.arms, damage(b, u, t))}`
                    )
                    .join(" · ") || "射程内暂无可攻击的敌军。"}
                </p>
              )}
              {mode === 'skill' && skill && ![22, 30].includes(skill) && <p className="muted baye-skill-target-key"><SkillIcon id={skill}/>紫色格为计谋范围，目标图标旁显示「{data.skills.find(s => s.id === skill)?.name}」的成功率。</p>}
            </>
          ) : (
            <p className="muted">
              点击待命部队直接行军；点自身或按 Esc 打开右侧军令，点击敌将查看情报。
            </p>
          )}
          <div className="baye-unit-list">
            {own.map((t) => (
              <button
                key={t.officerId}
                className={selected === t.officerId ? "active" : ""}
                onClick={() => selectUnit(t)}
              >
                <span className="baye-roster-name">
                  <BattleTroopIcon image={artwork?.units} type={t.type} size={18} />
                  {t.name}
                </span>
                <span>
                  {shownArms(t)}兵 · {t.acted ? "已动" : stateNames[t.state]}
                </span>
              </button>
            ))}
          </div>
          <details className="baye-troop-matchups">
            <summary>兵种克制 · 普攻倍率</summary>
            <p>骑兵克步兵、步兵克弓兵、弓兵克骑兵，攻击倍率均为 ×1.2。</p>
            <table>
              <caption>行：攻击方 · 列：防守方</caption>
              <thead>
                <tr><th scope="col">攻／守</th>{armsNames.map(name => <th key={name} scope="col">{name}</th>)}</tr>
              </thead>
              <tbody>
                {armsNames.map((name, attacker) => (
                  <tr key={name}>
                    <th scope="row">{name}</th>
                    {data.constants.subdue[attacker].map((multiplier, defender) => (
                      <td key={defender} className={multiplier > 1 ? 'is-strong' : multiplier < 1 ? 'is-weak' : undefined}>
                        {multiplier.toFixed(1)}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="muted">大于1为增伤，小于1为减伤。倍率作用于普攻的基础伤害，再加10点固定伤害；实际损兵还受兵力、攻防和地形影响。计谋按各自系数结算。</p>
          </details>
          <div
            className="baye-battle-log"
            aria-live="polite"
          >
            <h3>战报</h3>
            {b.logs.slice(-8).map((text, i) => (
              <p key={`${b.logs.length}-${i}`}>{text}</p>
            ))}
          </div>
        </aside>
      </div>
          <footer className="baye-footer baye-board-caption">
            <button disabled={!!pending || !!b.result || land(b, cursor) < 0} onClick={() => inspect(cursor)}>地形情报 I</button>
            <span
              style={{
                minWidth: 0,
                flex: "0 1 auto",
                overflow: "hidden",
                textOverflow: "ellipsis",
                marginLeft: 0,
              }}
            >
              {terrainNames[land(b, cursor)] ?? "无效地形"}{" "}
              {b.units
                .filter(
                  (t) => t.x === cursor.x && t.y === cursor.y && t.state !== 8
                )
                .map(
                  (t) =>
                    `${t.name} · ${armsNames[t.type]} · ${shownArms(t)}兵 · ${
                      stateNames[t.state]
                    }`
                )
                .join("")}{" "}
              · ({cursor.x},{cursor.y})
              {land(b, cursor) === 5 ? " · 城池防御 ×1.50" : ""}
            </span>
            {u && available && mode === "move" && !pending && !b.result && (
              <span
                style={{
                  display: "inline-flex",
                  gap: 6,
                  marginLeft: 8,
                  flexShrink: 0,
                }}
              >
                <button
                  style={{ fontSize: 12, padding: "2px 8px", height: 22 }}
                  onClick={() => {
                    issue({ kind: "wait", id: u.officerId });
                    setMode("info");
                    setMenu(null);
                  }}
                >
                  待机 W
                </button>
                <button
                  style={{ fontSize: 12, padding: "2px 8px", height: 22 }}
                  onClick={() => {
                    setMode("info");
                    setMenu("commands");
                  }}
                >
                  军令菜单 Esc
                </button>
              </span>
            )}
            <span style={{ flexShrink: 0 }}>
              {pending
                ? "演出播放中 · 点击或 Enter/Esc 跳过"
                : mode === "move"
                ? "左键落点行军 · 右键或 Esc 返回军令"
                : mode === "attack"
                ? "左键射程内敌军"
                : mode === "skill"
                ? "左键选择计谋目标"
                : "右键格子查看情报"}
            </span>
      </footer>
      {inspectCell && (
        <Dialog title={`战场情报 · (${inspectCell.x}, ${inspectCell.y})`} onClose={() => setInspectCell(null)} className="baye-inspect-dialog">
              {inspectedUnit && <><div className="baye-hover-heading">
                <OfficerAvatar name={inspectedUnit.name} size={40} />
                <BattleTroopIcon image={artwork?.units} type={inspectedUnit.type} size={23} />
                <b>{inspectedUnit.name}</b>
                <span
                  className={inspectedUnit.side === b.playerSide ? "" : "enemy"}
                >
                  {inspectedUnit.side === b.playerSide ? "我军" : "敌军"}
                </span>
              </div>
              <p>
                {armsNames[inspectedUnit.type]} · Lv{inspectedUnit.level} ·{" "}
                {stateNames[inspectedUnit.state]}
              </p>
              <div className="baye-hover-stats">
                <span>
                  兵力 <b>{shownArms(inspectedUnit).toLocaleString()}</b>
                </span>
                <span>
                  技力{" "}
                  <b>
                    {inspectedUnit.mp}/{inspectedUnit.maxMp}
                  </b>
                </span>
                <span>
                  武力 <b>{inspectedUnit.war}</b>
                </span>
                <span>
                  智力 <b>{inspectedUnit.iq}</b>
                </span>
              </div>
              <small>
                {inspectedUnit.acted
                  ? "今日已行动"
                  : inspectedUnit.origin
                  ? "移动待提交"
                  : "尚未行动"}
                {mode === "attack" && u && canAttack(u, inspectedUnit)
                  ? ` · 预计损兵 ${Math.min(
                      inspectedUnit.arms,
                      damage(b, u, inspectedUnit)
                    )}`
                  : ""}
                {mode === 'skill' && u && skill && !skillError(b, u, skill, inspectedUnit)
                  ? ` · 计谋成功率 ${formatSkillChance(skillSuccessChance(u, inspectedUnit, skill))}` : ''}
              </small></>}
              <TerrainDetails terrain={land(b, inspectCell)} selectedType={inspectedUnit?.type ?? u?.type} />
        </Dialog>
      )}
      {confirm && (
        <Dialog title="确认全军撤退？" onClose={() => setConfirm(false)}>
          <p>撤退按败方结算，武将可能被俘。</p>
          <div className="baye-actions">
            <button onClick={() => setConfirm(false)}>取消</button>
            <button
              className="danger"
              onClick={() => {
                setConfirm(false);
                issue({ kind: "retreat" });
              }}
            >
              确认撤退
            </button>
          </div>
        </Dialog>
      )}
      {help && (
        <Dialog title="战场帮助" onClose={() => setHelp(false)}>
          <p>滚轮或左上角按钮缩放，拖动战场平移；点击或拖动小地图快速定位，金色框表示当前视野。悬浮武将可查看头像与简报，「本将」或 S 返回当前武将。</p>
          <p>武将图标下方显示当前兵力，细横条表示相对开战时的兵力；技力在将领情报中查看。缩小查看全图时会简化非选中部队的标签。</p>
          <p>
            移动鼠标或方向键可在底栏查看当前格简报。空闲时右键格子，或点击「地形情报」或按 I，可查看武将与六兵种地形加成，左键选择武将、指令和目标，右键逐级取消：退出目标选择、撤销尚未提交的移动、关闭军令。每将每天移动一次，再攻击、施展计谋或待机；待机回复1点技力。
          </p>
          <p>
            点击待命的己方部队，直接显示可达格，左键落点行军；点击自身所在格或按 Esc / 右键，在部队右侧打开军令。行军后军令菜单在新位置弹出，提交行动前可撤销移动。
          </p>
          <p>
            攻方任一将领在行动后站城格即可获胜；攻方第一将被击溃即败；守方坚持至第31天获胜。
          </p>
          <p>
            城池格地形防御为平原的1.5倍。只有站在城池格的部队享受加成；计谋按各自的地形、兵种与天气系数结算。
          </p>
          <p>
            弓兵只能攻击曼哈顿距离恰好2的8格，不能攻击相邻格。智力决定防御力，天气影响计谋可用性与伤害。
          </p>
          <p>
            攻击在地图内展示突进、箭矢与受击效果，命中时显示损兵数字；升级和退场保留提示。演出期间点击战场或
            Enter/Esc 跳过，设置可关闭演出或加速。演出中刷新将回到行动前局面。
          </p>
          <p className="muted">
            H/F1 帮助 · S 本将 · Tab 切将 · M/A/T/W 军令 · E 结束回合 · R 撤退
          </p>
        </Dialog>
      )}
      {settings && (
        <Dialog title="战场设置" onClose={() => setSettings(false)}>
          {audioSettings}
          <label className="baye-field">
            <span>战斗动画 · 观看演出</span>
            <input
              type="checkbox"
              checked={animations}
              onChange={(e) => setAnimations(e.target.checked)}
            />
          </label>
          <label className="baye-field">
            <span>移动速度 · 快速</span>
            <input
              type="checkbox"
              checked={fast}
              onChange={(e) => setFast(e.target.checked)}
            />
          </label>
          <label className="baye-field">
            <span>敌军移动 · 观看过程</span>
            <input
              type="checkbox"
              checked={enemyMoves}
              onChange={(e) => setEnemyMoves(e.target.checked)}
            />
          </label>
          <p className="muted">
            战斗动画控制攻击/升级/退场演出与待行动波浪；关闭或系统减弱动态时即时结算，保留损兵与恢复数字。快速缩短演出时长。敌军移动关闭时敌方回合即时结算。演出期间点击战场或
            Enter/Esc 跳过；演出中刷新将回到行动前局面。
          </p>
        </Dialog>
      )}
      {dayTransition !== null && <BattleDayTransition key={dayTransition}
        day={dayTransition} weather={b.weather}
        city={data.cities.find(city => city.id === b.cityId + 1)?.name ?? '城池'}
        onComplete={finishDayTransition} />}
      {b.result && (
        <Dialog
          title={b.result.winner === b.playerSide ? "此战告捷" : "此战失利"}
        >
          <h3>{b.result.reason}</h3>
          <p>
            我军余粮 {b.food[b.playerSide]} ·
            参战将领按原版进行回城、俘虏和溃散结算。
          </p>
          <button className="primary" onClick={onFinish}>
            战后结算 · 继续月份
          </button>
        </Dialog>
      )}
    </div>
  );
}
