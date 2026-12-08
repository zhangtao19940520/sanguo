import './CloseButton.css';

/** 铜框扣：统一游戏内图标式关闭入口，装饰不参与点击。 */
export function CloseButton({ onClick, label = '关闭' }: {
  onClick: () => void;
  label?: string;
}) {
  return (
    <button type="button" className="game-close-button" aria-label={label} title={label} onClick={onClick}>
      <svg viewBox="0 0 36 36" aria-hidden="true" focusable="false">
        <path className="game-close-plate" d="M8 3h20v3h5v22h-3v5H8v-3H3V8h5Z" />
        <path className="game-close-rim" d="M13 6H9v5H6v12m17 7h4v-5h3V13M23 6h4v3h3M6 27v3h7" />
        <path className="game-close-mark" d="m11 10 3 1 4 5 4-5 3-1-1 4-4 4 4 4 1 4-3-1-4-5-4 5-3 1 1-4 4-4-4-4Z" />
      </svg>
    </button>
  );
}
