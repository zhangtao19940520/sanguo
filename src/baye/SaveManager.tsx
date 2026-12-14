import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Dialog } from './Dialog';
import { GameIcon } from './GameIcon';
import { ImportSave } from './ImportSave';
import { ruler } from './data';
import { downloadSave, load, remove, save } from './save';
import type { Game } from './types';

export type SaveMode = 'save' | 'load';
export function SaveManager({ state, initialMode, onClose, onLoad, confirm, notify }: {
  state: Game;
  initialMode?: SaveMode;
  onClose: () => void;
  onLoad: (game: Game) => void;
  confirm: (request: { text: string; run: () => void }) => void;
  notify: (text: string) => void;
}) {
  const [mode, setMode] = useState<SaveMode | null>(initialMode ?? null);
  const [, refresh] = useState(0);
  const choiceRef = useRef<HTMLButtonElement>(null);
  const backRef = useRef<HTMLButtonElement>(null);
  useEffect(() => { (mode ? backRef : choiceRef).current?.focus(); }, [mode]);
  const slotLabel = (slot: number) => slot === 0 ? '自动存档' : `手动存档 ${slot}`;
  const exportFile = (game: Game, label: string) => {
    try { downloadSave(game, label); notify('已发起存档下载'); }
    catch (error) { notify(error instanceof Error ? error.message : '导出失败，请重试'); }
  };
  return <Dialog title={mode === 'save' ? '存储进度' : mode === 'load' ? '读取进度' : '存档管理'} onClose={onClose} className="baye-save-dialog">
    <div className="baye-save-current">
      <span className="baye-save-emblem"><GameIcon name={mode ?? 'archive'} size={28} /></span>
      <div><span className="baye-save-eyebrow">当前征程</span><strong>{ruler(state, state.playerForceId)?.name ?? '未知君主'}<span>势力</span></strong></div>
      <span className="baye-save-date"><GameIcon name="calendar" size={16} />{state.year}年{state.month}月</span>
      <SaveActions label="当前进度">{closeMenu => <button type="button" onClick={() => { closeMenu(); exportFile(state, '当前进度'); }}>导出当前进度</button>}</SaveActions>
    </div>
    {!mode ? <div className="baye-save-choices">
      <button ref={choiceRef} type="button" onClick={() => setMode('save')} data-autofocus>
        <GameIcon name="save" size={30} /><span><b>存储进度</b><small>将当前征程保存到手动档位</small></span><span aria-hidden="true">→</span>
      </button>
      <button type="button" onClick={() => setMode('load')}>
        <GameIcon name="load" size={30} /><span><b>读取进度</b><small>从已有存档继续征程</small></span><span aria-hidden="true">→</span>
      </button>
    </div> : <>
      <div className="baye-save-section">
        <button ref={backRef} type="button" className="baye-save-back" onClick={() => setMode(null)}>← 返回存档管理</button>
        <span>{mode === 'save' ? '选择一个手动档位保存' : '选择一个已有存档读取'}</span>
      </div>
      <div className="baye-save-list">
        {(mode === 'save' ? [1, 2, 3] : [0, 1, 2, 3]).map(slot => {
          const stored = load(slot);
          return <article key={slot} className={`baye-save-slot ${slot === 0 ? 'is-auto' : ''} ${stored ? 'is-filled' : 'is-empty'}`}>
            <button type="button" className="baye-save-slot-hit" disabled={mode === 'load' && !stored}
              aria-label={`${mode === 'save' ? stored ? '覆盖' : '保存至' : '读取'}${slotLabel(slot)}`}
              aria-describedby={`save-slot-info-${slot}`}
              onClick={() => {
                if (mode === 'load') {
                  if (stored) confirm({ text: `读取${slotLabel(slot)}？未保存的进度会丢失。`, run: () => onLoad(stored) });
                  return;
                }
                const run = () => {
                  const error = save(state, slot);
                  if (error) { notify(error); return; }
                  notify(`已保存至${slotLabel(slot)}`);
                  onClose();
                };
                if (stored) confirm({ text: `覆盖${slotLabel(slot)}？原有进度将被替换。`, run });
                else run();
              }} />
            <div className="baye-save-number" aria-hidden="true">{slot === 0 ? <GameIcon name="archive" size={24} /> : `0${slot}`}</div>
            <div className="baye-save-info" id={`save-slot-info-${slot}`}>
              <div className="baye-save-title"><h4>{slotLabel(slot)}</h4><span className="baye-save-badge">{slot === 0 ? '每月更新' : stored ? '已存档' : '空档位'}</span></div>
              {stored ? <>
                <p className="baye-save-summary">{ruler(stored, stored.playerForceId)?.name ?? '未知君主'}<span>·</span>{stored.year}年{stored.month}月</p>
                <div className="baye-save-stats">
                  <span><GameIcon name="domestic" size={14} />{stored.cities.filter(c => c.forceId === stored.playerForceId).length} 座城池</span>
                  <span><GameIcon name="officer" size={14} />{stored.officers.filter(o => o.forceId === stored.playerForceId && o.status === 'active').length} 位武将</span>
                </div>
              </> : <p className="baye-save-empty">{mode === 'save' ? '可将当前进度保存于此' : slot === 0 ? '完成月份结算后自动记录' : '此档位暂无存档'}</p>}
            </div>
            <div className="baye-save-buttons">
              <SaveActions label={slotLabel(slot)}>
                {closeMenu => <>
                  {slot > 0 && <ImportSave slot={slot} confirm={request => { closeMenu(); confirm(request); }} notify={notify} onImported={() => {
                    refresh(n => n + 1);
                    notify(`已导入${slotLabel(slot)}，可在读取进度中恢复征程`);
                  }} />}
                  <button type="button" disabled={!stored} onClick={() => { closeMenu(); if (stored) exportFile(stored, slotLabel(slot)); }}>导出存档</button>
                  {slot > 0 && <button type="button" className="baye-save-delete" disabled={!stored} onClick={() => {
                    closeMenu();
                    confirm({ text: `删除${slotLabel(slot)}？此操作无法撤销。`, run: () => {
                      remove(slot); refresh(n => n + 1); notify('已删除存档');
                    } });
                  }}>删除存档</button>}
                </>}
              </SaveActions>
            </div>
          </article>;
        })}
      </div>
    </>}
    <div className="baye-save-footer"><p><GameIcon name="govern" size={16} /><span>每月自动存档，另有 3 个手动档位。存档保存在当前浏览器中。</span></p></div>
  </Dialog>;
}

function SaveActions({ label, children }: { label: string; children: (close: () => void) => ReactNode }) {
  const ref = useRef<HTMLDetailsElement>(null);
  const close = () => { if (ref.current) ref.current.open = false; };
  useEffect(() => {
    const outside = (event: PointerEvent) => {
      if (!ref.current?.contains(event.target as Node)) close();
    };
    document.addEventListener('pointerdown', outside);
    return () => document.removeEventListener('pointerdown', outside);
  }, []);
  return <details ref={ref} className="baye-save-more" onToggle={event => {
    if (event.currentTarget.open) document.querySelectorAll<HTMLDetailsElement>('.baye-save-more[open]').forEach(other => {
      if (other !== event.currentTarget) other.open = false;
    });
  }} onKeyDown={event => {
    if (event.key === 'Escape' && ref.current?.open) {
      event.preventDefault(); event.stopPropagation(); close(); ref.current.querySelector('summary')?.focus();
    }
  }}>
    <summary aria-label={`${label}更多操作`} title="更多操作">…</summary>
    <div className="baye-save-more-menu" aria-label={`${label}管理操作`}>{children(close)}</div>
  </details>;
}
