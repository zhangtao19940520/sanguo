interface Props {
  message: string;
  onConfirm: () => void;
  onCancel: () => void;
}

/* 游戏风格二次确认弹窗：覆盖原生 confirm，样式与设计令牌一致。
   用法：持有 pending 状态，Confirm/取消后清空。 */
export function ConfirmDialog({ message, onConfirm, onCancel }: Props) {
  return (
    <div className="overlay" style={{ zIndex: 30 }} onClick={onCancel}>
      <div className="modal confirm-modal" onClick={(e) => e.stopPropagation()}>
        <p className="confirm-msg">{message}</p>
        <div className="confirm-btns">
          <button onClick={onCancel}>取消</button>
          <button className="primary" onClick={onConfirm}>
            确定
          </button>
        </div>
      </div>
    </div>
  );
}
