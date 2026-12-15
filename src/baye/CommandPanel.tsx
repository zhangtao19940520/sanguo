import { createPortal } from "react-dom";
import { induceStrength, SUBVERT_DEVOTION_LIMIT } from "./diplomacy";
import { cityTravelMonths } from "./travel";
import { MoveCityMap } from "./MoveCityMap";
import { SatrapBadge, satrapFirst } from "./CitySatrap";
import { useMemo, useState } from "react";
import { OfficerMultiSelect } from "./OfficerMultiSelect";
import { OfficerSingleSelect } from "./OfficerSingleSelect";
import { developmentEstimate, signed } from "./commandFeedback";
import { applyCommands, MULTI_OFFICER_KINDS } from "./commandBatch";
import { Dialog } from "./Dialog";
import { data, here, ruler, armsNames } from "./data";
import { applyCommand, cost, labels, DIPLOMACY_MIN_IQ } from "./strategy";
import { OfficerAvatar } from "../ui/OfficerAvatar";
import { GameIcon, IconLabel, commandIcons } from "./GameIcon";
import { CityProgress } from "./CityProgress";
import { battleFoodRecommendation } from "./battleSetup";
import type { Game, Command, OrderKind } from "./types";
import { INSPECT_MONTHLY_LIMIT, INSPECT_DEVOTION_LIMIT, inspectPopulationGain, populationMonth, recruitMax, recruitQuota } from "./population";
export function CommandPanel({
  state,
  cityId,
  kind,
  onClose,
  onSubmit,
  onSubmitMany,
}: {
  state: Game;
  cityId: number;
  kind: OrderKind;
  onClose: () => void;
  onSubmit: (c: Command) => void;
  onSubmitMany: (commands: Command[]) => void;
}) {
  const city = state.cities[cityId],
    idle = satrapFirst(city, here(state, city, true)),
    disposal = kind === "kill" || kind === "banish",
    multiple = MULTI_OFFICER_KINDS.includes(kind);
  const people = disposal
    ? state.officers.filter(
        (o) =>
          o.cityId === cityId &&
          (o.status === "captive" ||
            (kind === "banish" &&
              o.forceId === state.playerForceId &&
              o.status === "active" &&
              o.id !== ruler(state, state.playerForceId)?.rulerId))
      )
    : idle;
  const diplomacy = ["alienate", "canvass", "subvert", "induce"].includes(kind);
  const [officerId, setOfficer] = useState(
    (diplomacy ? people.find(o => o.iq >= DIPLOMACY_MIN_IQ && o.thew >= cost(kind).thew) : people[0])?.id ?? -1
  ),
    [targetId, setTarget] = useState<number | undefined>(),
    [amount, setAmount] = useState(
      kind === "trade" || kind === "recruit" || kind === "treat" ? 1 : 0
    ),
    [food, setFood] = useState(
      kind === "battle" ? battleFoodRecommendation(idle[0]?.arms ?? 0, city.food).food : 0
    ),
    [money, setMoney] = useState(0),
    [arms, setArms] = useState(0),
    [goodsId, setGoods] = useState<number | undefined>(),
    [sell, setSell] = useState(false),
    [ids, setIds] = useState<number[]>(
      kind === "battle" && idle.length ? [idle[0].id] : []
    ),
    [confirm, setConfirm] = useState(false),
    [cityView, setCityView] = useState<'list' | 'map'>('map'),
    [cityPickerOpen, setCityPickerOpen] = useState(false);
  const o = state.officers.find((o) => o.id === officerId),
    co = cost(kind);
  const selectedTroops = ids.reduce((sum, id) => sum + (state.officers.find(o => o.id === id)?.arms ?? 0), 0);
  const foodRecommendation = battleFoodRecommendation(selectedTroops, city.food);
  function selectBattleOfficers(next: number[]) {
    setIds(next);
    const troops = next.reduce((sum, id) => sum + (state.officers.find(o => o.id === id)?.arms ?? 0), 0);
    setFood(battleFoodRecommendation(troops, city.food).food);
  }
  const targetsCity = ["move", "transport", "battle", "recon"].includes(kind);
  const cityCards = targetsCity;
  const mapMode = kind === "move" || kind === "battle" || kind === "transport" ? kind : null;
  const cityTargetLabel = kind === "transport" ? "输送目标城市" : kind === "move" ? "移动目标城市" : kind === "recon" ? "侦察目标邻城" : "出征目标邻城";
  const noCityTarget = kind === "transport" ? "本城没有相邻的己方城池" : kind === "move" ? "本城没有可移动的城池" : `本城没有可${kind === "recon" ? "侦察" : "进攻"}的邻城`;
  const cityTargets = targetsCity
    ? state.cities.filter(
        (c) =>
          c.id !== city.id &&
          (kind === "battle"
            ? city.neighbors.includes(c.id) && c.forceId !== state.playerForceId
            : kind === "recon"
            ? city.neighbors.includes(c.id) && c.forceId !== state.playerForceId
            : kind === "move"
            ? cityTravelMonths(state, city.id, c.id) !== null && (c.forceId === null || c.forceId === state.playerForceId)
            : city.neighbors.includes(c.id) &&
              c.forceId === state.playerForceId)
      )
    : [];
  const officerTargets = state.officers.filter((t) =>
    kind === "surrender"
      ? t.status === "captive" && t.cityId === city.id
      : ["alienate", "canvass", "subvert", "induce"].includes(kind) &&
        t.status === "active" &&
        t.cityId !== null &&
        !t.acted &&
        t.forceId !== null &&
        t.forceId !== state.playerForceId &&
        (kind === "induce"
          ? ruler(state, t.forceId)?.rulerId === t.id
          : ruler(state, t.forceId)?.rulerId !== t.id) &&
        (kind !== "subvert" || state.cities.some((c) => c.satrapId === t.id))
  );
  const targets = targetsCity
    ? cityTargets.map((c) => ({ id: c.id, name: c.name }))
    : officerTargets.map((o) => ({ id: o.id, name: o.name }));
  const requiresTarget = [
    "move",
    "transport",
    "battle",
    "recon",
    "surrender",
    "alienate",
    "canvass",
    "subvert",
    "induce",
  ].includes(kind);
  const target = targets.some((t) => t.id === targetId) ? targetId : targets[0]?.id;
  const destination = cityTargets.find(c => c.id === target);
  const garrison = destination && destination.forceId === state.playerForceId
    ? here(state, destination) : null;
  const surrenderTarget =
    kind === "surrender"
      ? state.officers.find((o) => o.id === target)
      : undefined;
  const goods =
    kind === "reward"
      ? city.goods
          .filter((g) => g.found)
          .map((g) => data.goods.find((x) => x.id === g.id)!)
      : kind === "confiscate"
      ? (o?.equip ?? []).map((id) => data.goods.find((x) => x.id === id)!)
      : [];
  const good = goodsId ?? goods[0]?.id;
  const max =
    kind === "recruit"
      ? recruitMax(city)
      : kind === "trade"
      ? sell
        ? city.food
        : Math.floor(city.money / 5)
      : 0;
  const command: Command = {
    kind,
    cityId,
    officerId: kind === "battle" ? ids[0] ?? -1 : officerId,
    targetId: target,
    amount,
    money,
    arms,
    food,
    goodsId: good,
    sell,
    officerIds: ids,
  };
  const commands = ids.map((id) => ({
    ...command,
    officerId: id,
    officerIds: undefined,
  }));
  const batch = useMemo(
    () =>
      multiple
        ? applyCommands(state, commands)
        : null,
    [state, kind, ids, target, amount, money, arms, food, good, sell]
  );
  const single = useMemo(
    () => (multiple ? null : applyCommand(state, command)),
    [state, kind, officerId, target, amount, money, arms, food, good, sell, ids]
  );
  const error =
    cityCards && !cityTargets.length
      ? noCityTarget
      : kind === "recruit" && amount < 1
      ? "请输入至少1名征兵数量"
      : kind === "transport" && food === 0 && money === 0 && arms === 0
      ? "请选择至少一种要输送的物资"
      : multiple
      ? !ids.length
        ? "请选择执行武将"
        : !batch?.executed.length
        ? batch?.skipped[0]?.error ?? "没有可执行的指令"
        : null
      : single?.error ?? null;
  const plannedCity = batch?.state.cities[cityId];
  const spentMoney = plannedCity ? city.money - plannedCity.money : 0;

  const estimate = developmentEstimate(
    state,
    cityId,
    kind,
    batch?.executed ?? []
  );

  const descriptions: Partial<Record<OrderKind, string>> = {
    assart:
      "派武将开垦农田，确认后立即提升农业。智力越高，提升越多；占用本月行动。",
    business:
      "派武将发展商业，确认后立即提升商业。智力越高，提升越多；占用本月行动。",
    govern: "立即清除灾害，防灾增加1至4；不花费金钱，占用本月行动。",
    inspect: `每将提升民忠2至4，单次出巡合计最多提升${INSPECT_DEVOTION_LIMIT}点，达到后仅增加人口；无灾时吸引当前人口0.2%迁入（100至500人），每城每月最多${INSPECT_MONTHLY_LIMIT}次人口收益，不超过容量。灾害期间仅安民。`,
    search: "月末搜索人才、道具或钱粮；指定招募人会影响搜索结果。",
    recruit: "每城每月只能选择一名武将征兵一次，少征也会用掉当月机会。单次最多2500人，同时受月初人口1%、民忠×25、金钱、人口底线与预备役容量限制。每征1兵消耗1人口，每5兵花1金（向上取整）；达到月初人口0.5%、1%时各降低1民忠。新兵进入本城预备役，可另行分配。",

    trade: "买入每粮5金，卖出每粮2金；占用执行者本月指令。",
    treat: "每将每次花100金，体力+50、忠诚+1（最高100）。可选择每将宴请1至10次，立即生效。",
    surrender:
      "月末所选武将按勾选顺序依次尝试招降；通过智力门后先降低目标10%忠诚，原忠诚≤60才可能成功，多将可叠加削忠诚。原版不收费。",
    battle:
      "仅邻城，最多10将。列表第一将为攻方主将，主将被击溃即败。进攻方向按城池位置自动决定。",
    transport: "仅可输送至相邻的己方城池。月末79%成功；失败时物资全部损失。",
    move: "仅可移动至己方城池或空城，不限邻城；按最短城池路线计时，每段相邻路程需1个月，携带本部兵力。",
    alienate: "成功只降低目标4点忠诚；保留原版扣敌将体力行为。",
    canvass: "招揽敌方非君主武将；修复智力门负数回绕。",
    subvert: "使敌方太守携所在一城自立，不能直接并入己方。",
    induce: "仅可劝降剩余1至2城、君主所在城与己方接壤的势力。己方城数须达到对方3倍，总兵力（含预备役）达到2倍。智力与目标性格影响成功率，最高5%；每势力每月限一次，失败后对同一势力冷却3个月。成功后对方举国归附。",
    plunder: "月末执行：民忠、农业、商业全部减半；粮+5×(武+智)，金+2×(武+智)。",
    reward: "道具移交并加属性，非君主忠诚+8。兵符有属性门槛。",
    confiscate: "卸下装备、扣回属性，道具归本城；非君主忠诚−20。",
    recon: "仅可侦察相邻的非己方城池。选择邻城后立即查看全部情报；情报仅反映本次侦察时的情况。",
  };
  return (
    <Dialog title={`${city.name} · ${labels[kind]}`} onClose={onClose} wide
      className="baye-command-dialog"
      headerExtra={<p className="baye-command-header-note">{descriptions[kind] ?? "即时执行，不消耗本月行动。"}{diplomacy && ` 执行武将智力须至少${DIPLOMACY_MIN_IQ}。`}</p>}>
      {kind === "inspect" && (
        <p className="muted">
          人口 {city.population.toLocaleString()} / 容量 {city.populationLimit.toLocaleString()} ·
          本月人口收益剩余 {INSPECT_MONTHLY_LIMIT - populationMonth(city).inspectGains} / {INSPECT_MONTHLY_LIMIT} 次 ·
          {batch?.executed.length
            ? `本次预计迁入 ${(plannedCity?.population ?? city.population) - city.population} 人`
            : `下一将预计迁入 ${inspectPopulationGain(city)} 人`}
        </p>
      )}
      {kind === "recruit" && (
        <p className="muted">
          人口 {city.population.toLocaleString()} / 容量 {city.populationLimit.toLocaleString()} ·
          本月征兵机会 {populationMonth(city).recruited > 0 ? '已用（下月恢复）' : '1 / 1'} ·
          人口额度 {recruitQuota(city).toLocaleString()} ·
          最少保留 {Math.ceil(city.populationLimit / 10).toLocaleString()} 人
        </p>
      )}
      <div className="baye-command-current" aria-label="城池当前状态">
        <CityProgress city={city} kind="farming" compact />
        <CityProgress city={city} kind="commerce" compact />
        <CityProgress city={city} kind="population" compact />
        <span>
          <IconLabel label="民忠" /> <b>{city.devotion}/100</b>
        </span>
        <span>
          <IconLabel label="防灾" /> <b>{city.avoid}/100</b>
        </span>
        <span>
          <IconLabel label="金钱" /> <b>{city.money.toLocaleString()}</b>
        </span>
      </div>
      {estimate && (
        <p className="baye-development-preview" role="status">
          {estimate.label}：<b>{estimate.before.toLocaleString()}</b>
          {batch?.executed.length ? (
            <>
              {" "}
              →{" "}
              <strong>
                {estimate.min.toLocaleString()}
                {estimate.max !== estimate.min
                  ? `–${estimate.max.toLocaleString()}`
                  : ""}
              </strong>{" "}
              · 预计增长 {estimate.min - estimate.before}
              {estimate.max !== estimate.min
                ? `–${estimate.max - estimate.before}`
                : ""}
            </>
          ) : ids.length ? (
            " · 没有可执行武将"
          ) : (
            " · 选择武将查看预计提升"
          )}
          <small>随机增量以执行后的成果回报为准</small>
        </p>
      )}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (error) return;
          if (kind === "kill" || kind === "banish") {
            setConfirm(true);
            return;
          }
          if (multiple) onSubmitMany(commands);
          else onSubmit(command);
        }}
      >
        {kind === "battle" ? (
          <>
            <div className="baye-selection-toolbar">
              <span>出征最多10将，第一将为主将</span>
              <div>
                <button
                  type="button"
                  disabled={!idle.length}
                  onClick={() =>
                    selectBattleOfficers(
                      [
                        ...ids,
                        ...idle
                          .filter((o) => !ids.includes(o.id))
                          .map((o) => o.id),
                      ].slice(0, 10)
                    )
                  }
                >
                  全选（最多10将）
                </button>
                <button
                  type="button"
                  disabled={!ids.length}
                  onClick={() => selectBattleOfficers([])}
                >
                  取消全选
                </button>
              </div>
            </div>
            <div className="baye-form-label">
              出征武将 {ids.length}/10 · 主将{" "}
              {state.officers.find((o) => o.id === ids[0])?.name ?? "未选择"}
            </div>
            <div className="baye-officer-picks">
              {idle.map((p) => (
                <label key={p.id} className={ids[0] === p.id ? "is-commander" : undefined}>
                  <input
                    type="checkbox"
                    checked={ids.includes(p.id)}
                    disabled={!ids.includes(p.id) && ids.length >= 10}
                    onChange={(e) =>
                      selectBattleOfficers(
                        e.target.checked
                          ? [...ids, p.id]
                          : ids.filter((id) => id !== p.id)
                      )
                    }
                  />
                  <OfficerAvatar name={p.name} size={35} />
                  <span>
                    {p.name} {p.id === city.satrapId && <SatrapBadge />}
                    <small>
                      {armsNames[p.armsType]} · {p.arms}兵
                    </small>
                  </span>
                  {ids.includes(p.id) && (
                    <button
                      type="button"
                      title="设为主将"
                      onClick={() =>
                        setIds([p.id, ...ids.filter((id) => id !== p.id)])
                      }
                    >
                      {ids[0] === p.id ? "主将" : "设主将"}
                    </button>
                  )}
                  <span className="baye-officer-pick-stats">
                    <span>武力 <b>{p.war}</b></span>
                    <span>智力 <b>{p.iq}</b></span>
                    <span>体力 <b>{p.thew}</b></span>
                    <span>忠诚 <b>{p.devotion}</b></span>
                    <span>等级 <b>{p.level}</b></span>
                  </span>
                </label>
              ))}
            </div>
          </>
        ) : multiple ? (
          <OfficerMultiSelect
            officers={here(state, city)}
            satrapId={city.satrapId}
            showArms={kind === "move"}
            ids={ids}
            onChange={setIds}
            requiredThew={co.thew}
          />
        ) : (
          <OfficerSingleSelect
              officers={satrapFirst(city, people)}
              satrapId={city.satrapId}
              value={officerId}
              requiredThew={co.thew}
              disposal={disposal}
              requiredIq={diplomacy ? DIPLOMACY_MIN_IQ : 0}
              onChange={(id) => {
                setOfficer(id);
                setGoods(undefined);
                if (kind !== "recruit") setAmount(kind === "trade" ? 1 : 0);
              }}
          />
        )}
        {cityCards && (
          <div className="baye-single-field">
            <span>{cityTargetLabel}</span>
            <button type="button" className="baye-city-picker-summary"
              aria-haspopup="dialog" aria-expanded={cityPickerOpen}
              onClick={() => setCityPickerOpen(true)}>
              <span className="baye-destination-icon">
                <GameIcon name={commandIcons[kind]} size={26} />
              </span>
              <span className="baye-single-identity">
                <b>{destination?.name ?? "未选择"}</b>
                <small>{cityTargets.length} 座可选</small>
              </span>
              {destination && garrison && (
                <span className="baye-single-attributes">
                  <span>武将 <b>{garrison.length}</b></span>
                  <span>兵力 <b>{garrison.reduce((sum, o) => sum + o.arms, 0).toLocaleString()}</b></span>
                  <span>金钱 <b>{destination.money.toLocaleString()}</b></span>
                  <span>粮食 <b>{destination.food.toLocaleString()}</b></span>
                  <span>预备役 <b>{destination.reserve.toLocaleString()}</b></span>
                </span>
              )}
              <span className="baye-single-change">
                {destination ? "更换" : "选择"}<span aria-hidden="true">⌄</span>
              </span>
            </button>
            {cityPickerOpen && createPortal(
              <Dialog title={cityTargetLabel} onClose={() => setCityPickerOpen(false)} wide
                className={`baye-city-picker-dialog${mapMode ? " has-map" : ""}`}>
                <div className="baye-picker-toolbar">
                  <span><b>{city.name}</b> 出发 · {cityTargets.length} 座可选</span>
                  {mapMode && (
                    <div className="baye-picker-views">
                      <button type="button" className="baye-map-hint" aria-label="地图选城说明"
                        aria-describedby="city-map-hint" onClick={e => e.currentTarget.focus()}>
                        <svg width="18" height="18" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
                          <circle cx="10" cy="10" r="8" />
                          <path d="M10 9v5M10 6v.2" strokeLinecap="round" />
                        </svg>
                      </button>
                      <span id="city-map-hint" role="tooltip">点击亮色城池选择目的地；灰色城池不可选。窄屏可左右滑动地图。</span>
                      <div className="baye-move-view-toggle" role="group" aria-label={`${labels[kind]}目标视角`}>
                        <button type="button" aria-pressed={cityView === 'map'} onClick={() => setCityView('map')}>地图视角</button>
                        <button type="button" aria-pressed={cityView === 'list'} onClick={() => setCityView('list')}>列表视角</button>
                      </div>
                    </div>
                  )}
                </div>
                {mapMode && cityView === 'map' ? (
                  <MoveCityMap mode={mapMode} state={state} origin={city} targets={cityTargets} selected={target}
                    onSelect={(id) => { setTarget(id); setCityPickerOpen(false); }} />
                ) : (
                  <div className="baye-recon-grid" role="radiogroup" aria-label={cityTargetLabel}>
                    {cityTargets.map((c) => {
                      const stationed = c.forceId === state.playerForceId ? here(state, c) : [];
                      return (
                        <label key={c.id} className={`baye-recon-city ${target === c.id ? "selected" : ""}`}>
                          <input type="radio" name={`${kind}-target`} value={c.id}
                            checked={target === c.id} onChange={() => { setTarget(c.id); setCityPickerOpen(false); }}
                            onClick={() => { if (target === c.id) setCityPickerOpen(false); }} />
                          <span className="baye-recon-identity">
                            <b>{c.name}</b>
                            {kind !== "transport" && kind !== "move" && <small>{c.forceId === null ? "空城" : `${ruler(state, c.forceId)?.name ?? "未知"}势力`}</small>}
                            {(kind === "move" || kind === "transport") && <small>
                              {c.forceId === null && "空城 · "}武将 {stationed.length} 人<br />
                              驻军 {stationed.reduce((sum, officer) => sum + officer.arms, 0).toLocaleString()} 兵
                            </small>}
                            {kind === "transport" && <small className="baye-transport-city-stock">
                              金 {c.money.toLocaleString()} · 粮 {c.food.toLocaleString()}<br />
                              预备役 {c.reserve.toLocaleString()} 人
                            </small>}
                          </span>
                          <span className="baye-recon-status">{kind === "move" ? `${cityTravelMonths(state, city.id, c.id)}个月${target === c.id ? " · 已选" : ""}` : target === c.id ? "已选" : "邻城"}</span>
                        </label>
                      );
                    })}
                    {!cityTargets.length && <p className="muted">{noCityTarget}，{kind === "transport" ? "只能输送至相邻的己方城池。" : kind === "move" ? "只能选择有可达路线的己方城池或空城。" : "需与非己方城池直接相邻。"}</p>}
                  </div>
                )}
                {mapMode && (
                  <div className="baye-move-map-selection">
                    {destination ? <>
                      <b>{city.name} → {destination.name}</b>
                      <span>{mapMode === "transport" ? "月末执行" : `${mapMode === "battle" ? 1 : cityTravelMonths(state, city.id, destination.id)}个月`} · {destination.forceId === null ? "空城" : ruler(state, destination.forceId)?.name ?? "未知势力"}</span>
                      {mapMode === "transport" && <span>金 {destination.money.toLocaleString()} · 粮 {destination.food.toLocaleString()} · 预备役 {destination.reserve.toLocaleString()} 人</span>}
                      {mapMode === "move" && garrison && <span>武将 {garrison.length} 人 · 驻军 {garrison.reduce((sum, o) => sum + o.arms, 0).toLocaleString()} 兵</span>}
                    </> : <span>{noCityTarget}</span>}
                  </div>
                )}
              </Dialog>, document.body
            )}
          </div>
        )}
        {requiresTarget && kind !== "surrender" && !cityCards && !diplomacy && (
          <label className="baye-field">
            <span>目标{targetsCity ? "城池" : "武将"}</span>
            <select
              value={target ?? ""}
              onChange={(e) => setTarget(+e.target.value)}
            >
              {!targets.length && <option value="">无合法目标</option>}
              {targets.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </select>
          </label>
        )}
        {diplomacy && (
          <section className="baye-diplomacy-targets" aria-label={`${labels[kind]}目标`}>
            <div className="baye-recon-heading">
              <b>{kind === "subvert" ? "选择敌方太守" : kind === "induce" ? "选择敌方君主" : "选择敌方武将"}</b>
              <span>全地图 · {officerTargets.length} 人可选</span>
            </div>
            <div className="baye-diplomacy-grid" role="radiogroup" aria-label={`${labels[kind]}目标武将`}>
              {officerTargets.map(person => {
                const force = ruler(state, person.forceId);
                const targetCity = state.cities.find(c => c.id === person.cityId);
                const isSatrap = targetCity?.satrapId === person.id;
                const strength = induceStrength(state, state.playerForceId, person.forceId);
                return (
                  <label key={person.id} className={`baye-diplomacy-card${target === person.id ? " selected" : ""}`}>
                    <span className="baye-diplomacy-identity">
                      <input type="radio" name="diplomacy-target" checked={target === person.id}
                        onChange={() => setTarget(person.id)} />
                      <OfficerAvatar name={person.name} size={44} />
                      <span>
                        <b>{person.name}<small>{kind === "induce" ? "君主" : isSatrap ? "太守" : "武将"}</small></b>
                        <small><i style={{ background: force?.color ?? "#999a83" }} />{force?.name ?? "未知势力"} · {targetCity?.name ?? "未知城池"}</small>
                      </span>
                      <span className="baye-diplomacy-selected">{target === person.id ? "已选" : "选择"}</span>
                    </span>
                    <span className="baye-diplomacy-stats">
                      <span>忠诚 <b>{person.devotion}</b></span>
                      <span>智力 <b>{person.iq}</b></span>
                      <span>武力 <b>{person.war}</b></span>
                    </span>
                    {kind === "subvert" && <span className="baye-diplomacy-condition">太守忠诚须不高于 {SUBVERT_DEVOTION_LIMIT}</span>}
                    {kind === "induce" && <span className={`baye-diplomacy-condition${strength.eligible ? " is-met" : ""}`}>
                      己方 {strength.ownCities} 城 / {strength.ownTroops.toLocaleString()} 兵 · 对方 {strength.enemyCities} 城 / {strength.enemyTroops.toLocaleString()} 兵（含预备役） · {strength.reason ?? "已满足劝降条件，成功率最高5%"}
                    </span>}
                  </label>
                );
              })}
              {!officerTargets.length && <div className="baye-goods-empty">
                <GameIcon name={commandIcons[kind]} size={28} /><b>暂无符合条件的目标</b>
              </div>}
            </div>
          </section>
        )}
        {kind === "surrender" && (
          <div className="baye-field baye-target-field">
            <span>目标俘虏</span>
            <div
              className="baye-captive-list"
              role="radiogroup"
              aria-label="目标俘虏"
            >
              {!officerTargets.length && (
                <p className="muted">本城没有可招降的俘虏</p>
              )}
              {officerTargets.map((t) => (
                <label
                  key={t.id}
                  className={`baye-captive-row ${
                    target === t.id ? "selected" : ""
                  }`}
                >
                  <input
                    type="radio"
                    name="surrender-target"
                    checked={target === t.id}
                    onChange={() => setTarget(t.id)}
                  />
                  <OfficerAvatar name={t.name} size={30} />
                  <span className="baye-captive-name">{t.name}</span>
                  <span>
                    忠
                    <b
                      className={
                        t.devotion <= 60 ? "devotion-low" : "devotion-high"
                      }
                    >
                      {t.devotion}
                    </b>
                  </span>
                  <span>
                    智<b>{t.iq}</b>
                  </span>
                </label>
              ))}
            </div>
          </div>
        )}
        {surrenderTarget && (
          <div className="baye-target-card" aria-label="目标武将情报">
            <OfficerAvatar name={surrenderTarget.name} size={40} />
            <div className="baye-target-card-body">
              <span className="baye-target-card-name">
                {surrenderTarget.name}
                <small>
                  {ruler(state, surrenderTarget.oldForceId)?.name ?? "在野"} ·
                  等级{surrenderTarget.level}
                </small>
              </span>
              <span>
                忠诚{" "}
                <b
                  className={
                    surrenderTarget.devotion <= 60
                      ? "devotion-low"
                      : "devotion-high"
                  }
                >
                  {surrenderTarget.devotion}
                </b>
                /100 · 智力 <b>{surrenderTarget.iq}</b>
              </span>
              <small>
                {surrenderTarget.devotion <= 60
                  ? "忠诚不高于60，通过智力门后即有归降机会。"
                  : "忠诚高于60，需先削低忠诚；多将依次尝试可叠加削减。"}
              </small>
            </div>
          </div>
        )}
        {["reward", "confiscate"].includes(kind) && (
          <section className="baye-goods-selection" aria-label={kind === "reward" ? "选择赏赐道具" : "选择没收装备"}>
            <div className="baye-recon-heading">
              <b>{kind === "reward" ? "城中道具" : `${o?.name ?? "武将"}的装备`}</b>
              <span>{goods.length} 件 · 单选</span>
            </div>
            <div className="baye-goods-grid" role="radiogroup" aria-label="道具">
              {goods.map((g, index) => (
                <label key={`${g.id}-${index}`} className={`baye-goods-card${good === g.id ? " selected" : ""}`}>
                  <input type="radio" name="command-goods" checked={good === g.id}
                    onChange={() => setGoods(g.id)} />
                  <span className="baye-inventory-symbol">
                    <GameIcon name={g.arm_code ? "armament" : g.iq ? "intellect" : g.at ? "attack" : "reward"} size={24} />
                  </span>
                  <span className="baye-goods-body">
                    <span className="baye-goods-title"><b>{g.name}</b><small>{g.useflag ? "消耗品" : "装备"}</small></span>
                    <span className="baye-goods-effects">
                      {g.at !== 0 && <span>武力 {signed(g.at)}</span>}
                      {g.iq !== 0 && <span>智力 {signed(g.iq)}</span>}
                      {g.move !== 0 && <span>移动 {signed(g.move)}</span>}
                      {g.arm_code > 0 && <span>转为{g.arm_code === 1 ? "水军" : g.arm_code === 2 ? "玄兵" : "极兵"}</span>}
                    </span>
                    {kind === "reward" && g.arm_code === 2 && <small className="baye-goods-condition">需智力大于 105</small>}
                    {kind === "reward" && g.arm_code === 3 && <small className="baye-goods-condition">需武力大于 105</small>}
                  </span>
                  <span className="baye-goods-status">{good === g.id ? "已选" : "选择"}</span>
                </label>
              ))}
              {!goods.length && <div className="baye-goods-empty">
                <GameIcon name={commandIcons[kind]} size={28} />
                <b>{kind === "reward" ? "暂无可赏赐道具" : "该武将暂无装备"}</b>
              </div>}
            </div>
            {o && single && !single.error && goods.length > 0 && (
              <div className="baye-goods-preview" role="status" aria-label="道具操作效果预览">
                <b>{o.name} · {labels[kind]}后</b>
                {[
                  { label: "武力", before: o.war, after: single.state.officers.find(p => p.id === o.id)!.war },
                  { label: "智力", before: o.iq, after: single.state.officers.find(p => p.id === o.id)!.iq },
                  { label: "忠诚", before: o.devotion, after: single.state.officers.find(p => p.id === o.id)!.devotion },
                ].map(metric => (
                  <span key={metric.label}>{metric.label} {metric.before} → <strong>{metric.after}</strong></span>
                ))}
              </div>
            )}
          </section>
        )}
        {kind === "trade" && (
          <section className="baye-trade-direction" aria-label="交易方向">
            <div className="baye-recon-heading"><b>交易方向</b></div>
            <div className="baye-trade-options" role="radiogroup" aria-label="交易方向">
              {[{ sell: false, title: "买入粮草", price: "5 金 → 1 粮", detail: `可买入 ${Math.floor(city.money / 5).toLocaleString()} 粮` },
                { sell: true, title: "卖出粮草", price: "1 粮 → 2 金", detail: `可卖出 ${city.food.toLocaleString()} 粮` }].map(option => (
                <label key={String(option.sell)} className={`baye-trade-option${sell === option.sell ? " selected" : ""}`}>
                  <input type="radio" name="trade-direction" checked={sell === option.sell}
                    onChange={() => { setSell(option.sell); setAmount(1); }} />
                  <span className="baye-trade-option-body">
                    <b>{option.title}</b>
                    <strong>{option.price}</strong>
                    <small>{option.detail}</small>
                  </span>
                  <span className="baye-trade-selected">{sell === option.sell ? "已选" : "选择"}</span>
                </label>
              ))}
            </div>
          </section>
        )}
        {kind === "treat" && (
          <label className="baye-field">
            <span>每将宴请次数 · {amount} 次</span>
            <input type="range" min={1} max={10} step={1} aria-label="宴请次数滑动条"
              className="baye-banquet-slider"
              style={{ background: `linear-gradient(to right, #bea35f ${((amount - 1) / 9) * 100}%, #475247 ${((amount - 1) / 9) * 100}%) center / 100% 6px no-repeat` }}
              value={amount} onChange={(e) => setAmount(+e.target.value)} />
            <input type="number" min={1} max={10} step={1} aria-label="宴请次数"
              value={amount} onChange={(e) => setAmount(Math.max(1, Math.min(10, Math.trunc(+e.target.value || 1))))} />
          </label>
        )}
        {kind === "treat" && <p className="muted">每将花费 {amount * co.money} 金 · 已选 {ids.length} 将，合计 {ids.length * amount * co.money} 金；金钱不足的武将会跳过。</p>}
        {kind === "recruit" && (
          <section className="baye-recruit" aria-labelledby="recruit-heading">
            <div className="baye-recruit-heading">
              <div><span className="baye-recruit-kicker">招募新军</span><h3 id="recruit-heading"><GameIcon name={commandIcons.recruit} size={22} />征兵人数</h3></div>
              <div className="baye-recruit-count"><strong>{amount.toLocaleString()}</strong><span> / {max.toLocaleString()} 人</span></div>
            </div>
            <input
              className="baye-recruit-slider"
              type="range"
              min={max > 0 ? 1 : 0}
              max={max}
              step={1}
              disabled={max === 0}
              aria-label="征兵数量滑动条"
              aria-valuetext={`${amount}人，本次最多${max}人`}
              style={{ background: `linear-gradient(to right, #d3b773 ${max > 1 ? Math.max(0, Math.min(100, (amount - 1) / (max - 1) * 100)) : 0}%, #465044 0%) center / 100% 8px no-repeat` }}
              value={Math.min(max, amount)}
              onChange={(e) => setAmount(Number(e.target.value))}
            />
            <div className="baye-recruit-scale"><span>{max > 0 ? '1 人' : '0 人'}</span><span>本次可征 {max.toLocaleString()} 人</span></div>
            <div className="baye-recruit-controls">
              <div className="baye-recruit-presets" aria-label="快速选择征兵人数">
                {[{ label: '四分之一', ratio: .25 }, { label: '一半', ratio: .5 }, { label: '最大', ratio: 1 }].map(({ label, ratio }) => (
                  <button key={label} type="button" disabled={max === 0}
                    onClick={() => setAmount(Math.max(1, Math.floor(max * ratio)))}>{label}</button>
                ))}
              </div>
              <label className="baye-recruit-input">精确人数<input type="number" min={max > 0 ? 1 : 0} max={max} step={1}
                aria-label="征兵数量" disabled={max === 0} value={max === 0 ? 0 : amount}
                onChange={(e) => setAmount(Math.max(0, Math.min(max, Math.trunc(Number(e.target.value) || 0))))} /><span>人</span></label>
            </div>
            <div className="baye-recruit-preview" aria-live="polite">
              <div><span>花费金钱</span><b>{single && !single.error ? (city.money - single.state.cities[cityId].money).toLocaleString() : '—'}<small> 金</small></b></div>
              <div><span>剩余人口</span><b>{single && !single.error ? single.state.cities[cityId].population.toLocaleString() : '—'}<small> 人</small></b></div>
              <div><span>征后民忠</span><b>{single && !single.error ? single.state.cities[cityId].devotion : '—'}<small> / 100</small></b></div>
              <div><span>征后预备役</span><b>{single && !single.error ? single.state.cities[cityId].reserve.toLocaleString() : '—'}<small> 人</small></b></div>
            </div>
            <p className="baye-recruit-note">拖动滑杆调整人数，新兵进入本城预备役。每城每月仅可征兵一次，少征也会用掉本月机会。</p>
          </section>
        )}
        {kind === "trade" && (
          <label className="baye-field">
            <span>
              {multiple ? "每将数量" : "数量"} · 上限{max}
            </span>
            <input type="range" min={max > 0 ? 1 : 0} max={max}
              step={1} aria-label="交易数量滑动条" disabled={max === 0}
              value={Math.min(max, amount)} onChange={e => setAmount(Number(e.target.value))} />
            <input
              type="number"
              min={1}
              max={max}
              aria-label="交易数量"
              value={amount}
              onChange={(e) => setAmount(+e.target.value)}
            />
            <button type="button" onClick={() => setAmount(max)}>
              最大
            </button>
          </label>
        )}
        {kind === "battle" && (
          <>
            <label className="baye-field">
              <span>携带粮草 · 库存{city.food}</span>
              <input
                type="range"
                min={city.food > 0 && ids.length > 0 ? 1 : 0}
                max={city.food}
                value={food}
                onChange={(e) => setFood(+e.target.value)}
              />
              <input
                aria-label="携带粮草数量"
                type="number"
                min={city.food > 0 && ids.length > 0 ? 1 : 0}
                max={city.food}
                value={food}
                onChange={(e) => setFood(+e.target.value)}
              />
            </label>
            <div className="baye-battle-food-advice" aria-live="polite">
              <p className="muted">所选兵力 {selectedTroops.toLocaleString()} · 预计每日耗粮 {foodRecommendation.dailyFood.toLocaleString()}</p>
              <p className="muted">按30天口粮推荐 {foodRecommendation.requiredFood.toLocaleString()} 粮（含1粮余量）；增减出征武将时自动更新，可手动调整。</p>
              {foodRecommendation.shortfall > 0 && <p className="muted">库存不足推荐用量，已按库存推荐 {foodRecommendation.food.toLocaleString()} 粮，缺口 {foodRecommendation.shortfall.toLocaleString()} 粮。</p>}
              <button type="button" disabled={food === foodRecommendation.food}
                onClick={() => setFood(foodRecommendation.food)}>使用推荐粮草（{foodRecommendation.food.toLocaleString()}）</button>
            </div>
            <p className="muted">按原版八向阵型自动布阵</p>
          </>
        )}
        {kind === "transport" && (
          <section className="baye-transport-cargo" aria-label="输送物资数量">
            <div className="baye-recon-heading">
              <b>输送物资</b>
              <span>{city.name} → {destination?.name ?? "未选择目标"}</span>
            </div>
            <div className="baye-transport-resources">
              {[
                { label: "粮草", value: food, stock: city.food, set: setFood, unit: "粮" },
                { label: "金钱", value: money, stock: city.money, set: setMoney, unit: "金" },
                { label: "预备役", value: arms, stock: city.reserve, set: setArms, unit: "人" },
              ].map(resource => (
                <div className="baye-transport-resource" key={resource.label}>
                  <div className="baye-transport-resource-head">
                    <b><IconLabel label={resource.label} /></b>
                    <small>库存 {resource.stock.toLocaleString()}</small>
                  </div>
                  <label className="baye-transport-amount">
                    <input type="number" min={0} max={resource.stock} step={1}
                      aria-label={`输送${resource.label}数量`} value={resource.value}
                      onChange={e => resource.set(Math.max(0, Math.min(resource.stock, Math.trunc(Number(e.target.value) || 0))))} />
                    <span>{resource.unit}</span>
                  </label>
                  <input type="range" min={0} max={resource.stock} step={1}
                    aria-label={`输送${resource.label}滑动条`} value={resource.value}
                    disabled={resource.stock === 0}
                    onChange={e => resource.set(Number(e.target.value))} />
                  <div className="baye-transport-shortcuts">
                    {[{ text: "清空", ratio: 0 }, { text: "一半", ratio: .5 }, { text: "全部", ratio: 1 }].map(choice => (
                      <button type="button" key={choice.text} disabled={resource.stock === 0}
                        onClick={() => resource.set(Math.floor(resource.stock * choice.ratio))}>{choice.text}</button>
                    ))}
                  </div>
                  <small className="baye-transport-remaining">本城剩余 <b>{(resource.stock - resource.value).toLocaleString()}</b> {resource.unit}</small>
                </div>
              ))}
            </div>
          </section>
        )}
        {multiple && (
          <div className="baye-batch-preview" aria-live="polite">
            <p>
              已选 {ids.length} 人 · 可执行 <b>{batch?.executed.length ?? 0}</b>{" "}
              人
              {batch?.skipped.length
                ? ` · 跳过 ${batch.skipped.length} 人`
                : ""}
            </p>
            {batch?.skipped.map(({ command, error }) => (
              <p className="muted" key={command.officerId}>
                {state.officers.find((o) => o.id === command.officerId)?.name}：
                {error}
              </p>
            ))}
          </div>
        )}
        <div className="baye-command-summary">
          <span>
            {multiple ? (
              `预计总消耗：体力 ${
                co.thew * (batch?.executed.length ?? 0)
              }（每将${co.thew}） · 金钱 ${spentMoney}`
            ) : (
              <>
                消耗：体力 {co.thew}
                {single && !single.error && (
                  <>
                    {" "}
                    · 金钱 {city.money} → {single.state.cities[cityId].money} ·
                    粮草 {city.food} → {single.state.cities[cityId].food}
                  </>
                )}
              </>
            )}
          </span>
          <strong>{error ?? "可以执行"}</strong>
        </div>
        <div className="baye-actions">
          <button type="button" onClick={onClose}>
            取消
          </button>
          <button className="primary" type="submit" disabled={!!error}>
            <GameIcon name={commandIcons[kind]} size={18} />
            确认{labels[kind]}
            {multiple ? `（${batch?.executed.length ?? 0}人）` : ""}
          </button>
        </div>
      </form>
      {confirm && (
        <Dialog
          title={`确认${labels[kind]}${o?.name}？`}
          onClose={() => setConfirm(false)}
        >
          <p>此操作立即生效。</p>
          <div className="baye-actions">
            <button onClick={() => setConfirm(false)}>取消</button>
            <button className="danger" onClick={() => onSubmit(command)}>
              确认{labels[kind]}
            </button>
          </div>
        </Dialog>
      )}
    </Dialog>
  );
}
