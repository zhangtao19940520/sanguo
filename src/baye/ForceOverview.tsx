import { OfficerAvatar } from '../ui/OfficerAvatar';
import { Dialog } from './Dialog';
import { IconLabel } from './GameIcon';
import type { Game } from './types';

export function ForceOverview({ state, onClose }: { state: Game; onClose: () => void }) {
  const forces = state.forces.map(force => {
    const cities = state.cities.filter(city => city.forceId === force.id);
    const officers = state.officers.filter(officer => officer.forceId === force.id && officer.status === 'active');
    const leader = state.officers.find(officer => officer.id === force.rulerId);
    const reserve = cities.reduce((sum, city) => sum + city.reserve, 0);
    const arms = officers.reduce((sum, officer) => sum + officer.arms, 0);
    return { force, cities, officers, leader, reserve, arms };
  }).filter(entry => entry.cities.length > 0)
    .sort((a, b) => b.cities.length - a.cities.length || b.arms + b.reserve - a.arms - a.reserve);
  const emptyCities = state.cities.filter(city => city.forceId === null).length;

  return (
    <Dialog title="势力总览" onClose={onClose} wide className="baye-command-dialog"
      headerExtra={<p className="baye-command-header-note">{state.year}年{state.month}月 · {forces.length} 方势力 · {emptyCities} 座空城 · 按城池数排序</p>}>
      <div className="baye-force-grid">
        {forces.map(({ force, cities, officers, leader, reserve, arms }) => (
          <section key={force.id} className={`baye-force-card${force.id === state.playerForceId ? ' is-player' : ''}`} aria-label={`${leader?.name ?? force.name}势力`}>
            <div className="baye-force-identity">
              <OfficerAvatar name={leader?.name ?? force.name} size={52} />
              <div>
                <small>君主</small>
                <b>{leader?.name ?? force.name}</b>
                <span><i style={{ background: force.color }} />{force.name}</span>
              </div>
              {force.id === state.playerForceId && <span className="baye-force-player">我方</span>}
            </div>
            <div className="baye-force-territory">
              <span><IconLabel label="城池" /><b>{cities.length}<small> / {state.cities.length}</small></b></span>
              <div className="baye-force-bar" aria-hidden="true"><i style={{ width: `${cities.length / state.cities.length * 100}%`, background: force.color }} /></div>
            </div>
            <div className="baye-force-numbers">
              <span><small>武将</small><b>{officers.length} <small>人</small></b></span>
              <span><small>总兵力</small><b>{(arms + reserve).toLocaleString()}</b></span>
            </div>
            <div className="baye-force-army">驻将 {arms.toLocaleString()} · 预备役 {reserve.toLocaleString()}</div>
            <div className="baye-force-cities" aria-label="辖下城池">
              {cities.map(city => <span key={city.id}>{city.name}</span>)}
            </div>
          </section>
        ))}
      </div>
    </Dialog>
  );
}
