import { Dialog } from "./Dialog";

export function EliminationDialog({
  message,
  actionLabel,
  onAction,
  dismissible = false,
}: {
  message: string;
  actionLabel: string;
  onAction: () => void;
  dismissible?: boolean;
}) {
  return (
    <Dialog
      title="势力灭亡"
      className="baye-elimination-dialog"
      onClose={dismissible ? onAction : undefined}
    >
      <div className="baye-elimination">
        <div className="baye-elimination-ornament" aria-hidden="true">
          <span />
          <div className="baye-elimination-seal">灭</div>
          <span />
        </div>
        <p className="baye-elimination-kicker">烽 烟 散 · 旌 旗 落</p>
        <p className="baye-elimination-message">{message}</p>
        <div className="baye-elimination-divider" aria-hidden="true"><i>◆</i></div>
        <button type="button" className="primary baye-elimination-button" data-autofocus onClick={onAction}>
          {actionLabel}
        </button>
      </div>
    </Dialog>
  );
}
