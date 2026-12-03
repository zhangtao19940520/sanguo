import { useEffect, useRef, type CSSProperties } from "react";
import "./SeasonTransition.css";

export const SEASON_TRANSITION_MS = 3000;
const seasons = [
  { name: "春", title: "春回九州", verse: "东风解冻，草木新生", detail: "三月 · 四月 · 五月", motif: "petal" },
  { name: "夏", title: "夏临山河", verse: "雷雨初歇，万物并秀", detail: "六月 · 七月 · 八月", motif: "rain" },
  { name: "秋", title: "秋染天下", verse: "金风拂野，层林尽染", detail: "九月 · 十月 · 十一月", motif: "leaf" },
  { name: "冬", title: "冬藏万里", verse: "朔风卷地，千山暮雪", detail: "十二月 · 一月 · 二月", motif: "snow" },
] as const;

export function seasonIndex(month: number) {
  return Math.floor(((month + 9) % 12) / 3);
}

export function SeasonTransition({ year, month, onComplete }: {
  year: number;
  month: number;
  onComplete: () => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const season = seasons[seasonIndex(month)];
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    ref.current?.focus();
    const blockKeys = (event: KeyboardEvent) => {
      event.preventDefault();
      event.stopImmediatePropagation();
    };
    window.addEventListener("keydown", blockKeys, true);
    window.addEventListener("keyup", blockKeys, true);
    const timer = window.setTimeout(onComplete, SEASON_TRANSITION_MS);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("keydown", blockKeys, true);
      window.removeEventListener("keyup", blockKeys, true);
      if (previous?.isConnected) previous.focus();
    };
  }, [onComplete]);
  return (
    <div ref={ref} tabIndex={-1} className={`baye-season-transition season-${season.motif}`}
      role="dialog" aria-modal="true" aria-label={`${year}年${month}月，${season.title}`}
      onContextMenu={event => event.preventDefault()}>
      <div className="baye-season-landscape" aria-hidden="true"><i /><i /><i /></div>
      <div className="baye-season-orbit" aria-hidden="true" />
      <div className="baye-season-particles" aria-hidden="true">
        {Array.from({ length: 28 }, (_, i) => <i key={i} style={{
          "--x": `${(i * 37 + 9) % 100}%`,
          "--delay": `${-(i % 9) * .31}s`,
          "--duration": `${2.4 + (i % 5) * .4}s`,
          "--size": `${5 + i % 4 * 3}px`,
        } as CSSProperties} />)}
      </div>
      <div className="baye-season-copy">
        <p className="baye-season-date">{year} 年 · {month} 月</p>
        <div className="baye-season-character" aria-hidden="true">{season.name}</div>
        <h2>{season.title}</h2>
        <p className="baye-season-verse">{season.verse}</p>
        <p className="baye-season-months">{season.detail}</p>
      </div>
      <div className="baye-season-progress" aria-hidden="true"><span /></div>
    </div>
  );
}
