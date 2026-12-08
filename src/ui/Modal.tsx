import { useEffect, type ReactNode } from 'react';
import { CloseButton } from './CloseButton';

interface Props {
  kicker: string;
  title: ReactNode;
  onClose: () => void;
  children: ReactNode;
  /* 宽度/布局变体类名，如 picker-modal / detail-modal / captive-modal */
  className?: string;
}

/* 通用弹窗外壳：遮罩 + 面板 + 标题栏 + Esc/×/点遮罩关闭。
   选将/详情/俘虏弹窗共用，替代旧 CityModal。 */
export function Modal({ kicker, title, onClose, children, className = '' }: Props) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div className="overlay" onClick={onClose}>
      <div className={`modal citymodal-lite ${className}`} onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true">
        <div className="modal-head">
          <div>
            <span className="modal-kicker">{kicker}</span>
            <h3>{title}</h3>
          </div>
          <CloseButton onClick={onClose} />
        </div>
        <div className="modal-body">{children}</div>
      </div>
    </div>
  );
}
