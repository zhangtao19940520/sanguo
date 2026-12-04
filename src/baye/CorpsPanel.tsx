import { useRef, useState } from 'react';
import { commander, corpsName, policies, refreshCorps, rulerCityId } from './corps';
import { here } from './data';
import { Dialog } from './Dialog';
import { GameIcon, type GameIconName } from './GameIcon';
import { OfficerAvatar } from '../ui/OfficerAvatar';
import type { Corps, CorpsPolicy, DefenseMode, Game } from './types';

const policyDetails: Record<CorpsPolicy, { icon: GameIconName; description: string }> = {
  balanced: { icon: 'domestic', description: '兼顾农商，优先发展相对薄弱的一项。' },
  devotion: { icon: 'devotion', description: '优先出巡安抚，提高辖城民忠。' },
  prevention: { icon: 'govern', description: '优先治理，提升城市防灾能力。' },
  farming: { icon: 'farming', description: '优先开垦农田，发展农业。' },
  commerce: { icon: 'business', description: '优先发展商业，充实城市财力。' },
  population: { icon: 'population', description: '优先出巡吸引人口，不主动征兵。' },
};
const defenseNames: Record<DefenseMode, string> = { manual: '亲自指挥', auto: '自动守城' };
const number = (value: number) => value.toLocaleString('zh-CN');

export function CorpsPanel({ state, onSave, onClose }: {
  state: Game; onSave: (s: Game) => void; onClose: () => void;
}) {
  const [groups, setGroups] = useState<Corps[]>(() => structuredClone(state.corps ?? []));
  const [selectedId, setSelectedId] = useState(state.corps?.[0]?.id ?? 0);
  const [picking, setPicking] = useState(false);
  const [picked, setPicked] = useState<number[]>([]);
  const [query, setQuery] = useState('');
  const [source, setSource] = useState<'all' | 'direct'>('all');
  const [confirmation, setConfirmation] = useState<'leave' | 'dissolve' | null>(null);
  const [notice, setNotice] = useState('');
  const citiesSection = useRef<HTMLElement>(null);
  const cities = state.cities.filter(c => c.forceId === state.playerForceId);
  const rulerCity = rulerCityId(state);
  const assignableCount = cities.filter(c => c.id !== rulerCity).length;
  const group = groups.find(g => g.id === selectedId);
  const owner = (id: number) => groups.find(g => g.cities.some(c => c.id === id));
  const direct = cities.filter(c => !owner(c.id));
  const members = group ? cities.filter(c => group.cities.some(m => m.id === c.id)) : direct;
  const people = members.flatMap(c => here(state, c));
  const leader = group && commander(state, group);
  const dirty = JSON.stringify(groups) !== JSON.stringify(state.corps ?? []);
  const emptyCount = groups.filter(g => !g.cities.length).length;
  const available = cities.filter(c => c.id !== rulerCity && owner(c.id)?.id !== group?.id);
  const filtered = available.filter(c => c.name.includes(query.trim()) && (source !== 'direct' || !owner(c.id)));
  const visibleMembers = members.filter(c => c.name.includes(query.trim()));

  function select(id: number) {
    setSelectedId(id); setPicking(false); setPicked([]); setQuery(''); setConfirmation(null);
  }
  function addGroup() {
    let id = 1;
    while (groups.some(g => g.id === id)) id++;
    setGroups([...groups, { id, policy: 'balanced', commanderId: null, defense: 'manual', cities: [] }]);
    select(id); setPicking(true); setSource('direct');
    setNotice('选择城池后，点击“编入军团”完成编组。');
  }
  function patch(id: number, values: Partial<Corps>) {
    setGroups(current => current.map(g => g.id === id ? { ...g, ...values } : g));
  }
  function close() {
    if (dirty) { setConfirmation('leave'); return; }
    onClose();
  }
  function assignPicked() {
    const assignments = picked.filter(id => available.some(c => c.id === id));
    if (!group || !assignments.length) return;
    const previous = new Map(groups.flatMap(g => g.cities.map(c => [c.id, c] as const)));
    setGroups(current => current.map(g => ({ ...g,
      cities: [...g.cities.filter(c => !assignments.includes(c.id)), ...(g.id === group.id ? assignments.map(id => previous.get(id) ?? { id }) : [])],
    })));
    setNotice(`已将 ${assignments.length} 座城池编入${corpsName(group.id)}，保存后生效。`);
    setPicked([]); setPicking(false); setQuery('');
  }
  function save() {
    const next = { ...state, corps: structuredClone(groups) };
    refreshCorps(next);
    next.logs = [...state.logs, { year: state.year, month: state.month,
      text: `军团编制已更新 · ${next.corps.length}个军团 · ${next.corps.reduce((n, g) => n + g.cities.length, 0)}城委任 · 结束月份时自动执行`,
      details: next.corps.map(g => `${corpsName(g.id)} · ${policies[g.policy]} · ${g.cities.map(c => state.cities[c.id].name).join('、')}`),
    }];
    onSave(next); onClose();
  }
  function cityFacts(id: number) {
    const officers = here(state, state.cities[id]);
    return <span className="corps-city-facts"><span>{officers.length} 将</span><span>{number(officers.reduce((n, o) => n + o.arms, 0))} 兵</span><span className={officers.some(o => !o.acted) ? 'has-idle' : ''}>{officers.filter(o => !o.acted).length} 待命</span></span>;
  }

  return <Dialog title="军团委任" wide onClose={close} className="baye-corps"
    headerExtra={<span className="corps-header-note">{groups.length} 个军团 · {cities.length - direct.length} 城委任 / {cities.length} 城</span>}>
    <div className="corps-workspace">
      <aside className="corps-nav" aria-label="军团列表">
        <div className="corps-nav-heading"><span>势力编制</span><span>{groups.length}</span></div>
        <button className={`corps-nav-item ${!group ? 'is-active' : ''}`} aria-pressed={!group} onClick={() => select(0)}>
          <GameIcon name="crown" size={24}/><span><b>君主直辖</b><small>{direct.length} 城 · 手动下令</small></span>
        </button>
        {groups.map(g => {
          const chief = commander(state, g);
          return <button key={g.id} className={`corps-nav-item ${selectedId === g.id ? 'is-active' : ''}`} aria-pressed={selectedId === g.id} onClick={() => select(g.id)}>
            {chief ? <OfficerAvatar name={chief.name} size={36}/> : <GameIcon name="officer" size={30}/>}
            <span><b>{corpsName(g.id)}</b><small>{g.cities.length ? `${g.cities.length} 城 · ${policies[g.policy]}` : '待编入城池'}</small></span>
          </button>;
        })}
        <button className="corps-create" disabled={groups.length >= assignableCount} onClick={addGroup}>＋ 新建军团</button>
        <p className="corps-nav-tip">君主所在城保持直辖，不可编入军团。委任在结束月份时执行，明细可在军情档案查看。</p>
      </aside>
      <main className="corps-detail" key={selectedId}>
        <section className="corps-overview">
          <div className="corps-overview-title"><GameIcon name={group ? 'officer' : 'crown'} size={27}/><div><span>辖区总览</span><h4>{group ? corpsName(group.id) : '君主直辖'}</h4></div>
            {group && <button className="corps-danger" onClick={() => setConfirmation('dissolve')}>解散军团</button>}
          </div>
          <div className="corps-overview-bottom">
            <div className="corps-commander">{leader ? <OfficerAvatar name={leader.name} size={50}/> : <span className="corps-commander-empty"><GameIcon name={group ? 'officer' : 'crown'} size={30}/></span>}
              <div><small>{group ? '军团都督 · 自动择优' : '直辖指挥'}</small><b>{group ? leader?.name ?? '暂无都督' : '君主亲领'}</b><span>{group ? leader ? `智力 ${leader.iq} · ${state.cities[leader.cityId!]?.name ?? ''}` : '编入有驻将的城池后自动选任' : '由你为各城武将下达指令'}</span></div>
            </div>
            <div className="corps-metrics"><button className="corps-city-jump" aria-label="查看辖城编制" title="查看辖城编制" onClick={() => citiesSection.current?.scrollIntoView({ block: 'start' })}><b>{members.length}</b><span>辖城 ↘</span></button><div><b>{people.length}</b><span>武将</span></div><div><b>{number(people.reduce((n, o) => n + o.arms, 0))}</b><span>驻军兵力</span></div><div><b>{people.filter(o => !o.acted).length}</b><span>待命武将</span></div></div>
          </div>
        </section>
        {group && !picking && <>
          <section className="corps-section">
            <div className="corps-section-heading"><h4>施政方针</h4><span>应用于本军团全部辖城</span></div>
            <div className="corps-policies" role="group" aria-label="施政方针">
              {(Object.keys(policies) as CorpsPolicy[]).map(id => <button key={id} className={group.policy === id ? 'is-selected' : ''} aria-pressed={group.policy === id} onClick={() => patch(group.id, { policy: id })}>
                <GameIcon name={policyDetails[id].icon} size={22}/><span><b>{policies[id]}</b><small>{policyDetails[id].description}</small></span><span className="corps-choice-mark" aria-hidden="true">{group.policy === id ? '✓' : ''}</span>
              </button>)}
            </div>
            <p className="corps-rule"><GameIcon name="calendar" size={16}/>月末先救灾、补足驻将兵力，再按方针施政；仅使用待命武将，体力不足时自动花费本城金钱宴请后行动。休养生息仅分配现有预备役；逐将行动与收益见军团月报。</p>
          </section>
          <section className="corps-defense-section">
            <div><h4>默认守城方式</h4><p>遭到进攻时采用；可为下方城池单独设置。</p></div>
            <div className="corps-segments" role="group" aria-label="军团默认守城方式">{(['manual', 'auto'] as const).map(mode => <button key={mode} aria-pressed={group.defense === mode} className={group.defense === mode ? 'is-selected' : ''} onClick={() => patch(group.id, { defense: mode })}>{defenseNames[mode]}</button>)}</div>
          </section>
        </>}
        <section className="corps-section corps-cities-section" ref={citiesSection}>
          <div className="corps-section-heading"><h4>{picking ? '选择编入城池' : group ? '辖城编制' : '直辖城池'} <small>{picking ? `已选 ${picked.length} 城` : `${members.length} 城`}</small></h4>
            {group && <button className={picking ? '' : 'primary'} disabled={!picking && !available.length} onClick={() => { setPicking(!picking); setPicked([]); setQuery(''); setSource('all'); }}>{picking ? '返回辖城' : '＋ 编入城池'}</button>}
          </div>
          {!group && <p className="corps-direct-hint">选择左侧军团后，可批量编入这些城池；直辖城池由你手动管理。</p>}
          <div className="corps-city-tools">
            <label className="corps-search"><GameIcon name="search" size={17}/><input type="search" placeholder="搜索城池" aria-label="搜索城池" value={query} onChange={e => setQuery(e.target.value)}/></label>
            {picking && <div className="corps-segments" role="group" aria-label="城池来源"><button aria-pressed={source === 'all'} className={source === 'all' ? 'is-selected' : ''} onClick={() => setSource('all')}>全部可编入</button><button aria-pressed={source === 'direct'} className={source === 'direct' ? 'is-selected' : ''} onClick={() => setSource('direct')}>仅直辖</button></div>}
          </div>
          {picking ? <>
            <div className="corps-pick-summary"><label><input type="checkbox" disabled={!filtered.length} checked={!!filtered.length && filtered.every(c => picked.includes(c.id))} onChange={e => setPicked(e.target.checked ? [...new Set([...picked, ...filtered.map(c => c.id)])] : picked.filter(id => !filtered.some(c => c.id === id)))}/>全选当前结果（{filtered.length} 城）</label><span>原属其他军团的城池将转隶</span></div>
            <div className="corps-pick-grid">{filtered.map(c => <label key={c.id} className={`corps-pick-card ${picked.includes(c.id) ? 'is-selected' : ''}`}><input type="checkbox" checked={picked.includes(c.id)} onChange={e => setPicked(e.target.checked ? [...picked, c.id] : picked.filter(id => id !== c.id))}/><span><b>{c.name}</b><small>{owner(c.id) ? corpsName(owner(c.id)!.id) : '君主直辖'}</small>{cityFacts(c.id)}</span></label>)}</div>
            {!filtered.length && <div className="corps-empty"><GameIcon name="search" size={30}/><b>没有符合条件的城池</b><span>尝试其他名称或切换城池来源。</span></div>}
            <div className="corps-pick-actions"><span>已选 {picked.length} 城{picked.some(id => owner(id)) ? ' · 含其他军团辖城' : ''}</span><button disabled={!picked.length} onClick={() => setPicked([])}>清空选择</button><button className="primary" disabled={!picked.length} onClick={assignPicked}>编入军团（{picked.length}）</button></div>
          </> : <>
            <div className="corps-city-list">{visibleMembers.map(c => {
              const member = group?.cities.find(m => m.id === c.id);
              return <article className="corps-city-card" key={c.id}>
                <div className="corps-city-identity"><GameIcon name="domestic" size={23}/><div><b>{c.name}</b>{c.id === rulerCity && <small> · 君主所在 · 不可编入军团</small>}{cityFacts(c.id)}</div></div>
                {group && <div className="corps-city-controls"><div className="corps-segments" role="group" aria-label={c.name + '守城方式'}>{(['', 'manual', 'auto'] as const).map(mode => <button key={mode} className={(member?.defense ?? '') === mode ? 'is-selected' : ''} aria-pressed={(member?.defense ?? '') === mode} onClick={() => patch(group.id, { cities: group.cities.map(m => m.id === c.id ? { ...m, defense: mode || undefined } : m) })}>{mode ? defenseNames[mode] : `随军团 · ${defenseNames[group.defense]}`}</button>)}</div><button className="corps-release" aria-label={`将${c.name}移回直辖`} onClick={() => { patch(group.id, { cities: group.cities.filter(m => m.id !== c.id) }); setNotice(`${c.name}已移回君主直辖，保存后生效。`); }}>移回直辖</button></div>}
              </article>;
            })}</div>
            {!visibleMembers.length && <div className="corps-empty"><GameIcon name="domestic" size={32}/><b>{query ? '没有找到这座城池' : group ? '军团尚无辖城' : '暂无直辖城池'}</b><span>{query ? '尝试其他城池名称。' : group ? '点击“编入城池”，选择需要委任的城池。' : '全部城池已编入军团，可在对应军团中移回直辖。'}</span></div>}
          </>}
        </section>
      </main>
    </div>
    {confirmation && <div className="corps-confirm" role="alert">
      <div><b>{confirmation === 'leave' ? '放弃尚未保存的编制调整？' : `解散${group ? corpsName(group.id) : '军团'}？`}</b><span>{confirmation === 'leave' ? '本次编辑不会写入当前游戏。' : `辖下 ${group?.cities.length ?? 0} 城将移回君主直辖，保存后生效。`}</span></div>
      <button onClick={() => setConfirmation(null)}>{confirmation === 'leave' ? '继续编辑' : '保留军团'}</button>
      <button className="corps-danger" onClick={() => { if (confirmation === 'leave') onClose(); else { setGroups(current => current.filter(g => g.id !== selectedId)); select(0); setNotice('军团已解散，辖城移回直辖；保存后生效。'); } }}>{confirmation === 'leave' ? '放弃更改' : '确认解散'}</button>
    </div>}
    <footer className="corps-footer"><div><span className={dirty ? 'corps-unsaved' : ''}>{dirty ? '● 有未保存的调整' : '编制已同步'}</span><small role="status">{picking && picked.length ? '请先点击“编入军团”应用所选城池，再保存编制。' : emptyCount ? `${emptyCount} 个空军团将在保存时移除。` : notice || '保存后生效，月末执行委任。都督由辖城智力最高的驻将担任。'}</small></div><button onClick={close}>取消</button><button className="primary" disabled={!dirty || confirmation !== null || (picking && picked.length > 0)} onClick={save}>保存编制</button></footer>
  </Dialog>;
}
