import { weatherEffectText } from './skillWeather';
import { useId, useState } from 'react';
import { createPortal } from 'react-dom';
import { data } from './data';

export function SkillHelp({ id, unavailable, weather }: { id: number; weather: number; unavailable?: string | null }) {
  const skill = data.skills.find(skill => skill.id === id)!;
  const tooltipId = useId();
  const [position, setPosition] = useState<{ left: number; top: number } | null>(null);
  const show = (element: HTMLElement) => {
    const rect = element.getBoundingClientRect(), width = Math.min(276, innerWidth - 24);
    setPosition({ left: Math.max(12, Math.min(innerWidth - width - 12, rect.right + 8)),
      top: Math.max(12, Math.min(innerHeight - 230, rect.top)) });
  };
  return <>
    <button type="button" className="baye-skill-help" aria-label={`${skill.name}说明`}
      aria-describedby={position ? tooltipId : undefined}
      onMouseEnter={event => show(event.currentTarget)} onMouseLeave={() => setPosition(null)}
      onFocus={event => show(event.currentTarget)} onBlur={() => setPosition(null)}
      onClick={event => { event.stopPropagation(); show(event.currentTarget); }}
      onKeyDown={event => { if (event.key === 'Escape') { event.stopPropagation(); setPosition(null); } }}>
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
        <circle cx="12" cy="12" r="9"/><path d="M9 9a3 3 0 0 1 6 0c0 2-3 2-3 4m0 3v1"/>
      </svg>
    </button>
    {position && createPortal(<div id={tooltipId} role="tooltip" className="baye-skill-description" style={position}>
      <b>{skill.name}</b><span>{skill.ef.useMp} 技力 · {id === 22 || id === 30 ? '战场效果' : skill.ef.aim & 1 ? '作用于友军' : '作用于敌军'}</span>
      <p>{skill.description}</p><span>{weatherEffectText(id, weather)}</span>{unavailable && <small>当前不可用：{unavailable}</small>}
    </div>, document.body)}
  </>;
}
