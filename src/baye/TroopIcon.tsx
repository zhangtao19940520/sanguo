import { troopSymbols } from "./troopSymbols";
export function TroopIcon({
  type,
  size = 24,
}: {
  type: number;
  size?: number;
}) {
  const symbol = troopSymbols[type] ?? troopSymbols[1];
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      aria-hidden="true"
      focusable="false"
      className="baye-troop-icon"
    >
      {symbol.paths.map((part, i) => (
        <path
          key={i}
          d={part.d}
          fill={"fill" in part && part.fill ? "#ddbd82" : "none"}
          stroke={
            "detail" in part && part.detail
              ? "var(--troop-cutout, #20352c)"
              : "#ffe6b1"
          }
          strokeWidth={1.7}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      ))}
    </svg>
  );
}
