import { useEffect, useRef, type ReactNode } from "react";
import { CloseButton } from '../ui/CloseButton';
export function Dialog({
  title,
  headerExtra,
  children,
  onClose,
  closeOnAnyClick = false,
  wide = false,
  className = "",
}: {
  title: string;
  headerExtra?: ReactNode;
  children: ReactNode;
  onClose?: () => void;
  closeOnAnyClick?: boolean;
  wide?: boolean;
  className?: string;
}) {
  const ref = useRef<HTMLDivElement>(null),
    closeRef = useRef(onClose);
  closeRef.current = onClose;
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    const el = ref.current;
    const t = setTimeout(
      () =>
        (
          el?.querySelector<HTMLElement>("[data-autofocus]") ??
          el?.querySelector<HTMLElement>('button,input,select,summary,[tabindex="0"]')
        )?.focus(),
      0
    );
    const key = (e: KeyboardEvent) => {
      if ([...document.querySelectorAll(".baye-dialog")].at(-1) !== el) return;
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopImmediatePropagation();
        const picker = el?.querySelector<HTMLDetailsElement>('details[open][data-officer-select],details.baye-save-more[open]');
        if (picker) {
          picker.open = false;
          picker.querySelector('summary')?.focus();
          return;
        }
        closeRef.current?.();
      }
      if (e.key === "Tab" && el) {
        const nodes = [
          ...el.querySelectorAll<HTMLElement>(
            'button:not(:disabled),input:not(:disabled),select:not(:disabled),summary,[tabindex="0"]'
          ),
        ].filter((node) => node.getClientRects().length > 0);
        const first = nodes[0],
          last = nodes.at(-1);
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last?.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first?.focus();
        }
      }
    };
    window.addEventListener("keydown", key, true);
    return () => {
      clearTimeout(t);
      window.removeEventListener("keydown", key, true);
      previous?.focus();
    };
  }, []);
  return (
    <div
      className="overlay baye-overlay"
      onClick={closeOnAnyClick ? (e) => {
        if (e.button === 0 && !(e.target as Element).closest("button")) onClose?.();
      } : undefined}
      onContextMenu={(e) => {
        e.preventDefault();
        e.stopPropagation();
        if (onClose) playGameCue('cancel');
        onClose?.();
      }}
    >
      <div
        ref={ref}
        className={`modal baye-dialog ${wide ? "baye-wide" : ""} ${className}`}
        role="dialog"
        aria-modal="true"
        aria-label={title}
      >
        <div className="modal-head">
          <div>
            <span className="modal-kicker">新 三 国 霸 业</span>
            <h3>{title}</h3>
          </div>
          {headerExtra && <div className="baye-dialog-header-extra">{headerExtra}</div>}
          {onClose && (
            <CloseButton onClick={onClose} />
          )}
        </div>
        <div className="modal-body">{children}</div>
      </div>
    </div>
  );
}
import { playGameCue } from './GameAudio';
