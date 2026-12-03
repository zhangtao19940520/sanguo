import { useEffect, useRef, useState } from 'react';
import type { BattleAction, BattleState, BattleUnit, GameState, Encounter } from '../engine';
import { attackRange, canAttack, distance, key, MAX_ROUNDS, movementBudget, reachable, sideName, tacticRange, totalTroops, unitAt, terrainAt, TERRAIN_INFO } from '../engine';
import { BattleMap, UnitSprite } from './BattleMap';
import { OfficerAvatar } from './OfficerAvatar';
import { ConfirmDialog } from './ConfirmDialog';

const unitLabel = { infantry: '步', archer: '弓', cavalry: '骑', navy: '水' };
const actionLabel = { move: '移动', attack: '攻击', fire: '火攻', confuse: '混乱', duel: '单挑' };
type Mode = keyof typeof actionLabel;
const number = (n: number) => n.toLocaleString();

export function BattleChoice({ state, encounter, onChoose, onCancel }: {
  state: GameState; encounter: Encounter; onChoose: (manual: boolean) => void; onCancel?: () => void;
}) {
  const defending = encounter.defenderForceId === state.playerForceId;
  const target = state.cities[encounter.targetCityId];
  return <div className="war-choice-wrap">
    <section className="war-choice" role="dialog" aria-modal="true" aria-labelledby="war-choice-title">
      <div className="war-eyebrow">{defending ? '急报 · 敌军来袭' : '军令 · 出征在即'}</div>
      <h1 id="war-choice-title">{target.name}之战</h1>
      <p className="muted">{defending ? `${state.forces[encounter.attackerForceId].name}军从${state.cities[encounter.fromCityId].name}来攻，请主公决断。` : `军队已集结，选择此次攻城的指挥方式。`}</p>
      <div className="war-matchup">
        <div><span>攻方 · {state.forces[encounter.attackerForceId].name}</span><strong>{number(encounter.attackTroops)}</strong><small>{encounter.attackerIds.map((id) => state.officers[id].name).join('、')}</small></div>
        <span className="war-versus">对阵</span>
        <div><span>守方 · {state.forces[encounter.defenderForceId].name}</span><strong>{number(target.troops)}</strong><small>城防 {target.defense} · 据城而守</small></div>
      </div>
      <p className="war-footnote">手操由统率最高的至多四名武将指挥，全部兵力均分成队，其余武将随军。</p>
      <div className="war-choice-actions">
        <button className="primary" autoFocus onClick={() => onChoose(true)}><b>{defending ? '亲自守城' : '亲自攻城'}</b><span>部署部队 · 指挥战术 · 争夺城门</span></button>
        <button onClick={() => onChoose(false)}><b>自动战斗</b><span>交由将领指挥，直接查看战报</span></button>
      </div>
      <p className="war-footnote">{defending ? '战斗结束后继续本月其余军务，所有战事处理完毕才进入下月。' : `此役消耗军粮 ${number(Math.ceil(encounter.attackTroops * 0.3))}，参战武将使用本月行动。`}</p>
      {onCancel && <button className="war-cancel" onClick={onCancel}>取消出征</button>}
    </section>
  </div>;
}

export function BattleScreen({ battle: b, onAction, onFinish, error }: {
  battle: BattleState; onAction: (action: BattleAction) => void; onFinish: () => void; error: string | null;
}) {
  const [selectedId, setSelectedId] = useState<string | null>(b.units.find((u) => u.side === b.playerSide)?.id ?? null);
  const [mode, setMode] = useState<Mode>('move');
  const [retreat, setRetreat] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const logEnd = useRef<HTMLDivElement>(null);
  useEffect(() => { const pane = logEnd.current?.parentElement; if (pane) pane.scrollTop = pane.scrollHeight; }, [b.logs.length]);
  const selected = b.units.find((u) => u.id === selectedId && u.troops > 0);
  const own = selected?.side === b.playerSide;
  const deployment = b.phase === 'deployment';
  const ready = !!selected && own && !selected.acted && b.phase === 'combat' && b.activeSide === b.playerSide;
  const moves = new Set(ready && !menuOpen && !selected.moved && mode === 'move' ? reachable(b, selected).map(key) : []);
  const targets = b.units.filter((u) => {
    if (menuOpen || !ready || !selected || u.side === b.playerSide || u.troops <= 0 || mode === 'move') return false;
    if (mode === 'fire' || mode === 'confuse') return selected.intelligence >= 85 && selected.cooldown === 0 && tacticRange(selected, u);
    return mode === 'duel' ? distance(selected, u) === 1 && !selected.duelUsed && !u.duelUsed && selected.officerId !== null && u.officerId !== null : canAttack(selected, u);
  });
  const select = (u: BattleUnit) => { setSelectedId(u.id); setMode('move'); setMenuOpen(u.side === b.playerSide); };
  const clickCell = (x: number, y: number) => {
    if (b.result) return;
    const u = unitAt(b, { x, y });
    if (u && targets.some((t) => t.id === u.id) && selected && mode !== 'move') {
      onAction({ type: mode, unitId: selected.id, targetId: u.id }); setMode('move'); setMenuOpen(false); return;
    }
    if (u) { select(u); return; }
    if (menuOpen) { setMenuOpen(false); return; }
    if (!selected || !own) return;
    if (deployment) onAction({ type: 'deploy', unitId: selected.id, x, y });
    else if (mode === 'move') { onAction({ type: 'move', unitId: selected.id, x, y }); if (moves.has(key({ x, y }))) { setMode('attack'); setMenuOpen(true); } }
  };
  const hint = menuOpen ? '在部队旁选择军令；点空地或按 Esc 收起菜单。' : deployment ? '选择己方部队，再点击部署区域中的空格调整位置。准备好后开始战斗。'
    : b.result ? '战斗已结束。确认战果后返回战略地图。'
    : !selected ? '点击己方部队，在弹出的军令中选择行动。'
    : !own ? '正在查看敌军。选择己方部队继续指挥。'
    : selected.acted ? '这支部队已完成行动，请选择其他部队或结束我方阶段。'
    : mode === 'move' ? `${selected.name}：点击蓝色区域移动，点击部队可更换军令。`
    : `${selected.name} · ${actionLabel[mode]}：${targets.length ? '点击红色标记的敌军施放。' : '当前没有有效目标，可先移动接敌。'}`;
  const resultLabels = { gate: '城门失守 · 城池告破', annihilation: b.result?.winner === b.playerSide ? '全歼敌军' : '我军全线溃败', timeout: '守军坚守成功 · 攻军粮尽', retreat: '攻军撤退' };

  const orderMenu = menuOpen && selected && own ? <div className="unit-orders-popover" role="dialog" aria-label={`${selected.name}的军令`}>
    <div className="unit-orders-heading"><div><b>{selected.name}</b><small>{deployment ? '战前部署' : selected.acted ? '本阶段已行动' : selected.moved ? '已移动 · 可继续行动' : '请选择军令'}</small></div><button aria-label="关闭军令" onClick={() => setMenuOpen(false)}>关闭</button></div>
    {deployment ? <button className="deploy-order" onClick={() => { setMode('move'); setMenuOpen(false); }}>调整部署<small>点击己方部署区的空地</small></button> : <div className="unit-order-options">
      {(Object.keys(actionLabel) as Mode[]).map((a) => <button key={a} disabled={!ready || (a === 'move' && selected.moved) || ((a === 'fire' || a === 'confuse') && (selected.intelligence < 85 || selected.cooldown > 0)) || (a === 'duel' && (selected.duelUsed || selected.officerId === null))}
        onClick={() => { setMode(a); setMenuOpen(false); }}>{actionLabel[a]}<small>{a === 'move' ? selected.moved ? '本阶段已移动' : `${movementBudget(selected)} 点移动` : a === 'attack' ? `${attackRange(selected)} 格射程` : a === 'duel' ? selected.duelUsed ? '本场已单挑' : '相邻 · 每场一次' : selected.intelligence < 85 ? '需要智力 85' : selected.cooldown ? `冷却 ${selected.cooldown} 回合` : '范围 3 格'}</small></button>)}
      <button disabled={!ready} onClick={() => { onAction({ type: 'wait', unitId: selected.id }); setMenuOpen(false); }}>待机<small>防守减伤 10%</small></button>
    </div>}
  </div> : null;

  return <main className="battle-screen">
    <header className="battle-header">
      <div><div className="war-eyebrow">{b.playerSide === 'attacker' ? '亲征 · 攻城战' : '迎敌 · 守城战'}</div><h1>{b.cityName}之战</h1></div>
      <div className="battle-round"><strong>{deployment ? '战前部署' : b.result ? '战斗结束' : `第 ${b.round} / ${MAX_ROUNDS} 回合`}</strong><span>{b.water ? '水城战场 · 水兵优势' : '陆地战场'} · 城防 {b.defense}</span></div>
      <div className="battle-phase-actions">
        {deployment ? <button className="primary" onClick={() => { setMenuOpen(false); onAction({ type: 'start' }); }}>部署完毕 · 开战</button>
          : !b.result && <><button className="primary" onClick={() => { onAction({ type: 'endPhase' }); setMode('move'); setMenuOpen(false); }}>结束我方阶段</button>{b.playerSide === 'attacker' && <button onClick={() => setRetreat(true)}>撤退</button>}</>}
        {b.result && <button className="primary" onClick={onFinish}>确认战果 · 返回</button>}
      </div>
    </header>
    <div className="battle-layout">
      <section className="battle-field" aria-label="战场">
        <div className="battle-score">
          <span className="battle-atk-label">攻军 <b>{number(totalTroops(b, 'attacker'))}</b></span>
          <span>城门控制 <b>{b.gateHold} / 2</b></span>
          <span className="battle-def-label">守军 <b>{number(totalTroops(b, 'defender'))}</b></span>
        </div>
        <BattleMap battle={b} selected={selected} moves={moves} targets={targets} onCell={clickCell} orderMenu={orderMenu} onDismissOrders={() => setMenuOpen(false)} />
        <div className="battle-hint" role="status">{error || hint}</div>
      </section>
      <aside className="battle-sidebar">
        {b.result ? <section className="battle-result" role="status"><div className="war-eyebrow">战果</div><h2>{b.result.winner === b.playerSide ? '此战告捷' : '此战失利'}</h2><p>{resultLabels[b.result.reason]}</p><p>{b.result.reason === 'retreat' || b.result.reason === 'timeout' ? `攻军返回 ${number(Math.floor(totalTroops(b, 'attacker') * (b.result.reason === 'retreat' ? 0.7 : 0.8)))} 兵。` : `攻军余兵 ${number(totalTroops(b, 'attacker'))} · 守军余兵 ${number(totalTroops(b, 'defender'))}`}</p><small>确认后处理城池归属、将领战死、俘虏及逃亡。</small></section>
          : <section className="battle-inspector">
            <div className="war-eyebrow">{selected ? `${sideName(selected.side)}部队${own ? ' · 我军' : ' · 敌军'}` : '部队情报'}</div>
            {selected ? <><div className="battle-officer"><OfficerAvatar name={selected.name} size={54} /><div><h2>{selected.name}</h2><span>{unitLabel[selected.unitType]}兵 · {number(selected.troops)} / {number(selected.initialTroops)}</span></div></div><dl><div><dt>统率</dt><dd>{selected.leadership}</dd></div><div><dt>武力</dt><dd>{selected.war}</dd></div><div><dt>智力</dt><dd>{selected.intelligence}</dd></div><div><dt>士气</dt><dd>{selected.morale}</dd></div></dl><p className="muted">{deployment ? '可调整部署位置' : selected.acted ? '本阶段已行动' : selected.moved ? '已移动 · 可下达战术指令' : '可移动 · 可行动'}{selected.cooldown > 0 ? ` · 计谋冷却 ${selected.cooldown}` : ''}</p></> : <p>点击战场中的部队查看。</p>}
          </section>}
        {selected && <section className="battle-troop-detail"><UnitSprite type={selected.unitType} side={selected.side} onWater={terrainAt(b, selected) === 'water'} /><div><b>{unitLabel[selected.unitType]}兵编队</b><span>{movementBudget(selected)} 点移动 · {attackRange(selected)} 格射程</span><small>驻于{TERRAIN_INFO[terrainAt(b, selected)].name}</small></div></section>}
        <section className="battle-objective"><div className="war-eyebrow">取胜条件</div><p>{b.playerSide === 'attacker' ? '歼灭守军，或独占城门并守过两轮敌军反攻。' : '歼灭攻军，或坚守十五回合。及时争夺城门，阻止敌军连续控制。'}</p><small>步克弓 · 弓克骑 · 骑克步<br />进攻后不可移动；未行动部队在阶段结束时自动待机。</small></section>
        <section className="battle-journal"><h3>阵前军报 <span>{b.logs.length}</span></h3><div className="battle-journal-lines" role="log" aria-label="战场日志">{b.logs.map((line, i) => <p key={i}>{line}</p>)}<div ref={logEnd} /></div></section>
      </aside>
    </div>
    {retreat && <ConfirmDialog message={`撤退将损失现存攻军的 30%，预计 ${number(Math.floor(totalTroops(b, 'attacker') * 0.7))} 兵返回出发城。确定撤退？`} onCancel={() => setRetreat(false)} onConfirm={() => { setRetreat(false); onAction({ type: 'retreat' }); }} />}
  </main>;
}
