import type { GameState, ID, UnitType } from '../engine';
import { Modal } from './Modal';
import { OfficerAvatar } from './OfficerAvatar';
import { StatIcon, CmdIcon } from './icons';
import { STAT_HEADS, useOfficerSort } from './officerSelection';
import { AllocCompare } from './AllocateModal';
import { officerCap } from './allocate';

const UNIT_BADGE: Record<UnitType, string> = { infantry: '步', archer: '弓', cavalry: '骑', navy: '水' };

interface Props {
  state: GameState;
  cityId: ID;
  onClose: () => void;
  onSelectCity: (id: ID) => void;
  onAllocate: () => void;
}

/* 城池信息弹窗：状态七维 + 邻城 + 武将表 + 俘虏（只读）。
   兵力分配统一走「分配兵力」专门弹窗（Q3 单一入口）；本表兵力列只读，
   己方城显示 分配/最大 对比值；敌方/空城全只读（侦察）。 */
export function CityDetail({ state, cityId, onClose, onSelectCity, onAllocate }: Props) {
  const city = state.cities[cityId];
  const isOwn = city.forceId === state.playerForceId;
  const force = city.forceId !== null ? state.forces[city.forceId] : null;
  const officers = state.officers.filter(
    (o) => o.status === 'active' && o.cityId === city.id && o.forceId === city.forceId,
  );
  const { displayed, sort, toggleSort } = useOfficerSort(officers);
  const captives = state.officers.filter((o) => o.status === 'captive' && o.cityId === city.id);
  const assignedTotal = officers.reduce((a, o) => a + (o.troops ?? 0), 0);
  const reserve = city.troops - assignedTotal;
  const governor = officers.find((o) => o.id === force?.rulerId)?.name ?? officers[0]?.name ?? '—';

  return (
    <Modal kicker={`${force?.name ?? '空城'} · 城池详情`} title={city.name} onClose={onClose} className="detail-modal">
      <div className="detail-sub">太守 {governor}</div>
      <div className="grid city-stats">
        {([
          ['agriculture', '农业', city.agriculture],
          ['commerce', '商业', city.commerce],
          ['security', '治安', city.security],
          ['defense', '城防', city.defense],
          ['troops', '兵力', city.troops],
          ['gold', '金', city.gold],
          ['food', '粮', city.food],
        ] as const).map(([key, label, value]) => (
          <div className="city-stat" key={key}>
            <span className="city-stat-label"><StatIcon k={key} />{label}</span>
            <strong>{value.toLocaleString()}</strong>
          </div>
        ))}
      </div>

      <div className="chips">
        邻城：
        {city.neighbors.map((n) => (
          <button key={n} className="chip" onClick={() => onSelectCity(n)}>{state.cities[n].name}</button>
        ))}
      </div>

      <div className="officer-heading">
        <h4>武将 <span>{officers.length}</span></h4>
        {isOwn && (
          <div className="selbar">
            <button onClick={onAllocate}>
              <CmdIcon k="assign" />分配兵力
            </button>
          </div>
        )}
      </div>
      {isOwn && (
        <div className="muted cmd-hint detail-alloc-hint">
          预备 {reserve.toLocaleString()} · 已分配 {assignedTotal.toLocaleString()} / 总兵力 {city.troops.toLocaleString()}
        </div>
      )}
      <div className="officer-scroll detail-scroll">
        <table className="detail-table">
          <thead>
            <tr>
              <th />
              <th>姓名</th>
              <th>兵</th>
              <th>{isOwn ? '兵力' : '部曲'}</th>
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
                <td><OfficerAvatar name={o.name} size={30} /></td>
                <td><b>{o.name}</b></td>
                <td><span className={`unit unit-${o.unitType ?? 'infantry'}`}>{UNIT_BADGE[o.unitType ?? 'infantry']}</span></td>
                <td>
                  {isOwn
                    ? <AllocCompare value={o.troops ?? 0} max={officerCap(o)} />
                    : <span className="num">{(o.troops ?? 0).toLocaleString()}</span>}
                </td>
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

      {captives.length > 0 && (
        <div className="captives">
          <h4>俘虏（{captives.length}）</h4>
          <div className="captive-list">
            {captives.map((t) => (
              <span key={t.id} className="captive-item">
                <OfficerAvatar name={t.name} size={26} />
                {t.name}
                <small>统{t.leadership} 忠{t.loyalty}</small>
              </span>
            ))}
          </div>
          {isOwn && <div className="muted cmd-hint">处置俘虏请从城池菜单「人事 → 俘虏处置」进入。</div>}
        </div>
      )}
    </Modal>
  );
}