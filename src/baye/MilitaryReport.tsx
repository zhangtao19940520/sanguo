import { useRef, useState } from 'react';
import { Dialog } from './Dialog';
import { GameIcon, type GameIconName } from './GameIcon';
import type { Log } from './types';
import { SearchResultText } from './SearchResultText';

const categories = [
  { id: 'all', label: '全部', icon: 'report' },
  { id: 'war', label: '战事', icon: 'battle' },
  { id: 'domestic', label: '内政', icon: 'domestic' },
  { id: 'people', label: '人事', icon: 'officer' },
  { id: 'disaster', label: '灾情', icon: 'govern' },
] as const satisfies readonly { id: string; label: string; icon: GameIconName }[];
type Category = typeof categories[number]['id'];

// 旧存档日志只有日期和正文，按现有文案分类，不改写历史消息。
function categoryOf(text: string): Exclude<Category, 'all'> {
  if (/之战|出兵|进攻|攻占|守住|溃散|进驻空城|战死|出征|势力灭亡/.test(text)) return 'war';
  if (/发生旱灾|发生水灾|发生暴动|发生饥荒|粮草不足/.test(text)) return 'disaster';
  if (/登场|登基|招降|招揽|继任|归附|自立|被俘|离间|策反|劝降|处斩|流放/.test(text)) return 'people';
  return 'domestic';
}
const monthKey = (log: Log) => `${log.year}-${String(log.month).padStart(2, '0')}`;

export function MilitaryReport({ logs, onClose }: { logs: Log[]; onClose: () => void }) {
  const [category, setCategory] = useState<Category>('all');
  const [query, setQuery] = useState('');
  const [month, setMonth] = useState('all');
  const scroll = useRef<HTMLDivElement>(null);
  const entries = logs.map((log, id) => ({ ...log, id, category: categoryOf(log.text) })).reverse();
  const months = [...new Set(entries.map(monthKey))];
  const matching = entries.filter((entry) =>
    (month === 'all' || monthKey(entry) === month) && [entry.text, ...(entry.details ?? [])].some(text => text.includes(query.trim())));
  const visible = matching.filter((entry) => category === 'all' || entry.category === category);
  const groups = new Map<string, typeof visible>();
  for (const entry of visible) {
    const key = monthKey(entry);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key)!.push(entry);
  }
  const resetScroll = () => scroll.current?.scrollTo({ top: 0 });
  const resetFilters = () => { setCategory('all'); setQuery(''); setMonth('all'); resetScroll(); };
  return (
    <Dialog title="军情档案" wide className="baye-military-dialog" onClose={onClose}>
      <div className="baye-military-intro">
        <span className="baye-military-seal"><GameIcon name="report" size={26} /></span>
        <div><b>军政往来，尽在此卷</b><p>按月份归档 · 最新消息在前</p></div>
        <span className="baye-military-total"><strong>{logs.length}</strong> 条留存</span>
      </div>
      <div className="baye-military-filters">
        <label className="baye-military-search">
          <GameIcon name="search" size={18} />
          <input type="search" aria-label="搜索军情" placeholder="搜索城池、武将或消息内容" value={query}
            onChange={(e) => { setQuery(e.target.value); resetScroll(); }} />
        </label>
        <select aria-label="军情月份" value={month} onChange={(e) => { setMonth(e.target.value); resetScroll(); }}>
          <option value="all">全部月份</option>
          {months.map((key) => <option key={key} value={key}>{key.replace('-', '年')}月</option>)}
        </select>
      </div>
      <div className="baye-military-categories" role="group" aria-label="军情分类">
        {categories.map((item) => (
          <button key={item.id} type="button" aria-pressed={category === item.id}
            className={category === item.id ? 'active' : ''}
            onClick={() => { setCategory(item.id); resetScroll(); }}>
            <GameIcon name={item.icon} size={15} />{item.label}
            <small>{item.id === 'all' ? matching.length : matching.filter((e) => e.category === item.id).length}</small>
          </button>
        ))}
      </div>
      <div className="baye-military-results" role="status">
        <span>找到 <b>{visible.length}</b> 条消息</span>
        {(category !== 'all' || query || month !== 'all') && <button onClick={resetFilters}>重置筛选</button>}
      </div>
      <div className="baye-military-scroll" ref={scroll} tabIndex={0} aria-label="军情记录">
        {[...groups].map(([key, entries]) => (
          <section className="baye-military-month" key={key} aria-label={`${entries[0].year}年${entries[0].month}月军情`}>
            <h4><GameIcon name="calendar" size={15} />{entries[0].year}年 · {entries[0].month}月<small>{entries.length} 条</small></h4>
            {entries.map((entry) => {
              const item = categories.find((c) => c.id === entry.category)!;
              return (
                <article className={`baye-military-entry is-${entry.category}`} key={entry.id}>
                  <span className="baye-military-entry-icon"><GameIcon name={item.icon} size={18} /></span>
                  <div><span className="baye-military-tag">{item.label}</span>{entry.details ? <details><summary><SearchResultText text={entry.text} /></summary>{entry.details.map((line, index) => <span key={index} style={{ display: "block", paddingBlock: 2 }}><SearchResultText text={line} /></span>)}</details> : <p><SearchResultText text={entry.text} /></p>}</div>
                </article>
              );
            })}
          </section>
        ))}
        {!visible.length && (
          <div className="baye-military-empty">
            <GameIcon name="report" size={36} />
            <b>{logs.length ? '没有匹配的消息' : '暂无军情记录'}</b>
            <p>{logs.length ? '试试其他关键词、月份或分类。' : '下达命令或推进月份后，消息会记录在这里。'}</p>
            {!!logs.length && <button onClick={resetFilters}>查看全部消息</button>}
          </div>
        )}
      </div>
      <div className="baye-military-footer"><small>当前存档留存的全部消息 · Esc / 右键关闭</small><button className="primary" onClick={onClose}>返回舆图</button></div>
    </Dialog>
  );
}
