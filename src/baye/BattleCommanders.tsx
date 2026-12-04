import { OfficerAvatar } from '../ui/OfficerAvatar';
import type { Battle, Unit } from './types';

export function BattleCommanders({ battle, shownArms, onLocate }: {
  battle: Battle;
  shownArms: (unit: Unit) => number;
  onLocate: (unit: Unit) => void;
}) {
  return <div className="baye-battle-commanders" aria-label="双方主将">
    {([battle.playerSide, battle.playerSide === 0 ? 1 : 0] as const).map(side => {
      const own = side === battle.playerSide;
      const revealed = own || battle.intelligence;
      const commander = revealed ? battle.units.find(unit => unit.side === side) : undefined;
      const total = revealed ? battle.units.filter(unit => unit.side === side && unit.state !== 8)
        .reduce((sum, unit) => sum + Math.max(0, shownArms(unit)), 0) : null;
      const role = side === 0 ? '攻方' : '守方';
      return <section key={side} className={`baye-army-summary ${own ? 'is-ally' : 'is-enemy'}`} aria-label={own ? '我军战况' : '敌军战况'}>
        <button type="button" className="baye-commander-card"
        disabled={!commander || commander.state === 8}
        onClick={() => commander && onLocate(commander)}
        title={commander ? '定位主将' : own ? '暂无出战主将' : '施展君主谍报后显示敌方主将'}>
        {commander ? <OfficerAvatar name={commander.name} size={32} /> : <span className="baye-commander-unknown" aria-hidden="true">?</span>}
        <span className="baye-commander-identity">
          <small>{own ? '我军' : '敌军'}主将 · {role}</small>
          <b>{commander?.name ?? (own ? '暂无主将' : '身份未明')}</b>
          {commander?.state === 8 && <small className="baye-army-note">已溃败</small>}
          {!revealed && <small className="baye-army-note">需君主谍报</small>}
        </span>
        </button>
        <div className="baye-army-totals">
          <span><small>总兵力</small><b>{total === null ? '未知' : total.toLocaleString()}</b></span>
          <span><small>粮草</small><b>{revealed ? battle.food[side].toLocaleString() : '未知'}</b></span>
        </div>
      </section>;
    })}
  </div>;
}
