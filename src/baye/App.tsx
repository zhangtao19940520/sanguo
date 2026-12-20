import { CityName } from "./CityName";
import { cityMonthlyUpkeep } from "./upkeep";
import { CityNavigation } from "./CityNavigation";
import { GameTitle } from "../ui/GameTitle";
import { CloseButton } from "../ui/CloseButton";
import { CityHoldings } from "./CityHoldings";
import { ForceOverview } from "./ForceOverview";
import { CitySatrap, SatrapBadge, satrapFirst } from "./CitySatrap";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  data,
  newGame,
  selectable,
  here,
  freeOfficersHere,
  ruler,
  capacity,
  armsNames,
  cityStates,
} from "./data";
import { applyCommand, domesticLimitReason, labels } from "./strategy";
import { applyCommands } from "./commandBatch";
import { INSPECT_MONTHLY_LIMIT, RECRUIT_LIMIT, populationIncomeFactor, populationMonth, recruitQuota, recruitMax, recruitUnavailableReason } from "./population";
import { endMonth, finishBattle, chooseSuccessor, aiNoteRulers } from "./turn";
import { autoBattle, startBattle } from "./battle";
import { load, loadResume, save } from "./save";
import { SaveManager, type SaveMode } from "./SaveManager";
import { ImportSave } from "./ImportSave";
import { WorldMap } from "./WorldMap";
import { Dialog } from "./Dialog";
import { EliminationDialog } from "./EliminationDialog";
import { SeasonTransition, seasonIndex } from "./SeasonTransition";
import { CommandResult } from "./CommandResult";
import {
  commandEffect,
  commandReceipt,
  type CommandEffect,
  type CommandReceipt,
} from "./commandFeedback";
import { CommandPanel } from "./CommandPanel";
import { AllocatePanel } from "./AllocatePanel";
import { OrderReportBar } from "./OrderReportBar";
import { isCriticalReport, queueOrderReports, settledOwnershipReports, skipOrdinaryReports } from "./reportQueue";
import { SearchResultText } from './SearchResultText';
import { MilitaryReport } from "./MilitaryReport";
import { BattleScreen } from "./BattleScreen";
import { cityTier, tierNames } from "./art";
import { PeriodArt } from "./PeriodArt";
import { validateDefenders } from "./battleSetup";
import { OfficerAvatar } from "../ui/OfficerAvatar";
import type { Game, Officer, OrderKind, Command, Battle, OrderReport, IncomeEntry, DisasterEntry, Difficulty } from "./types";
import { TaxIcon, GrainIcon, DisasterIcon, disasterNames } from "./ReportIcons";
import { GameIcon, IconLabel, CityState, commandIcons, groupIcons } from "./GameIcon";
import { CityProgress } from "./CityProgress";
import { AudioSettings, useGameAudio, playGameCue } from "./GameAudio";
import { CorpsPanel } from "./CorpsPanel";
import { RulerSelection } from "./RulerSelection";
import { automaticDefense, corpsForCity, corpsName, incomeRows, policies, refreshCorps } from "./corps";
import { recentMilitaryLogs } from "./militaryMessages";
import { pickLine, playerTurnLines } from "./officerLines";
import "./baye.css";
type Panel =
  | { kind: "result"; receipt: CommandReceipt }
  | { kind: "allocate"; cityId: number }
  | { kind: "command"; command: OrderKind; cityId: number }
  | { kind: "city"; cityId: number; full?: boolean }
  | { kind: "save"; mode?: SaveMode }
  | { kind: "report" | "about" | "settings" | "forces" | "corps" }
  | null;
/* 逐势力显示策略提示；系统减弱动态时整段跳过。 */
const AI_NOTE_MS = 300;
const isSaveSuccess = (message: string) => message.startsWith("已保存至手动存档") || message === "已快速存档至档位1";
const wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
const groups: { name: string; note: string; commands: OrderKind[] }[] = [
  {
    name: "内政",
    note: "治城 · 理财 · 人才",
    commands: [
      "assart",
      "business",
      "search",
      "govern",
      "inspect",
      "surrender",
      "kill",
      "banish",
      "reward",
      "confiscate",
      "trade",
      "treat",
      "transport",
      "move",
    ],
  },
  {
    name: "外交",
    note: "离间 · 招揽 · 策反",
    commands: ["alienate", "canvass", "subvert", "induce"],
  },
  {
    name: "军备",
    note: "侦察 · 征兵 · 出征",
    commands: ["recon", "recruit", "allocate", "plunder", "battle"],
  },
  { name: "状态", note: "城池 · 武将 · 道具", commands: [] },
];
const officerColumns: { label: string; value: (officer: Officer) => string | number }[] = [
  { label: "武将", value: o => o.name },
  { label: "等级", value: o => o.level },
  { label: "武力", value: o => o.war },
  { label: "智力", value: o => o.iq },
  { label: "兵种", value: o => armsNames[o.armsType] },
  { label: "兵力 / 上限", value: o => o.arms },
  { label: "体力", value: o => o.thew },
  { label: "忠诚", value: o => o.devotion },
  { label: "年龄", value: o => o.age },
  { label: "装备", value: o => o.equip.map(id => data.goods.find(g => g.id === id)?.name ?? "").join(" / ") },
  { label: "行动", value: o => Number(o.acted) },
];
export function CityInfo({
  state: s,
  cityId,
  full = false,
  onClose,
  onCommand,
}: {
  state: Game;
  cityId: number;
  full?: boolean;
  onClose: () => void;
  onCommand: (k: OrderKind) => void;
}) {
  const [officerSort, setOfficerSort] = useState<{ column: number; ascending: boolean } | null>(null);
  const c = s.cities[cityId],
    own = c.forceId === s.playerForceId,
    show = full || own || c.forceId === null,
    people = satrapFirst(c, here(s, c)),
    captives = s.officers.filter(
      (o) => o.status === "captive" && o.cityId === cityId
    );
  const upkeep = cityMonthlyUpkeep(s, c);
  const sortedPeople = [...people];
  if (officerSort) {
    const column = officerColumns[officerSort.column];
    sortedPeople.sort((a, b) => {
      const av = column.value(a), bv = column.value(b);
      const comparison = typeof av === "number" && typeof bv === "number"
        ? av - bv
        : String(av).localeCompare(String(bv), "zh-CN");
      return officerSort.ascending ? comparison : -comparison;
    });
  }
  return (
    <Dialog
      title={`${c.name} · ${ruler(s, c.forceId)?.name ?? "空城"}`}
      headerExtra={<CitySatrap compact officer={people.find((o) => o.id === c.satrapId)} />}
      onClose={onClose}
      wide
    >
      {show ? (
        <>
          <div className="baye-city-development">
            <CityProgress city={c} kind="farming" />
            <CityProgress city={c} kind="commerce" />
            <CityProgress city={c} kind="population" showInfo />
          </div>
          <div className="baye-stats baye-city-stats">
            {[
              ["民忠", c.devotion],
              ["防灾", c.avoid],
              ["城市规模", tierNames[cityTier(c.population)]],
              ["人口收入系数", `${(populationIncomeFactor(c) * 100).toFixed(1)}%`],
              ["征兵剩余 / 总额", `${recruitMax(c).toLocaleString()} / ${Math.min(recruitQuota(c), RECRUIT_LIMIT).toLocaleString()}`],
              ["出巡迁入剩余", `${INSPECT_MONTHLY_LIMIT - populationMonth(c).inspectGains} / ${INSPECT_MONTHLY_LIMIT} 次`],
              ["金钱", c.money],
              ["粮食", c.food],
              ["预备役", c.reserve],
              ["状态", cityStates[c.state]],
            ].map(([k, v]) => (
              <span key={k} className={k === "征兵剩余 / 总额" ? "baye-recruit-stat" : undefined}>
                <IconLabel label={String(k)} state={c.state} />
                {k === "征兵剩余 / 总额" ? (
                  <b className="baye-recruit-stat-value">
                    <span>{v}</span>
                    <small className={`baye-recruit-once-tag${populationMonth(c).recruited > 0 ? " is-used" : ""}`}
                      title={populationMonth(c).recruited > 0 ? `本月已征 ${populationMonth(c).recruited.toLocaleString()} 人，下月恢复` : `每城每月只能征兵一次，单次最多${RECRUIT_LIMIT}人；可征人数同时受人口、民忠、金钱和预备役容量限制`}>
                      {populationMonth(c).recruited > 0 ? `已征 ${populationMonth(c).recruited.toLocaleString()}` : "限一次"}
                    </small>
                  </b>
                ) : k === "金钱" || k === "粮食" ? (
                  <b className="baye-resource-balance">
                    <span>{v}</span>
                    <small title={k === "金钱" ? "每名在任武将每月工资5钱" : "驻军兵力与预备役合计，每50兵每月消耗1粮（向下取整）"}>
                      −{(k === "金钱" ? upkeep.money : upkeep.food).toLocaleString()} / 月
                    </small>
                  </b>
                ) : <b>{v}</b>}
              </span>
            ))}
          </div>
        </>
      ) : (
        <p className="muted">敌城物资未知，可从己方城池下达侦察指令。</p>
      )}
      <div className="baye-officer-list-heading">
        <h4>在任武将 {people.length}</h4>
        <span className="baye-city-free-count" title="本城已登场、尚未招揽的在野武将；不含未登场武将和俘虏">
          <GameIcon name="search" size={16} />在野武将 <b>{freeOfficersHere(s, cityId).length}</b>
        </span>
        {officerSort && <button type="button" onClick={() => setOfficerSort(null)}>恢复默认排序</button>}
      </div>
      <div className="baye-table-wrap">
        <table className="baye-table">
          <thead>
            <tr>
              {officerColumns.map((column, index) => {
                const active = officerSort?.column === index;
                const sortable = show || column.label !== "兵力 / 上限";
                return (
                  <th key={column.label} scope="col" aria-sort={active ? officerSort.ascending ? "ascending" : "descending" : "none"}>
                    {sortable ? <button type="button" className="baye-officer-sort"
                      title={`按${column.label}排序，再次点击切换方向`}
                      onClick={() => setOfficerSort({
                        column: index,
                        ascending: active ? !officerSort.ascending : ["武将", "兵种", "装备"].includes(column.label),
                      })}>
                      {column.label}<span aria-hidden="true">{active ? officerSort.ascending ? "↑" : "↓" : "↕"}</span>
                    </button> : column.label}
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {sortedPeople.map((o) => (
              <tr key={o.id}>
                <td>
                  <span className="baye-name">
                    <OfficerAvatar name={o.name} />
                    {o.name}
                    {o.id === c.satrapId && <SatrapBadge />}
                  </span>
                </td>
                <td>{o.level}</td>
                <td>{o.war}</td>
                <td>{o.iq}</td>
                <td>{armsNames[o.armsType]}</td>
                <td>{show ? `${o.arms} / ${capacity(o)}` : "未知"}</td>
                <td>{o.thew}</td>
                <td className="baye-officer-loyalty" style={{ color: `hsl(${Math.max(0, Math.min(120, (o.devotion - 50) * 2.4))} 65% 68%)` }}>
                  {o.devotion}
                </td>
                <td>{o.age}</td>
                <td>
                  {o.equip
                    .map((id) => data.goods.find((g) => g.id === id)?.name)
                    .join(" / ") || "无"}
                </td>
                <td>{o.acted ? "已下令" : "待命"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {own && <CityHoldings city={c} captives={captives} onCommand={onCommand} />}
    </Dialog>
  );
}
export default function BayeApp({
  initialGame = null,
}: {
  initialGame?: Game | null;
}) {
  const [screen, setScreen] = useState<"menu" | "period" | "force" | "game">(
      initialGame ? "game" : "menu"
    ),
    [period, setPeriod] = useState("1"),
    [state, setState] = useState<Game | null>(initialGame),
    [selected, setSelected] = useState<number | null>(null),
    [group, setGroup] = useState<number | null>(null),
    /* 四门浮层开关：指令回报关闭后自动收起；再点城/1–4/切城重开。 */
    [menuOpen, setMenuOpen] = useState(true),
    [monthShortcut, setMonthShortcut] = useState<{ left: number; top: number } | null>(null),
    [panel, setPanel] = useState<Panel>(null),
    [toast, setToast] = useState(""),
    [confirm, setConfirm] = useState<{ text: string; run: () => void } | null>(
      null
    ),
    [showLogs, setShowLogs] = useState(false),
    [roads, setRoads] = useState(true),
    [battleReady, setBattleReady] = useState(false),
    [defenders, setDefenders] = useState<number[]>([]),
    [reports, setReports] = useState<OrderReport[]>([]),
    [reportTotal, setReportTotal] = useState(0),
    [income, setIncome] = useState<IncomeEntry[] | null>(null),
    [disasters, setDisasters] = useState<DisasterEntry[] | null>(null),
    [aiNote, setAiNote] = useState<string | null>(null),
    [advancing, setAdvancing] = useState(false);
  const [seasonTransition, setSeasonTransition] = useState<{ year: number; month: number } | null>(null);
  const [playerTurnNote, setPlayerTurnNote] = useState<{ name: string; text: string } | null>(null);
  const finishSeasonTransition = useCallback(() => setSeasonTransition(null), []);
  // 游戏进行期间，关闭、刷新或离开网页时由浏览器弹出确认提示。
  useEffect(() => {
    if (screen !== "game") return;
    const confirmLeave = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = true;
    };
    window.addEventListener("beforeunload", confirmLeave);
    return () => window.removeEventListener("beforeunload", confirmLeave);
  }, [screen]);
  /* ref 同步防重入：E 键连发/双击在渲染提交前也进不来。 */
  const advancingRef = useRef(false);
  const audio = useGameAudio(screen !== "game" ? "menu" : state?.phase === "battle" ? "battle" : "strategy", toast);
  const announce = (error: string | null) => {
    if (error) setToast(error);
  };
  const commit = (s: Game, autosave = false) => {
    refreshCorps(s);
    setState(s);
    if (autosave) announce(save(s));
  };
  const commitTurn = (s: Game) => {
    if (state && s.over === "playing" &&
      seasonIndex(state.month) !== seasonIndex(s.month)) {
      setSeasonTransition({ year: s.year, month: s.month });
    }
    if (s.phase === "orders" && s.over === "playing") {
      const officers = s.officers.filter(o => o.forceId === s.playerForceId && o.status === "active");
      const officer = officers[Math.floor(Math.random() * officers.length)];
      setPlayerTurnNote(officer ? { name: officer.name, text: pickLine(playerTurnLines) } : null);
    }
    commit(s, s.phase === "orders" && s.over === "playing");
  };
  const start = (id: number, difficulty: Difficulty) => {
    const s = newGame(period, id, Math.floor(Math.random() * 0x7fffffff), difficulty);
    commit(s, true);
    setScreen("game");
    setSelected(null);
    setGroup(null);
    setMenuOpen(true);
    setPanel(null);
    setReports([]);
    setReportTotal(0);
    setIncome(null);
    setDisasters(null);
    setPlayerTurnNote(null);
  };
  /* 回报弹窗使用独立队列，消息正文也会记录在游戏日志中。 */
  const finishReports = () => {
    setReportTotal(0);
  };
  const advanceReport = () => {
    const rest = reports.slice(1);
    setReports(rest);
    if (!rest.length) finishReports();
  };
  const skipReports = () => {
    const remaining = skipOrdinaryReports(reports);
    setReports(remaining);
    if (!remaining.length) finishReports();
  };
  const queueReports = (list: OrderReport[], settled: Game) => {
    if (list.length) {
      setReports((q) => queueOrderReports(q, settledOwnershipReports(list, settled)));
      setReportTotal((t) => t + list.length);
    }
  };
  const issue = (c: Command) => {
    if (!state) return;
    const list: OrderReport[] = [];
    const result = applyCommand(state, c, list);
    if (result.error) {
      setToast(result.error);
      return;
    }
    commit(result.state);
    if (list.length) {
      setToast("");
      setPanel(null);
      queueReports(list, result.state);
      return;
    }
    if (c.kind === "recon")
      setPanel({ kind: "city", cityId: c.targetId!, full: true });
    else {
      setToast("");
      setPanel({
        kind: "result",
        receipt: commandReceipt(
          state,
          result.state,
          [c],
          [commandEffect(state, result.state, c)]
        ),
      });
    }
  };
  const issueMany = (commands: Command[]) => {
    if (!state) return;
    const result = applyCommands(state, commands);
    if (!result.executed.length) {
      setToast(result.skipped[0]?.error ?? "请选择执行武将");
      return;
    }
    commit(result.state);
    setToast("");
    setPanel({
      kind: "result",
      receipt: commandReceipt(
        state,
        result.state,
        result.executed,
        result.effects,
        result.skipped
      ),
    });
  };
  /* 分配兵力：草稿命令先减后增顺序提交，一次 commit + 一张汇总回报。 */
  const issueAllocate = (commands: Command[]) => {
    if (!state) return;
    let cur = state;
    const executed: Command[] = [],
      effects: CommandEffect[] = [];
    for (const c of commands) {
      const r = applyCommand(cur, c);
      if (r.error) {
        setToast(r.error);
        return;
      }
      effects.push(commandEffect(cur, r.state, c));
      executed.push(c);
      cur = r.state;
    }
    if (!executed.length) return;
    commit(cur);
    setToast("");
    setPanel({
      kind: "result",
      receipt: commandReceipt(state, cur, executed, effects),
    });
  };
  const nextMonth = async () => {
    if (
      !state ||
      state.phase !== "orders" ||
      state.over !== "playing" ||
      seasonTransition ||
      advancingRef.current
    )
      return;
    advancingRef.current = true;
    setMonthShortcut(null);
    setAdvancing(true);
    setSelected(null);
    setGroup(null);
    setMenuOpen(true);
    setPanel(null);
    setBattleReady(false);
    try {
      /* 原版节奏：先逐势力提示「XX 策略中……」，再执行电脑策略与命令队列。
         演出为纯 UI，不改状态与 RNG；await 让出主线程，提示条逐条可见。 */
      if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
        for (const name of aiNoteRulers(state)) {
          setAiNote(name);
          await wait(AI_NOTE_MS);
        }
        setAiNote(null);
        await wait(0);
      }
      const list: OrderReport[] = [],
        inc: IncomeEntry[] = [],
        dis: DisasterEntry[] = [];
      const s = endMonth(state, list, inc, dis);
      commitTurn(s);
      setIncome(inc.length ? inc : null);
      setDisasters(dis.length ? dis : null);
      queueReports(list, s);
    } finally {
      advancingRef.current = false;
      setAdvancing(false);
    }
  };
  /* 战斗演出在 BattleScreen 内先播放后提交；此处仅落库新局面。 */
  const commitBattle = (next: Battle) => {
    if (!state) return;
    commit({ ...state, battle: next });
  };
  const afterBattle = () => {
    if (!state) return;
    const list: OrderReport[] = [],
      inc: IncomeEntry[] = [],
      dis: DisasterEntry[] = [];
    const s = finishBattle(state, list, inc, dis);
    setBattleReady(false);
    commitTurn(s);
    setIncome(inc.length ? inc : null);
    setDisasters(dis.length ? dis : null);
    queueReports(list, s);
  };
  const close = () => setPanel(null);
  /* 指令完毕：关闭成果/侦察回报时四门浮层自动收起；
     城仍选中（侧栏数值保留便于核对效果），再点城即重开。 */
  const closeAndCollapse = () => {
    setPanel(null);
    setGroup(null);
    setMenuOpen(false);
  };
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(""), isSaveSuccess(toast) ? 2500 : 5000);
    return () => clearTimeout(t);
  }, [toast]);
  useEffect(() => {
    if (!state?.battle) return;
    setDefenders(
      state.battle.units
        .filter((u) => u.side === 1 && u.state !== 8)
        .map((u) => u.officerId)
    );
  }, [state?.battle?.cityId, state?.cursor]);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement;
      const k = e.key.toLowerCase();
      /* 月末策略演出期间屏蔽全部快捷键（含存读档），防止演出中途替换状态。
         读 ref：键盘监听在被动 effect 中重注册，渲染态可能滞后一帧。 */
      if (advancingRef.current || seasonTransition) {
        e.preventDefault();
        return;
      }
      /* 回报队列活跃时只响应确认/跳过，屏蔽其余战略快捷键。 */
      if (reports.length) {
        if (isCriticalReport(reports[0])) return;
        if (k === "escape") {
          e.preventDefault();
          skipReports();
        } else if ((k === "enter" || k === " ") && !el?.closest("button")) {
          e.preventDefault();
          advanceReport();
        }
        return;
      }
      if (
        panel ||
        confirm ||
        income ||
        disasters ||
        playerTurnNote ||
        state?.phase === "battle" ||
        state?.phase === "succession"
      )
        return;
      if (el?.closest("input,select,textarea")) return;
      if (k === "escape") {
        if (monthShortcut) setMonthShortcut(null);
        else if (group !== null) setGroup(null);
        else if (selected !== null) setSelected(null);
        else if (screen === "force") setScreen("period");
        else if (screen === "period") setScreen("menu");
        return;
      }
      if (screen !== "game" || !state) return;
      if (k === "f5") {
        e.preventDefault();
        const err = save(state, 1);
        if (err) announce(err);
        else setToast("已快速存档至档位1");
      }
      if (k === "f9") {
        e.preventDefault();
        setConfirm({
          text: "读取快速存档？当前未保存的进度会丢失。",
          run: () => {
            const s = load(1);
            if (s) {
              commit(s);
              setSelected(null);
              setGroup(null);
              setMenuOpen(true);
              setToast("已读取快速存档");
            } else setToast("没有有效的v2快速存档");
          },
        });
      }
      if (k === "e") {
        e.preventDefault();
        nextMonth();
      }
      if (k === "s") {
        e.preventDefault();
        setRoads((v) => !v);
      }
      if ((k === "h" || k === "f1") && selected !== null) {
        e.preventDefault();
        setPanel({ kind: "city", cityId: selected });
      }
      if (k === "l") {
        e.preventDefault();
        setPanel({ kind: "report" });
      }
      if (k === "tab") {
        e.preventDefault();
        const list = state.cities.filter(
            (c) => c.forceId === state.playerForceId
          ),
          i = list.findIndex((c) => c.id === selected);
        setSelected(list[(i + 1) % list.length]?.id ?? null);
        setGroup(null);
        setMenuOpen(true);
      }
      if (["1", "2", "3", "4"].includes(k) && selected !== null) {
        e.preventDefault();
        setMenuOpen(true);
        if (k === "4") setPanel({ kind: "city", cityId: selected });
        else setGroup(+k - 1);
      }
      if ((k === "arrowup" || k === "arrowdown") && group !== null) {
        e.preventDefault();
        const list = [
            ...document.querySelectorAll<HTMLButtonElement>(
              "[data-city-commands] button:not(:disabled)"
            ),
          ],
          i = list.findIndex((b) => b === document.activeElement);
        list[
          (i + (k === "arrowdown" ? 1 : -1) + list.length) % list.length
        ]?.focus();
        return;
      }
      if (
        k === "enter" &&
        selected !== null &&
        state.cities[selected].forceId === state.playerForceId &&
        !el?.closest("button")
      ) {
        e.preventDefault();
        document
          .querySelector<HTMLButtonElement>(
            ".baye-city-groups button,[data-city-commands] button"
          )
          ?.focus();
        return;
      }
      if (k.startsWith("arrow")) {
        e.preventDefault();
        const from = state.cities[selected ?? 0],
          dx = k === "arrowright" ? 1 : k === "arrowleft" ? -1 : 0,
          dy = k === "arrowdown" ? 1 : k === "arrowup" ? -1 : 0;
        const list = state.cities
          .filter((c) => (c.x - from.x) * dx + (c.y - from.y) * dy > 0)
          .sort(
            (a, b) =>
              Math.hypot(a.x - from.x, a.y - from.y) -
              Math.hypot(b.x - from.x, b.y - from.y)
          );
        if (list.length) {
          setSelected(list[0].id);
          setGroup(null);
          setMenuOpen(true);
        }
      }
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  });
  const selectCity = (id: number) => {
    setMonthShortcut(null);
    setSelected(id);
    setGroup(null);
    setMenuOpen(true);
    if (state?.cities[id].forceId !== state?.playerForceId)
      setPanel({ kind: "city", cityId: id });
  };
  const heading = (
    <>
      <div className="menu-kicker">
        <span />
        步步高经典 · 当代重制
        <span />
      </div>
      <GameTitle />
      <p className="muted">山河为局　·　执子定天下</p>
      <div className="menu-divider">
        <span>✦</span>
      </div>
    </>
  );
  let content;
  if (screen === "menu")
    content = (
      <div className="menu baye-menu">
        {heading}
        <button className="primary" onClick={() => setScreen("period")}>
          <GameIcon name="crown" />新君登基
        </button>
        <button
          disabled={!loadResume()}
          onClick={() => {
            const s = loadResume();
            if (s) {
              commit(s);
              setScreen("game");
            }
          }}
        >
          <GameIcon name="battle" />重返沙场
        </button>
        <ImportSave slot={1} confirm={setConfirm} notify={setToast} onImported={s => {
          commit(s);
          setPeriod(s.period);
          setScreen("game");
          setSelected(null);
          setGroup(null);
          setPanel(null);
          setReports([]);
          setReportTotal(0);
          setIncome(null);
          setDisasters(null);
          setToast("已导入手动档位1并恢复征程");
        }} />
        <div className="baye-menu-secondary">
          <button onClick={() => setPanel({ kind: "settings" })}><GameIcon name="settings" size={17} />游戏设置</button>
          <button onClick={() => setPanel({ kind: "about" })}><GameIcon name="officer" size={17} />制作群组</button>
        </div>
        <div className="menu-footnote">四大剧本　/　三十八城　/　原版规则</div>
      </div>
    );
  else if (screen === "period")
    content = (
      <div
        className="select baye-select baye-new-reign"
        onContextMenu={(e) => {
          e.preventDefault();
          playGameCue('cancel');
          setScreen("menu");
        }}
      >
        <div className="baye-reign-nav">
          <button onClick={() => setScreen("menu")}>← 返回主菜单</button>
          <span className="baye-reign-brand"><GameIcon name="crown" size={18} />新君登基</span>
          <ol className="baye-reign-steps" aria-label="开局步骤">
            <li aria-current="step"><span>壹</span>选择时代</li>
            <li><span>贰</span>选择君主</li>
          </ol>
        </div>
        <div className="baye-reign-heading">
          <span className="baye-reign-eyebrow">四卷风云 · 由此展开</span>
          <h1>选择时代</h1>
          <p>择一段乱世，书写你的天下。</p>
        </div>
        <div className="baye-periods">
          {Object.entries(data.periods).map(([id, p], i) => (
            <button
              key={id}
              className="baye-period"
              onClick={() => {
                setPeriod(id);
                setScreen("force");
              }}
            >
              <span className="baye-period-number" aria-hidden="true">卷{["一", "二", "三", "四"][i]}</span>
              <PeriodArt id={id} />
              <span className="baye-period-year">公元 {p.start_year} 年</span>
              <h2>{p.period_name}</h2>
              <p>
                {
                  [
                    "汉室倾颓，群雄并起",
                    "中原逐鹿，英雄争先",
                    "赤壁鏖兵，天下三分",
                    "鼎足而立，再定乾坤",
                  ][i]
                }
              </p>
              <small>{selectable(id).length} 位可选君主 <span>·</span> 三十八城</small>
              <span className="baye-period-enter">进入此时代 <span aria-hidden="true">↗</span></span>
            </button>
          ))}
        </div>
        <footer className="baye-reign-footer"><span>山河为局，执子定天下</span><span>点击时代展开 <i /> 右键 / Esc 返回</span></footer>
      </div>
    );
  else if (screen === "force")
    content = (
      <div
        className="select baye-select baye-new-reign"
        onContextMenu={(e) => {
          e.preventDefault();
          playGameCue('cancel');
          setScreen("period");
        }}
      >
        <div className="baye-reign-nav">
          <button onClick={() => setScreen("period")}>← 重选时代</button>
          <span className="baye-reign-brand"><GameIcon name="crown" size={18} />新君登基</span>
          <ol className="baye-reign-steps" aria-label="开局步骤">
            <li className="is-complete"><span>壹</span>选择时代</li>
            <li aria-current="step"><span>贰</span>选择君主</li>
          </ol>
        </div>
        <div className="baye-reign-era">
          <PeriodArt id={period} />
          <div className="baye-reign-era-copy">
            <span className="baye-reign-eyebrow">公元 {data.periods[period as keyof typeof data.periods].start_year} 年 · {data.periods[period as keyof typeof data.periods].period_name}</span>
            <h1>选择君主</h1>
            <p>天下英雄，谁主沉浮？览一方领地，择一位君主。</p>
          </div>
          <span className="baye-reign-era-count"><b>{selectable(period).length}</b>位君主待君执掌</span>
        </div>
        <RulerSelection key={period} period={period} onStart={start} />
        <footer className="baye-reign-footer"><span>一方山河，一段霸业</span><span>选择君主后确认开局 <i /> 右键 / Esc 返回</span></footer>
      </div>
    );
  else if (!state) content = null;
  else if (state.phase === "battle" && state.battle) {
    const b = state.battle;
    const defenseError =
      b.playerSide === 1 ? validateDefenders(state, b.cityId, defenders) : null;
    const enterBattle = (automatic: boolean) => {
      if (defenseError) {
        announce(defenseError);
        return;
      }
      const initial =
        b.playerSide === 1
          ? startBattle(state, state.orders[state.cursor - 1], defenders)
          : b;
      commit({ ...state, battle: automatic ? autoBattle(initial) : initial });
      setBattleReady(true);
    };
    content =
      battleReady || b.result ? (
        <BattleScreen
          battle={b}
          onCommit={commitBattle}
          onError={announce}
          onFinish={afterBattle}
          audioSettings={<AudioSettings audio={audio} />}
        />
      ) : (
        <div className="menu baye-menu">
          {heading}
          <h2>
            {state.cities[b.cityId].name}之战 ·{" "}
            {b.playerSide === 0 ? "我军进攻" : "敌军来袭"}
          </h2>
          <p className="muted">
            每方最多十将 · 攻方主将被击溃即败 · 第31天守方胜
          </p>
          {b.playerSide === 1 && (
            <>
              <div className="baye-defense-toolbar">
                <span>已选 {defenders.length}/10 将</span>
                <button
                  onClick={() =>
                    setDefenders(
                      here(state, state.cities[b.cityId])
                        .filter((o) => o.arms > 0 && o.thew > 0)
                        .slice(0, 10)
                        .map((o) => o.id)
                    )
                  }
                >
                  全选（最多10将）
                </button>
                <button
                  disabled={!defenders.length}
                  onClick={() => setDefenders([])}
                >
                  取消全选
                </button>
              </div>
              <div className="baye-defenders">
                {satrapFirst(state.cities[b.cityId], here(state, state.cities[b.cityId])).map((o) => (
                  <label key={o.id}>
                    <input
                      type="checkbox"
                      checked={defenders.includes(o.id)}
                      disabled={
                        !defenders.includes(o.id) &&
                        (defenders.length >= 10 || o.arms === 0 || o.thew === 0)
                      }
                      onChange={(e) =>
                        setDefenders(
                          e.target.checked
                            ? [...defenders, o.id]
                            : defenders.filter((id) => id !== o.id)
                        )
                      }
                    />
                    {o.name} {o.id === state.cities[b.cityId].satrapId && <SatrapBadge />} · {o.arms}兵
                  </label>
                ))}
              </div>
              {defenseError && <p role="status">{defenseError}</p>}
            </>
          )}
          <button
            className="primary"
            disabled={!!defenseError}
            onClick={() => enterBattle(false)}
          >
            亲自指挥
          </button>
          <button disabled={!!defenseError} onClick={() => enterBattle(true)}>
            自动战斗
          </button>
          <small className="muted">
            战斗期间不存档，刷新将恢复最后月度存档。
          </small>
        </div>
      );
  } else {
    const force = ruler(state, state.playerForceId)!,
      r = state.officers.find((o) => o.id === force.rulerId)!,
      my = state.cities.filter((c) => c.forceId === state.playerForceId),
      c = selected !== null ? state.cities[selected] : null;
    const cityOfficers = c?.forceId === state.playerForceId ? here(state, c) : [];
    const cityArms = cityOfficers.reduce((sum, officer) => sum + officer.arms, 0);
    const cityCorps = c ? corpsForCity(state, c) : undefined;
    const hasCaptives = c
      ? state.officers.some((o) => o.status === "captive" && o.cityId === c.id)
      : false;
    /* 四门大菜单：锚定地图所选城右侧的浮层（WorldMap 定位）；
       指令回报关闭后 menuOpen=false 自动收起。 */
    const cityMenu =
      c && c.forceId === state.playerForceId && menuOpen ? (
        group === null ? (
          <div className="baye-city-groups">
            {groups.map((g, i) => (
              <button
                key={g.name}
                onClick={() =>
                  i === 3
                    ? setPanel({ kind: "city", cityId: c.id })
                    : setGroup(i)
                }
              >
                <span className="baye-menu-emblem" data-group={i}>
                  <GameIcon name={groupIcons[i]} size={26} />
                </span>
                <span className="baye-menu-copy">
                  <b>{g.name}</b>
                  <small>{g.note}</small>
                </span>
              </button>
            ))}
          </div>
        ) : (
          <>
            <button className="baye-back" onClick={() => setGroup(null)}>
              ← {groups[group].name} / 返回四门
            </button>
            <div className="baye-orders-grid" data-city-commands>
              {groups[group].commands.map((k) => {
                const disabledReason =
                  domesticLimitReason(c, k) ??
                  (k === "surrender" && !hasCaptives
                    ? "本城没有可招降的俘虏"
                    : null);
                return (
                  <button
                    key={k}
                    disabled={!!disabledReason}
                    title={disabledReason ?? undefined}
                    onClick={() =>
                      setPanel(
                        k === "allocate"
                          ? { kind: "allocate", cityId: c.id }
                          : {
                              kind: "command",
                              command: k,
                              cityId: c.id,
                            }
                      )
                    }
                  >
                    <GameIcon name={commandIcons[k]} />
                    {labels[k]}
                  </button>
                );
              })}
            </div>
          </>
        )
      ) : null;
    content = (
      <div
        className="game baye-game"
        data-advancing={advancing ? "" : undefined}
        onPointerDownCapture={(e) => {
          if (e.button === 0 && !(e.target as HTMLElement).closest('.baye-month-shortcut'))
            setMonthShortcut(null);
        }}
        onContextMenu={(e) => {
          e.preventDefault();
          if (panel || confirm || income || disasters || reports.length || advancingRef.current) return;
          playGameCue('cancel');
          if (group !== null) setGroup(null);
          else if (selected !== null) setSelected(null);
          else if (state.phase === "orders" && state.over === "playing") {
            setMonthShortcut({
              left: Math.max(4, Math.min(e.clientX + 12, window.innerWidth - 200)),
              top: Math.max(4, Math.min(e.clientY - 24, window.innerHeight - 158)),
            });
          }
        }}
      >
        <header className="topbar">
          <b>
            {state.year}年{state.month}月
          </b>
          <div className="topbar-force">
            <OfficerAvatar key={r.name} name={r.name} size={40} />
            <div className="topbar-ruler">
              <span className="topbar-caption"><GameIcon name="crown" size={15} />君主</span>
              <span>{r.name}</span>
            </div>
            <div className="topbar-stat">
              <span className="topbar-caption"><GameIcon name="domestic" size={15} />城池</span>
              <span>{my.length} / 38</span>
            </div>
            <div className="topbar-stat">
              <span className="topbar-caption"><GameIcon name="officer" size={15} />武将</span>
              <span>{state.officers.filter((o) => o.forceId === state.playerForceId && o.status === "active").length} 人</span>
            </div>
            <div className="topbar-stat">
              <span className="topbar-caption"><GameIcon name="reserve" size={15} />全军兵力</span>
              <span>
                {(
                  state.officers
                    .filter(
                      (o) =>
                        o.forceId === state.playerForceId &&
                        o.status === "active"
                    )
                    .reduce((v, o) => v + o.arms, 0) +
                  my.reduce((v, c) => v + c.reserve, 0)
                ).toLocaleString()}
              </span>
            </div>
          </div>
          <div className="baye-header-city" aria-label={c?.forceId === state.playerForceId ? `${c.name}城池概况` : undefined} aria-hidden={c?.forceId !== state.playerForceId}>
          {c?.forceId === state.playerForceId && (
            <>
              <CitySatrap compact officer={cityOfficers.find((o) => o.id === c.satrapId)} />
              <div className="baye-header-city-details">
              <div className="baye-header-city-title"><b>{c.name}</b><CityState state={c.state} />{cityCorps && <small title={`${policies[cityCorps.policy]} · 月末自动执行 · ${automaticDefense(state, c) ? '自动守城' : '亲自指挥'}`}>{corpsName(cityCorps.id)} · 已委任</small>}</div>
              <div className="baye-header-city-stats">
                <span><IconLabel label="金钱" /><strong>{c.money.toLocaleString()}</strong></span>
                <span><IconLabel label="粮草" /><strong>{c.food.toLocaleString()}</strong></span>
                <span>武将 <strong>{cityOfficers.length}</strong> · 待命 <strong>{cityOfficers.filter((o) => !o.acted).length}</strong></span>
                <span>驻军 <strong>{cityArms.toLocaleString()}</strong> · 预备役 <strong>{c.reserve.toLocaleString()}</strong></span>
              </div>
              </div>
            </>
          )}
          </div>
          <div className="baye-header-actions">
          <span className="muted baye-queue">
            本月已下令 {state.orders.length}
          </span>
          <button
            className="primary"
            onClick={nextMonth}
            disabled={
              advancing ||
              state.phase !== "orders" ||
              state.over !== "playing"
            }
          >
            <GameIcon name="calendar" size={18} />结束月份 E
          </button>
          <button title="军团" aria-label="军团" disabled={advancing || state.phase !== "orders" || state.over !== "playing"} onClick={() => setPanel({ kind: "corps" })}><GameIcon name="officer" size={18} /><span className="baye-header-action-label">军团</span></button>
          <button title="势力总览" aria-label="势力总览" onClick={() => setPanel({ kind: "forces" })}><GameIcon name="diplomacy" size={18} /><span className="baye-header-action-label">势力总览</span></button>
          <button title="存档管理" aria-label="存档管理" onClick={() => setPanel({ kind: "save" })}><GameIcon name="archive" size={18} /><span className="baye-header-action-label">存档管理</span></button>
          <button title="菜单" aria-label="菜单" onClick={() => setPanel({ kind: "settings" })}><GameIcon name="settings" size={18} /><span className="baye-header-action-label">菜单</span></button>
          </div>
        </header>
        <main className="baye-strategy">
          <section className="baye-world">
            <WorldMap
              roads={roads}
              state={state}
              selected={selected}
              onSelect={selectCity}
              onBlank={() => {
                setSelected(null);
                setGroup(null);
              }}
              cityMenu={cityMenu}
            />
            {aiNote && (
              <div className="baye-ai-note" role="status" aria-live="polite">
                {aiNote} 策略中……
              </div>
            )}
          </section>
          <aside className="baye-sidebar">
            <div className="baye-sidebar-content">
            {c && c.forceId === state.playerForceId ? (
              <>
                <div className="baye-panel-title">
                  <b><CityName city={c} /></b>
                  <CloseButton
                    label="关闭城池面板"
                    onClick={() => {
                      setSelected(null);
                      setGroup(null);
                    }}
                  />
                </div>
                <div className="baye-city-summary">
                  <div className="baye-city-summary-info">
                    <CityState state={c.state} />
                    <span className="baye-city-summary-count">· {here(state, c, true).length}/{here(state, c).length} 将待命</span>
                    {here(state, c, true).length === 0 && (
                      <span className="baye-city-action-badge is-done" title="本城没有待命武将，已下令或没有驻将">✓ 无待命</span>
                    )}
                  </div>
                  <button
                    onClick={() => setPanel({ kind: "city", cityId: c.id })}
                  >
                    <GameIcon name="status" size={16} />详情
                  </button>
                </div>
                <div className="baye-stats">
                  <span>
                    <IconLabel label="金钱" /><b>{c.money}</b>
                  </span>
                  <span>
                    <IconLabel label="粮草" /><b>{c.food}</b>
                  </span>
                  <CityProgress city={c} kind="farming" compact />
                  <CityProgress city={c} kind="commerce" compact />
                  <CityProgress city={c} kind="population" compact wide />
                  <span>
                    <IconLabel label="民忠" /><b>{c.devotion}</b>
                  </span>
                  <span>
                    <IconLabel label="防灾" /><b>{c.avoid}</b>
                  </span>
                </div>
                <div className="baye-sidebar-military" aria-label="城池军备概况">
                  <div className="baye-sidebar-section-title"><GameIcon name="armament" size={15} /><b>军备概况</b></div>
                  <dl>
                    <div><dt>太守</dt><dd>{state.officers.find((o) => o.id === c.satrapId)?.name ?? '无'}</dd></div>
                    <div><dt>城市规模</dt><dd>{tierNames[cityTier(c.population)]}</dd></div>
                    <div><dt>驻军兵力</dt><dd>{cityArms.toLocaleString()}</dd></div>
                    <div><dt>预备役</dt><dd>{c.reserve.toLocaleString()}</dd></div>
                    <div><dt>每月耗粮</dt><dd>{Math.floor((cityArms + c.reserve) / 50).toLocaleString()}</dd></div>
                    <div title={recruitUnavailableReason(c) ?? `每城每月一次，单次最多${RECRUIT_LIMIT}人`}><dt>本月可征</dt><dd>{populationMonth(c).recruited > 0 ? '已征兵' : recruitMax(c).toLocaleString()}</dd></div>
                  </dl>
                  {recruitUnavailableReason(c) && <p className="baye-sidebar-recruit-note">{recruitUnavailableReason(c)}</p>}
                </div>
              </>
            ) : (
              <>
                <div className="baye-panel-title">
                  {force.name}
                  <small>领国</small>
                </div>
                <p className="muted">选择城池，下达军令。</p>
              </>
            )}
            <CityNavigation state={state} selected={selected} onSelect={selectCity} />
            </div>
            <div className="baye-side-log">
              <div className="baye-log-heading">
                <button
                  className="baye-log-toggle"
                  onClick={() => setShowLogs(!showLogs)}
                  aria-expanded={showLogs}
                  aria-controls="baye-recent-messages"
                >
                  <GameIcon name="report" size={15} />
                  <b>军情消息</b>
                  <small>{showLogs ? '收起' : '展开'}</small>
                </button>
                <button className="baye-log-all" title="查看全部消息（L）" aria-label="查看全部消息" onClick={() => setPanel({ kind: 'report' })}>
                  全部 <kbd>L</kbd>
                </button>
              </div>
              {showLogs && (
                <div className="baye-log-preview" id="baye-recent-messages" aria-live="polite" aria-label="最近军情消息">
                  {recentMilitaryLogs(state)
                    .map((l, i) => (
                      <button className="baye-log-entry" key={i} title={[l.text, ...(l.details ?? [])].join('\n')} onClick={() => setPanel({ kind: 'report' })}>
                        <small>
                          {l.year}.{String(l.month).padStart(2, "0")}
                        </small>
                        <span><SearchResultText text={l.text} /></span>
                      </button>
                    ))}
                  {!state.logs.length && <p className="baye-log-empty">暂无新军情</p>}
                </div>
              )}
            </div>
          </aside>
        </main>
        <footer className="baye-footer">
          左键确认 · 右键 / Esc 取消 · Tab 切城 · 方向键移城 · 1–4 城市四门 · E
          结束月份 · F5 / F9 快速存读档
        </footer>
        {monthShortcut && (
          <div className="baye-month-shortcut" style={monthShortcut} role="menu" aria-label="回合与进度操作"
            onContextMenu={e => { e.preventDefault(); e.stopPropagation(); setMonthShortcut(null); }}
            onKeyDown={e => {
              if (e.key === "Tab") e.stopPropagation();
              if (!["ArrowDown", "ArrowUp", "Home", "End"].includes(e.key)) return;
              e.preventDefault();
              e.stopPropagation();
              const items = [...e.currentTarget.querySelectorAll<HTMLButtonElement>('button')];
              const index = items.indexOf(document.activeElement as HTMLButtonElement);
              const next = e.key === "Home" ? 0 : e.key === "End" ? items.length - 1 : (index + (e.key === "ArrowDown" ? 1 : -1) + items.length) % items.length;
              items[next]?.focus();
            }}>
            <button type="button" className="primary" role="menuitem" onClick={nextMonth} autoFocus>
              <GameIcon name="calendar" size={18} />结束月份 <kbd>E</kbd>
            </button>
            <button type="button" role="menuitem" onClick={() => { setMonthShortcut(null); setPanel({ kind: "save", mode: "save" }); }}>
              <GameIcon name="save" size={18} />存储进度
            </button>
            <button type="button" role="menuitem" onClick={() => { setMonthShortcut(null); setPanel({ kind: "save", mode: "load" }); }}>
              <GameIcon name="load" size={18} />读取进度
            </button>
          </div>
        )}
      </div>
    );
  }
  return (
    <>
      {content}
      {panel?.kind === "result" && state && (
        <CommandResult
          receipt={panel.receipt}
          onClose={closeAndCollapse}
          onReturn={() => {
            const cityId = panel.receipt.cityId;
            setPanel(null);
            selectCity(cityId);
          }}
          onContinue={() =>
            setPanel(
              (panel.receipt.kind === "allocate" || panel.receipt.kind === "recruit")
                ? { kind: "allocate", cityId: panel.receipt.cityId }
                : {
                    kind: "command",
                    cityId: panel.receipt.cityId,
                    command: panel.receipt.kind,
                  }
            )
          }
        />
      )}
      {panel?.kind === "allocate" && state && (
        <AllocatePanel
          key={panel.cityId}
          state={state}
          cityId={panel.cityId}
          onClose={close}
          onConfirm={issueAllocate}
        />
      )}
      {panel?.kind === "command" && state && (
        <CommandPanel
          key={`${panel.cityId}-${panel.command}`}
          state={state}
          cityId={panel.cityId}
          kind={panel.command}
          onClose={close}
          onSubmit={issue}
          onSubmitMany={issueMany}
        />
      )}
      {panel?.kind === "city" && state && (
        <CityInfo
          key={panel.cityId}
          state={state}
          cityId={panel.cityId}
          full={panel.full}
          onClose={panel.full ? closeAndCollapse : close}
          onCommand={(command) =>
            setPanel(
              command === "allocate"
                ? { kind: "allocate", cityId: panel.cityId }
                : { kind: "command", cityId: panel.cityId, command }
            )
          }
        />
      )}
      {panel?.kind === "report" && state && (
        <MilitaryReport logs={state.logs} onClose={close} />
      )}
      {panel?.kind === "corps" && state && <CorpsPanel state={state} onSave={s => commit(s, true)} onClose={close} />}
      {panel?.kind === "forces" && state && <ForceOverview state={state} onClose={close} />}
      {panel?.kind === "save" && state && <SaveManager
        state={state} initialMode={panel.mode} onClose={close}
        confirm={setConfirm} notify={setToast}
        onLoad={s => {
          commit(s);
          setSelected(null);
          setGroup(null);
          setMenuOpen(true);
          close();
          setToast("已读取存档");
        }}
      />}
      {panel?.kind === "about" && (
        <Dialog title="制作群组" onClose={close}>
          <p>新三国霸业 · 个人学习重制</p>
          <p className="muted">
            规则依据 iBaye C
            引擎与原版数据。沿用现有武将头像和古典界面，城楼、地形与部队标记采用现代山水舆图风格重新绘制。
          </p>
          <p>四大剧本 · 三十八城 · 六兵种 · 三十计谋</p>
        </Dialog>
      )}
      {panel?.kind === "settings" && (
        <Dialog
          title={screen === "menu" ? "游戏设置" : "游戏菜单"}
          onClose={close}
        >
          <div className="baye-settings-menu">
          {screen === "game" && state && (
            <>
            <div className="baye-menu-session"><span><GameIcon name="crown" size={20} /><b>{ruler(state, state.playerForceId)?.name ?? "君主"}</b></span><span>{state.year}年 · {state.month}月</span><small>坐拥 {state.cities.filter(c => c.forceId === state.playerForceId).length} 城</small></div>
            <div className="baye-menu-actions">
              <button className="primary" data-autofocus onClick={close}><GameIcon name="battle" size={22} /><span><b>继续游戏</b><small>重返舆图，运筹天下</small></span><span aria-hidden="true">→</span></button>
              <button onClick={() => setPanel({ kind: "save" })}><GameIcon name="archive" size={22} /><span><b>存档管理</b><small>保存进度 · 读取存档</small></span></button>
            </div>
            </>
          )}
          <AudioSettings audio={audio} />
          <div className="baye-menu-shortcuts"><span><kbd>右键</kbd> / <kbd>Esc</kbd> 关闭菜单</span>{screen === "game" && <span><kbd>F5</kbd> 快存 · <kbd>F9</kbd> 快读</span>}</div>
          <div className="baye-menu-bottom">
            <button className="baye-menu-about" onClick={() => setPanel({ kind: "about" })}><GameIcon name="officer" size={16} />制作信息</button>
            {screen === "game" ? <button className="baye-menu-leave"
                onClick={() =>
                  setConfirm({
                    text: "返回主菜单？未保存的指令将丢失。",
                    run: () => {
                      setScreen("menu");
                      close();
                    },
                  })
                }
              ><GameIcon name="retreat" size={16} />返回主菜单</button> : <button className="primary" onClick={close}>完成设置</button>}
          </div>
          </div>
        </Dialog>
      )}
      {state?.phase === "succession" && !reports.length && (
        <Dialog title="另立新君">
          <p>旧君已无法执掌势力，请选择继任者。</p>
          <div className="baye-chips">
            {state.succession.map((id) => (
              <button
                key={id}
                onClick={() => {
                  const list: OrderReport[] = [],
                    inc: IncomeEntry[] = [],
                    dis: DisasterEntry[] = [];
                  const s = chooseSuccessor(state, id, list, inc, dis);
                  commitTurn(s);
                  if (!state.successionAfterMonth) {
                    setIncome(inc.length ? inc : null);
                    setDisasters(dis.length ? dis : null);
                  }
                  queueReports(list, s);
                }}
              >
                {state.officers.find((o) => o.id === id)?.name}
              </button>
            ))}
          </div>
        </Dialog>
      )}
      {screen === "game" &&
        state?.over !== "playing" &&
        state?.over &&
        !reports.length && (
        state.over === "lose" ? (
          <EliminationDialog
            message="城池尽失，霸业未竟。"
            actionLabel="返回主菜单"
            onAction={() => {
              setScreen("menu");
              setState(null);
              setPanel(null);
            }}
          />
        ) : (
          <Dialog title="天下归一">
            <p>群雄尽服，天下归心。</p>
            <button className="primary" onClick={() => {
              setScreen("menu");
              setState(null);
              setPanel(null);
            }}>返回主菜单</button>
          </Dialog>
        )
      )}
      {confirm && (
        <Dialog title="请确认" onClose={() => setConfirm(null)}>
          <p>{confirm.text}</p>
          <div className="baye-actions">
            <button onClick={() => setConfirm(null)}>取消</button>
            <button
              className="primary"
              onClick={() => {
                const run = confirm.run;
                setConfirm(null);
                run();
              }}
            >
              确认
            </button>
          </div>
        </Dialog>
      )}
      {!reports.length &&
        !income &&
        !seasonTransition && disasters &&
        state &&
        state.over === "playing" && (
          <Dialog title="月初 · 灾情报" onClose={() => setDisasters(null)}>
            <div className="baye-income baye-disasters">
              {disasters.map((e, i) => (
                <div key={`${e.cityId}-${i}`}>
                  <b>
                    <DisasterIcon state={e.state} />
                    {e.cityName}
                  </b>
                  <span className="baye-disaster-kind">
                    {disasterNames[e.state]}
                  </span>
                  <span className="muted">治理可清除</span>
                </div>
              ))}
            </div>
            <p className="muted">
              受灾城兵力与产出受损；派武将「治理」可立即清除灾害并提升防灾。
            </p>
            <div className="baye-actions">
              <button
                className="primary"
                data-autofocus
                onClick={() => setDisasters(null)}
              >
                阅毕
              </button>
            </div>
          </Dialog>
        )}
      {!seasonTransition && !reports.length && income && state && state.over === "playing" && (
        <Dialog title="月初 · 收税收粮" onClose={() => setIncome(null)}>
          <div className="baye-income">
            {incomeRows(state, income).map((e) => (
              <div key={e.key}>
                <b className="baye-income-name"><GameIcon name={e.kind === "corps" ? "officer" : "domestic"} size={17} />{e.name}</b>
                <span>
                  <TaxIcon />
                  收税 <strong>{e.tax.toLocaleString()}</strong>
                </span>
                <span>
                  <GrainIcon />
                  收粮 <strong>{e.grain.toLocaleString()}</strong>
                </span>
              </div>
            ))}
            <div className="baye-income-total">
              <b>合计</b>
              <span>
                <TaxIcon />
                收税{" "}
                <strong>
                  {income.reduce((v, e) => v + e.tax, 0).toLocaleString()}
                </strong>
              </span>
              <span>
                <GrainIcon />
                收粮{" "}
                <strong>
                  {income.reduce((v, e) => v + e.grain, 0).toLocaleString()}
                </strong>
              </span>
            </div>
          </div>
          <p className="muted">
            每3个月收税，6月和10月收粮。军团收入合并显示，逐城明细见「查看全部消息」。
          </p>
          <div className="baye-actions">
            <button
              className="primary"
              data-autofocus
              onClick={() => setIncome(null)}
            >
              阅毕
            </button>
          </div>
        </Dialog>
      )}
      {reports.length > 0 && !seasonTransition && (
        <OrderReportBar
          report={reports[0]}
          index={reportTotal - reports.length + 1}
          total={reportTotal}
          onNext={advanceReport}
          onSkip={skipReports}
        />
      )}
      {seasonTransition && <SeasonTransition
        key={`${seasonTransition.year}-${seasonTransition.month}`}
        {...seasonTransition} onComplete={finishSeasonTransition}
      />}
      {screen === "game" && state?.phase === "orders" && state.over === "playing" && playerTurnNote &&
        !seasonTransition && !reports.length && !income && !disasters && (
        <Dialog title="新月 · 策略开始" className="baye-player-turn-dialog" closeOnAnyClick onClose={() => setPlayerTurnNote(null)}>
          <div className="baye-player-turn-message">
            <div className="baye-player-turn-officer"><OfficerAvatar name={playerTurnNote.name} size={76} /><b>{playerTurnNote.name}</b></div>
            <div><span className="baye-player-turn-date">{state.year} 年 · {state.month} 月</span><p>“{playerTurnNote.text}”</p></div>
          </div>
          <div className="baye-actions"><button type="button" className="primary" data-autofocus onClick={() => setPlayerTurnNote(null)}>开始部署</button></div>
        </Dialog>
      )}
      {toast && !seasonTransition && (
        <div
          className={`toast baye-toast ${isSaveSuccess(toast) ? "baye-toast-save-success" : ""}`}
          role="status"
          onClick={() => setToast("")}
        >
          {isSaveSuccess(toast) ? <>
            <span className="baye-toast-save-icon"><GameIcon name="govern" size={27} /></span>
            <span className="baye-toast-save-copy"><strong>存档成功</strong><span>{toast}</span></span>
          </> : toast}
        </div>
      )}
    </>
  );
}
