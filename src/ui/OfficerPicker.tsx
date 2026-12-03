import { useMemo } from 'react';
import type { Command, DevelopStat, GameState, ID, UnitType } from '../engine';
import { MARCH_MIN_TROOPS, RECRUIT_COST, CITY_MAX_TROOPS, recruitCap } from '../engine';
import { Modal } from './Modal';
import { OfficerAvatar } from './OfficerAvatar';
import { CmdIcon } from './icons';
import { STAT_HEADS, useOfficerSelection, useOfficerSort } from './officerSelection';

const UNIT_BADGE: Record<UnitType, string> = { infantry: '步', archer: '弓', cavalry: '骑', navy: '水' };

export type PickerCommand =
  | { kind: 'develop'; stat: DevelopStat }
  | { kind: 'search' }
  | { kind: 'recruit' }
  | { kind: 'march'; target: ID }
  | { kind: 'move'; target: ID }
  | { kind: 'employ'; target: ID };

const DEVELOP_LABEL: Record<DevelopStat, string> = {
  agriculture: '开发农业',
  commerce: '开发商业',
  security: '巡查治安',
  defense: '修筑城防',
};

export function commandLabel(command: PickerCommand): string {
  switch (command.kind) {
    case 'develop': return DEVELOP_LABEL[command.stat];
    case 'search': return '搜索人才';
    case 'recruit': return '征兵';
    case 'march': return '出征';
    case 'move': return '移动';
    case 'employ': return '登用';
  }
}

interface Props {
  state: GameState;
  cityId: ID;
  command: PickerCommand;
  onClose: () => void;
  onCommand: (c: Command) => void;
  onCommandMany: (cmds: Command[]) => void;
}

/* 轻量选将弹窗：按指令定制底部预览与执行。勾选/排序/Shift 连选与旧武将表一致。 */
export function OfficerPicker({ state, cityId, command, onClose, onCommand, onCommandMany }: Props) {
  const city = state.cities[cityId];
  const officers = useMemo(
    () => state.officers.filter((o) => o.status === 'active' && o.cityId === city.id && o.forceId === city.forceId),
    [state, city.id, city.forceId],
  );
  const { displayed, sort, toggleSort } = useOfficerSort(officers);
  const { checked, toggle, selectAll, selectNone, clear, idleChecked, checkedIds, checkedOfficers } =
    useOfficerSelection(officers, displayed);

  const nLabel = idleChecked.length > 0 ? `（${idleChecked.length}将）` : '';
  const recruiter = idleChecked.length ? idleChecked.reduce((a, b) => (b.charm > a.charm ? b : a)) : null;
  const recruitAmount = recruiter ? recruitCap(recruiter) : 0;
  const marchTotal = checkedOfficers.reduce((a, o) => a + (o.troops ?? 0), 0);
  const isMarch = command.kind === 'march';
  const targetCity = 'target' in command ? state.cities[command.target] : null;
  const employTarget = command.kind === 'employ' ? state.officers[command.target] : null;

  const composition = useMemo(() => {
    const comp: Partial<Record<UnitType, number>> = {};
    for (const o of checkedOfficers) {
      const t = o.unitType ?? 'infantry';
      comp[t] = (comp[t] ?? 0) + 1;
    }
    return (Object.entries(comp) as Array<[UnitType, number]>).map(([t, n]) => `${UNIT_BADGE[t]}×${n}`).join(' ');
  }, [checkedOfficers]);

  const exec = (c: Command) => { onCommand(c); clear(); onClose(); };
  const execBatch = (cmds: Command[]) => { onCommandMany(cmds); clear(); onClose(); };

  /* 底部：按指令给出预览文案、禁用判定与执行动作 */
  let preview = '';
  let disabled = false;
  let run: () => void = () => {};
  let execLabel = '执行';
  switch (command.kind) {
    case 'develop':
      preview = idleChecked.length ? `已选 ${idleChecked.length} 将，各自开发一次` : '勾选武将执行';
      disabled = idleChecked.length === 0;
      execLabel = `${DEVELOP_LABEL[command.stat]}${nLabel}`;
      run = () => execBatch(idleChecked.map((o) => ({ type: 'develop', cityId: city.id, officerId: o.id, stat: command.stat })));
      break;
    case 'search':
      preview = idleChecked.length ? `已选 ${idleChecked.length} 将，各自搜索一次` : '勾选武将执行';
      disabled = idleChecked.length === 0;
      execLabel = `搜索人才${nLabel}`;
      run = () => execBatch(idleChecked.map((o) => ({ type: 'search', cityId: city.id, officerId: o.id })));
      break;
    case 'recruit':
      disabled = !recruiter || city.recruited || city.gold < RECRUIT_COST || city.troops + recruitAmount > CITY_MAX_TROOPS;
      preview = city.recruited ? '本月已征兵'
        : !recruiter ? '勾选一名武将执行'
        : city.gold < RECRUIT_COST ? `金不足 ${RECRUIT_COST}`
        : city.troops + recruitAmount > CITY_MAX_TROOPS ? '超出城池兵力上限'
        : `自动派 ${recruiter.name}（魅${recruiter.charm}）· ${RECRUIT_COST} 金 · +${recruitAmount.toLocaleString()} 兵`;
      execLabel = `征兵${recruitAmount ? ` ${recruitAmount.toLocaleString()}` : ''}`;
      run = () => recruiter && exec({ type: 'recruit', cityId: city.id, officerId: recruiter.id, count: recruitAmount });
      break;
    case 'march':
      disabled = checkedIds.length === 0 || marchTotal < MARCH_MIN_TROOPS;
      preview = checkedIds.length === 0 ? '勾选出征武将'
        : marchTotal < MARCH_MIN_TROOPS ? `出征兵力需 ≥ ${MARCH_MIN_TROOPS}`
        : `${checkedIds.length} 将 · ${marchTotal.toLocaleString()} 兵${composition ? ` · ${composition}` : ''}`;
      execLabel = `出征（${checkedIds.length}将 ${marchTotal.toLocaleString()}兵）`;
      run = () => exec({ type: 'march', officerIds: checkedIds, fromCityId: city.id, toCityId: command.target });
      break;
    case 'move':
      disabled = checkedIds.length === 0;
      preview = checkedIds.length ? `${checkedIds.length} 将移往 ${targetCity?.name}` : '勾选移动武将';
      execLabel = `移动（${checkedIds.length}将）`;
      run = () => exec({ type: 'move', officerIds: checkedIds, toCityId: command.target });
      break;
    case 'employ':
      disabled = idleChecked.length === 0;
      preview = idleChecked.length ? `${idleChecked.length} 将尝试登用 ${employTarget?.name}` : '勾选执行登用的武将';
      execLabel = `登用${nLabel}`;
      run = () => execBatch(idleChecked.map((o) => ({ type: 'employ', officerId: o.id, targetId: command.target })));
      break;
  }

  return (
    <Modal kicker={`${city.name} · 选将`} title={commandLabel(command)} onClose={onClose} className="picker-modal">
      {targetCity && command.kind !== 'employ' && (
        <div className="picker-target">目标：<b>{targetCity.name}</b>{command.kind === 'march' ? `（守军 ${targetCity.troops.toLocaleString()}）` : ''}</div>
      )}
      {employTarget && (
        <div className="picker-target">登用对象：<b>{employTarget.name}</b>（{employTarget.status === 'captive' ? '俘虏' : '在野'}）</div>
      )}
      <div className="selbar picker-selbar">
        <span className="muted">武将 {officers.length}</span>
        <button onClick={selectAll} disabled={officers.every((o) => o.acted)}>全选</button>
        <button onClick={selectNone} disabled={checked.size === 0}>全不选</button>
      </div>
      <div className="officer-scroll picker-scroll">
        <table className="picker-table">
          <thead>
            <tr>
              <th />
              <th />
              <th>姓名</th>
              <th>兵</th>
              {isMarch && <th>部曲</th>}
              {STAT_HEADS.map((h) => (
                <th key={h.key}>
                  <button className={`thsort${sort?.key === h.key ? ' active' : ''}`} onClick={() => toggleSort(h.key)}>
                    {h.label}{sort?.key === h.key ? (sort.dir === -1 ? '▼' : '▲') : ''}
                  </button>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {displayed.map((o) => (
              <tr key={o.id} className={o.acted ? 'acted' : ''}>
                <td>
                  <input type="checkbox" checked={checked.has(o.id)} readOnly onClick={(e) => toggle(o.id, e)} disabled={o.acted} />
                </td>
                <td className={!o.acted ? 'pick' : undefined} onClick={() => { if (!o.acted) toggle(o.id); }}>
                  <OfficerAvatar name={o.name} size={30} />
                </td>
                <td>
                  <b className={!o.acted ? 'pick' : undefined} onClick={() => { if (!o.acted) toggle(o.id); }}>{o.name}</b>
                </td>
                <td><span className={`unit unit-${o.unitType ?? 'infantry'}`}>{UNIT_BADGE[o.unitType ?? 'infantry']}</span></td>
                {isMarch && <td className="num">{(o.troops ?? 0).toLocaleString()}</td>}
                <td>{o.leadership}</td>
                <td>{o.war}</td>
                <td>{o.intelligence}</td>
                <td>{o.politics}</td>
                <td>{o.charm}</td>
                <td>{o.loyalty}</td>
                <td>{o.acted ? '已行动' : '待命'}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {officers.length === 0 && <div className="muted picker-empty">无在编武将</div>}
      </div>
      <div className="picker-footer">
        <span className="muted cmd-hint">{preview}</span>
        <div className="picker-actions">
          <button onClick={onClose}>取消</button>
          <button className="primary" disabled={disabled} onClick={run}>
            <CmdIcon k={command.kind === 'develop' ? command.stat : command.kind} />{execLabel}
          </button>
        </div>
      </div>
    </Modal>
  );
}