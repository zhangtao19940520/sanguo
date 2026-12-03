import { useLayoutEffect, useRef } from 'react';
import type { LogEntry } from '../engine';

export function MessageLog({ logs }: { logs: LogEntry[] }) {
  const ref = useRef<HTMLDivElement>(null);
  const followLatest = useRef(true);

  useLayoutEffect(() => {
    const el = ref.current;
    if (el && followLatest.current) el.scrollTop = el.scrollHeight;
  }, [logs]);

  return (
    <div
      ref={ref}
      className="logstrip"
      role="region"
      aria-label="历史消息，最新消息在下方"
      tabIndex={0}
      onScroll={(event) => {
        const el = event.currentTarget;
        followLatest.current = el.scrollHeight - el.scrollTop - el.clientHeight < 16;
      }}
    >
      {logs.map((l, i) => <div key={i} className={`log-${l.kind}`}>
        <span className="log-date">{l.year}年{l.month}月</span> {l.text}
      </div>)}
    </div>
  );
}
