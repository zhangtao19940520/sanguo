import { useId, useState } from 'react';
import { corpsForCity, corpsName, policies } from './corps';
import { here, ruler } from './data';
import { GameIcon } from './GameIcon';
import type { City, Game } from './types';

export function CityNavigation({ state, selected, onSelect }: {
  state: Game;
  selected: number | null;
  onSelect: (id: number) => void;
}) {
  const [tab, setTab] = useState<'cities' | 'corps'>('cities');
  const id = useId();
  const cities = state.cities.filter(c => c.forceId === state.playerForceId);
  const direct = cities.filter(c => !corpsForCity(state, c));
  const groups = (state.corps ?? []).map(group => ({
    group, cities: cities.filter(c => corpsForCity(state, c)?.id === group.id),
  })).filter(group => group.cities.length > 0);
  const color = ruler(state, state.playerForceId)?.color;

  function cityRow(city: City) {
    const officers = here(state, city);
    const idleCount = officers.filter(o => !o.acted).length;
    return <button key={city.id} onClick={() => onSelect(city.id)}
      aria-current={selected === city.id ? 'true' : undefined}
      className={idleCount === 0 ? 'baye-city-no-idle' : undefined}>
      <span className="baye-city-list-name"><i style={{ background: color }} />{city.name}</span>
      <span className={`baye-city-action-badge ${idleCount === 0 ? 'is-done' : 'is-ready'}`}
        title={idleCount === 0 ? '本城没有待命武将，已下令或没有驻将' : `本城还有${idleCount}名武将尚未下令`}>
        {idleCount === 0 ? '✓ 无待命' : `待命 ${idleCount}`}
      </span>
      <small className="baye-city-list-totals">
        <span><b>{officers.length}</b> 将</span>
        <span>{officers.reduce((sum, o) => sum + o.arms, city.reserve).toLocaleString()} 兵</span>
      </small>
    </button>;
  }

  return <section className="baye-city-navigation" aria-label="领国导航">
    <div className="baye-city-nav-tabs" role="tablist" aria-label="城池与军团"
      onKeyDown={event => {
        const next = event.key === 'ArrowLeft' || event.key === 'ArrowRight'
          ? (tab === 'cities' ? 'corps' : 'cities')
          : event.key === 'Home' ? 'cities' : event.key === 'End' ? 'corps' : null;
        if (!next) return;
        event.preventDefault();
        setTab(next);
        event.currentTarget.querySelector<HTMLButtonElement>(`[data-tab="${next}"]`)?.focus();
      }}>
      {(['cities', 'corps'] as const).map(key => <button key={key} role="tab" data-tab={key}
        id={`${id}-${key}-tab`} aria-selected={tab === key} aria-controls={`${id}-${key}-panel`}
        tabIndex={tab === key ? 0 : -1} onClick={() => setTab(key)}>
        <GameIcon name={key === 'cities' ? 'domestic' : 'officer'} size={16} />
        {key === 'cities' ? '城池列表' : '军团列表'}
        <small>{key === 'cities' ? direct.length : groups.length}</small>
      </button>)}
    </div>
    <div role="tabpanel" id={`${id}-cities-panel`} aria-labelledby={`${id}-cities-tab`} hidden={tab !== 'cities'}>
      <p className="baye-city-nav-note">君主直辖 · {direct.length} 城</p>
      <div className="baye-city-list">{direct.map(cityRow)}</div>
      {!direct.length && <p className="baye-city-nav-empty">暂无直辖城池，可切换至军团列表查看辖城。</p>}
    </div>
    <div role="tabpanel" id={`${id}-corps-panel`} aria-labelledby={`${id}-corps-tab`} hidden={tab !== 'corps'}>
      <p className="baye-city-nav-note">军团辖城 · {groups.reduce((sum, g) => sum + g.cities.length, 0)} 城</p>
      <div className="baye-corps-tree">{groups.map(({ group, cities: members }) =>
        <details key={group.id} className="baye-corps-tree-group">
          <summary><span><b>{corpsName(group.id)}</b><small>{policies[group.policy]}</small></span><em>{members.length} 城</em></summary>
          <div className="baye-city-list">{members.map(cityRow)}</div>
        </details>)}
      </div>
      {!groups.length && <p className="baye-city-nav-empty">暂无军团，点击顶部“军团”可新建并编入城池。</p>}
    </div>
  </section>;
}
