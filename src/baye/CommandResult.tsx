import { Dialog } from "./Dialog";
import { OfficerAvatar } from "../ui/OfficerAvatar";
import { IconLabel } from "./GameIcon";
import { labels } from "./strategy";
import { signed, type CommandReceipt } from "./commandFeedback";
export function CommandResult({
  receipt: r,
  onClose,
  onReturn,
  onContinue,
}: {
  receipt: CommandReceipt;
  onClose: () => void;
  onReturn: () => void;
  onContinue: () => void;
}) {
  return (
    <Dialog
      title={`${r.cityName} · ${labels[r.kind]}${
        r.deferred ? "已下达" : "成果"
      }`}
      onClose={onClose}
      wide
    >
      <div className="baye-command-result">
        <div className="baye-result-lead">
          <OfficerAvatar name={r.effects[0].name} size={58} />
          <div>
            <small>
              {r.deferred ? "军令回报 · 等待月末" : "执行回报 · 已立即生效"}
            </small>
            <h3>
              {r.effects.map((e) => e.name).join("、")}
              {r.deferred ? "已领命" : "执行完毕"}
            </h3>
          </div>
        </div>
        {r.effects[0].line && (
          <blockquote className="baye-result-quote">
            <b>{r.effects[0].name}</b>「{r.effects[0].line}」
          </blockquote>
        )}
        <p>{r.note}</p>
        <div
          className="baye-effect-metrics"
          role="group"
          aria-label="本次实际效果"
        >
          {r.metrics.map((m) => (
            <div key={m.label} className="baye-effect-metric">
              <span>
                <IconLabel label={m.label} />
                {m.limit !== undefined
                  ? ` · 上限 ${m.limit.toLocaleString()}`
                  : ""}
              </span>
              <p>
                <span>{m.before.toLocaleString()}</span>
                <span aria-hidden="true"> → </span>
                <strong>{m.after.toLocaleString()}</strong>
              </p>
              <b>
                {signed(m.after - m.before)}
                {m.limit !== undefined && m.after >= m.limit
                  ? " · 已达上限"
                  : ""}
              </b>
              {m.limit !== undefined && (
                <div className="baye-effect-track">
                  <i
                    style={{
                      width: `${Math.min(100, (m.after / m.limit) * 100)}%`,
                    }}
                  />
                  <em
                    style={{
                      width: `${Math.min(100, (m.before / m.limit) * 100)}%`,
                    }}
                  />
                </div>
              )}
            </div>
          ))}
        </div>
        <div className="baye-effect-people" aria-label="逐将执行结果">
          {r.effects.map((e, i) => (
            <div key={i}>
              <b>{e.name}</b>
              <span>
                {e.details.join(" · ") ||
                  (r.deferred ? "等待月末执行" : "执行完成，属性未变化")}
              </span>
            </div>
          ))}
          {r.skipped.map((e, i) => (
            <div key={`skip-${i}`} className="muted">
              <b>{e.name} · 未执行</b>
              <span>{e.error}，未扣除此将的资源</span>
            </div>
          ))}
        </div>
        <p className="muted">右键 / Esc 关闭回报。已经执行的效果不会撤销。</p>
        <div className="baye-actions">
          <button onClick={onReturn}>返回城池</button>
          {!["kill", "banish"].includes(r.kind) && (
            <button className="primary" data-autofocus onClick={onContinue}>
              {r.kind === "recruit" ? "分配兵力" : `继续${labels[r.kind]}`}
            </button>
          )}
        </div>
      </div>
    </Dialog>
  );
}
