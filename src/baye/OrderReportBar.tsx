import { useEffect, useRef } from "react";
import { OfficerAvatar } from "../ui/OfficerAvatar";
import { labels } from "./strategy";
import { GameIcon, commandIcons } from "./GameIcon";
import type { OrderReport } from "./types";
import { EliminationDialog } from "./EliminationDialog";
import { Dialog } from "./Dialog";
import { SearchResultText } from './SearchResultText';

/* 月末回报弹窗：居中，左头像+名字，右回报文字，逐条确认。
   点击空白处＝下一条；右键/Esc＝跳过其余。 */
export function OrderReportBar({
  report,
  index,
  total,
  onNext,
  onSkip,
}: {
  report: OrderReport;
  index: number;
  total: number;
  onNext: () => void;
  onSkip: () => void;
}) {
  const nextRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    nextRef.current?.focus();
  }, [report]);
  if (report.event === 'cityLost' || report.event === 'cityTransferred') return (
    <Dialog title="军情急报 · 城池易主" className="baye-city-loss-dialog" key={report.cityId}>
      <div className="baye-city-loss" role="alert">
        <div className="baye-city-loss-seal" aria-hidden="true">急</div>
        <p className="baye-city-loss-kicker">{report.event === 'cityLost' ? '我方失去城池' : '城池归属变更'}</p>
        <h2>{report.cityName}</h2>
        {report.ownership && <p className="baye-city-loss-ownership">
          <span>{report.ownership.from}</span><span aria-hidden="true">→</span><strong>{report.ownership.to}</strong>
        </p>}
        <p className="baye-city-loss-message">{report.text}</p>
        <button type="button" className="primary" data-autofocus onClick={onNext}>{report.event === 'cityLost' ? '确认失城军情' : '确认易主军情'}</button>
        <small>此急报需单独确认，不能随普通回报跳过</small>
      </div>
    </Dialog>
  );
  if (report.event === 'forceEliminated') return (
    <EliminationDialog message={report.text} actionLabel="确认" onAction={onNext} dismissible />
  );
  if (report.event === 'officerDeath') return (
    <Dialog title="消息 · 武将去世" key={report.officerId}>
      <div className="baye-report-who">
        <OfficerAvatar name={report.officerName} size={48} />
        <b>{report.officerName}</b>
      </div>
      <p>{report.text}</p>
      <div className="baye-actions">
        <button type="button" className="primary" data-autofocus onClick={onNext}>确认</button>
      </div>
    </Dialog>
  );
  const debut = report.event === 'officerDebut' || report.event === 'officerServiceDebut';
  const debutTitle = report.event === 'officerServiceDebut' ? '月初 · 在仕武将登场' : '月初 · 在野武将登场';
  return (
    <div
      className="baye-report-layer"
      onClick={onNext}
      onContextMenu={(e) => {
        e.preventDefault();
        e.stopPropagation();
        playGameCue('cancel');
        onSkip();
      }}
    >
      <div
        className={`baye-report-bar tone-${report.tone}${debut ? ' is-debut' : ''}`}
        role="status"
        aria-live="polite"
        aria-label={`${debut ? debutTitle : '月末回报'} 第${index}条，共${total}条`}
      >
        <div className="baye-report-who">
          <OfficerAvatar key={report.officerName} name={report.officerName} size={48} />
          <b>{report.officerName}</b>
        </div>
        <div className="baye-report-body">
          <small>
            <GameIcon name={debut ? 'officer' : commandIcons[report.kind]} size={16} />
            {report.cityName} · {debut ? debutTitle : report.kind === 'battle' ? '战报' : labels[report.kind]} · 第 {index}/{total} 条
          </small>
          <p><SearchResultText text={report.text} /></p>
        </div>
        <div className="baye-report-actions" onClick={(e) => e.stopPropagation()}>
          <button type="button" onClick={onSkip}>
            跳过其余
          </button>
          <button
            type="button"
            className="primary"
            ref={nextRef}
            onClick={onNext}
          >
            {index === total ? "阅毕" : "下一条"} ⏎
          </button>
        </div>
      </div>
    </div>
  );
}
import { playGameCue } from './GameAudio';
