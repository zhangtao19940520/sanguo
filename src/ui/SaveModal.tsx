import { useState } from 'react';
import { SLOT_COUNT, slotMeta } from '../engine';
import { ConfirmDialog } from './ConfirmDialog';

interface Props {
  hasState: boolean;
  onClose: () => void;
  onSave: (slot: number) => void;
  onLoad: (slot: number) => void;
  onClear: (slot: number) => void;
}

interface Pending {
  message: string;
  run: () => void;
}

export function SaveModal({ hasState, onClose, onSave, onLoad, onClear }: Props) {
  /* tick 驱动操作后的档位摘要刷新 */
  const [, setTick] = useState(0);
  const [pending, setPending] = useState<Pending | null>(null);
  const slots = Array.from({ length: SLOT_COUNT }, (_, i) => slotMeta(i));

  return (
    <div className="overlay" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <h3>存档管理</h3>
        <div className="slotlist">
          {slots.map((m, i) => (
            <div key={i} className="slotrow">
              <div className="slotinfo">
                <b>{i === 0 ? '自动存档' : `档位 ${i}`}</b>
                <small className="muted">
                  {m ? `${m.force} · ${m.year}年${m.month}月 · 城${m.cities} · 将${m.officers}` : '空档位'}
                </small>
              </div>
              <div className="slotbtns">
                {i > 0 && (
                  <button
                    disabled={!hasState}
                    onClick={() => {
                      if (!m) {
                        onSave(i);
                        setTick((t) => t + 1);
                        return;
                      }
                      setPending({
                        message: `覆盖档位 ${i} 的存档？`,
                        run: () => {
                          onSave(i);
                          setTick((t) => t + 1);
                        },
                      });
                    }}
                  >
                    保存
                  </button>
                )}
                {m && (
                  <button
                    className="primary"
                    onClick={() =>
                      setPending({
                        message: `读取${i === 0 ? '自动存档' : `档位 ${i}`}将覆盖当前进度，确定？`,
                        run: () => onLoad(i),
                      })
                    }
                  >
                    读取
                  </button>
                )}
                {i > 0 && m && (
                  <button
                    onClick={() =>
                      setPending({
                        message: `删除档位 ${i} 的存档？此操作不可恢复。`,
                        run: () => {
                          onClear(i);
                          setTick((t) => t + 1);
                        },
                      })
                    }
                  >
                    删除
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
        <button onClick={onClose}>关闭</button>
      </div>
      {pending && (
        <ConfirmDialog
          message={pending.message}
          onConfirm={() => {
            pending.run();
            setPending(null);
          }}
          onCancel={() => setPending(null)}
        />
      )}
    </div>
  );
}
