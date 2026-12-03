import { SatrapBadge } from "./CitySatrap";
import { useId, useRef } from 'react';
import { OfficerAvatar } from '../ui/OfficerAvatar';
import { armsNames } from './data';
import type { Officer } from './types';

/** 单将命令共用的展开式选择器，原生 radio 保留键盘与单选语义。 */
export function OfficerSingleSelect({
  officers, value, onChange, requiredThew, requiredIq = 0, disposal = false, satrapId,
}: {
  officers: Officer[];
  value: number;
  onChange: (id: number) => void;
  requiredThew: number;
  requiredIq?: number;
  disposal?: boolean;
  satrapId?: number | null;
}) {
  const name = useId();
  const details = useRef<HTMLDetailsElement>(null);
  const selected = officers.find((o) => o.id === value);
  const reason = (o: Officer) => disposal ? null
    : o.acted ? '本月已下令' : o.iq < requiredIq ? `智力须至少${requiredIq}` : o.thew < requiredThew ? '体力不足' : null;
  const available = officers.filter((o) => !reason(o)).length;
  return (
    <div className="baye-single-field">
      <span>{disposal ? '处置对象' : '执行武将'}</span>
      <details className="baye-single-select" ref={details} data-officer-select
        onToggle={() => {
          if (details.current?.open)
            details.current.querySelector('.baye-single-options')?.scrollIntoView({ block: 'nearest' });
        }}
      >
        <summary aria-label={`${disposal ? '选择处置对象' : '选择执行武将'}：${selected?.name ?? '无'}`}
          onKeyDown={(e) => {
            if ((e.key === 'Enter' || e.key === ' ') && details.current) {
              e.preventDefault();
              details.current.open = !details.current.open;
            }
          }}
        >
          {selected ? (
            <>
              <OfficerAvatar name={selected.name} size={40} />
              <span className="baye-single-identity">
                <b>{selected.name} {selected.id === satrapId && <SatrapBadge />}<small>{selected.level}级</small></b>
                <small>{armsNames[selected.armsType]} · {selected.arms.toLocaleString()}兵</small>
              </span>
              <span className="baye-single-attributes">
                <span>武力 <b>{selected.war}</b></span>
                <span>智力 <b>{selected.iq}</b></span>
                <span>体力 <b>{selected.thew}</b></span>
              </span>
              <span className="baye-single-change">更换<span aria-hidden="true">⌄</span></span>
            </>
          ) : <span className="muted">没有可用武将</span>}
        </summary>
        <div className="baye-single-options">
          <div className="baye-single-caption">
            <b>选择一名{disposal ? '处置对象' : '执行武将'}</b>
            <span>{available}人可选 · 单选</span>
          </div>
          <div className="baye-single-list" role="radiogroup" aria-label={disposal ? '处置对象' : '执行武将'}>
            {officers.map((o) => {
              const disabled = reason(o);
              return (
                <label key={o.id} className={`baye-single-option ${value === o.id ? 'selected' : ''} ${disabled ? 'unavailable' : ''}`}>
                  <input
                    type="radio" name={name} value={o.id}
                    aria-label={`选择${o.name}`} checked={value === o.id}
                    disabled={!!disabled}
                    onChange={() => onChange(o.id)}
                    onClick={(e) => {
                      // 点击已选将也可收起；方向键切换时保持列表展开。
                      if (e.detail > 0 && details.current) {
                        details.current.open = false;
                        details.current.querySelector('summary')?.focus();
                      }
                    }}
                  />
                  <OfficerAvatar name={o.name} size={36} />
                  <span className="baye-single-identity">
                    <b>{o.name} {o.id === satrapId && <SatrapBadge />}<small>{o.level}级</small></b>
                    <small>{armsNames[o.armsType]} · {o.arms.toLocaleString()}兵</small>
                  </span>
                  <span className="baye-single-attributes">
                    <span>武 <b>{o.war}</b></span>
                    <span>智 <b>{o.iq}</b></span>
                    <span>体 <b>{o.thew}</b></span>
                  </span>
                  <span className="baye-single-status">{disabled ?? (value === o.id ? '已选' : '可选')}</span>
                </label>
              );
            })}
            {!officers.length && <p className="muted">本城没有可用武将</p>}
          </div>
        </div>
      </details>
    </div>
  );
}
