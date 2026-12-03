import { useState } from 'react';
import type { Command, GameState, ID } from '../engine';
import { Modal } from './Modal';
import { OfficerAvatar } from './OfficerAvatar';
import { CmdIcon } from './icons';
import { ConfirmDialog } from './ConfirmDialog';

interface Props {
  state: GameState;
  cityId: ID;
  onClose: () => void;
  onCommand: (c: Command) => void;
}

/* 俘虏处置弹窗：释放/处斩（自动指派待命执行者，处斩有确认）。
   释放/处斩结果不随执行武将属性变化，无需勾选。 */
export function CaptiveModal({ state, cityId, onClose, onCommand }: Props) {
  const city = state.cities[cityId];
  const [confirm, setConfirm] = useState<null | { message: string; run: () => void }>(null);
  const captives = state.officers.filter((o) => o.status === 'captive' && o.cityId === city.id);
  const officers = state.officers.filter(
    (o) => o.status === 'active' && o.cityId === city.id && o.forceId === city.forceId,
  );
  const executor = officers.find((o) => !o.acted) ?? null;

  const exec = (c: Command) => { onCommand(c); onClose(); };

  return (
    <Modal kicker={`${city.name} · 人事`} title="俘虏处置" onClose={onClose} className="captive-modal">
      {captives.length === 0 && <div className="muted picker-empty">本城无俘虏。</div>}
      <div className="captive-list captive-modal-list">
        {captives.map((t) => {
          const ownCaptive = t.forceId === state.playerForceId;
          return (
            <div key={t.id} className="captive-row">
              <OfficerAvatar name={t.name} size={40} />
              <div className="captive-info">
                <b>{t.name}</b>
                <small>统{t.leadership} · 忠{t.loyalty} · {ownCaptive ? '己方在押' : '敌方在押'}</small>
              </div>
              {ownCaptive && (
                <div className="captive-actions">
                  <button
                    className="chipbtn"
                    disabled={!executor}
                    title={executor ? '释放为在野' : '本城无待命武将'}
                    onClick={() => executor && exec({ type: 'release', officerId: executor.id, targetId: t.id })}
                  >
                    <CmdIcon k="release" size={12} />释放
                  </button>
                  <button
                    className="chipbtn danger"
                    disabled={!executor}
                    title={executor ? '处斩：己方诸将忠诚 -2' : '本城无待命武将'}
                    onClick={() => {
                      if (!executor) return;
                      const ex = executor;
                      setConfirm({
                        message: `确定处斩${t.name}？军中诸将将因此心寒（忠诚 -2）。`,
                        run: () => exec({ type: 'execute', officerId: ex.id, targetId: t.id }),
                      });
                    }}
                  >
                    <CmdIcon k="execute" size={12} />处斩
                  </button>
                </div>
              )}
            </div>
          );
        })}
      </div>
      {!executor && captives.some((t) => t.forceId === state.playerForceId) && (
        <div className="muted cmd-hint">本城无待命武将，无法执行释放/处斩。</div>
      )}
      {confirm && (
        <ConfirmDialog
          message={confirm.message}
          onConfirm={() => { confirm.run(); setConfirm(null); }}
          onCancel={() => setConfirm(null)}
        />
      )}
    </Modal>
  );
}