import { scenario194 } from '../data/scenario194';
import { OfficerAvatar } from './OfficerAvatar';
import { GameTitle } from './GameTitle';

interface MenuProps {
  hasSave: boolean;
  onNew: () => void;
  onContinue: () => void;
}

export function Menu({ hasSave, onNew, onContinue }: MenuProps) {
  return (
    <div className="menu">
      <div className="menu-kicker" aria-hidden="true"><span />东汉末年 · 风云再起<span /></div>
      <GameTitle />
      <p className="muted">山河为局　·　执子定天下</p>
      <div className="menu-divider" aria-hidden="true"><span>✦</span></div>
      {hasSave && (
        <button className="primary" onClick={onContinue}>
          继续游戏
        </button>
      )}
      <button className={hasSave ? '' : 'primary'} onClick={onNew}>
        新游戏
      </button>
      <div className="menu-footnote">群雄割据　 /　 公元 194 年</div>
    </div>
  );
}

interface SelectProps {
  title?: string;
  onPick: (forceName: string) => void;
  onBack: () => void;
}

export function ForceSelect({ title = '选择君主', onPick, onBack }: SelectProps) {
  return (
    <div className="select">
      <div className="select-head">
        <button className="backbtn" onClick={onBack}>
          ← 返回
        </button>
        <h2>{title}</h2>
      </div>
      <div className="cards">
        {scenario194.forces.map((f) => {
          const cities = scenario194.cities.filter((c) => c.force === f.name);
          const officers = scenario194.officers.filter((o) => o.status === 'active' && cities.some((c) => c.name === o.city));
          const troops = cities.reduce((a, c) => a + c.troops, 0);
          return (
            <button key={f.name} className="card force-card" onClick={() => onPick(f.name)}>
              <OfficerAvatar name={f.ruler} size={52} />
              <span className="dot" style={{ background: f.color }} />
              <b>{f.name}</b>
              <small>
                君主 {f.ruler} · 城池 {cities.length} · 武将 {officers.length} · 兵力 {troops}
              </small>
            </button>
          );
        })}
      </div>
    </div>
  );
}

export function ReportModal({ lines, title, onClose }: { lines: string[]; title: string; onClose: () => void }) {
  return (
    <div className="overlay">
      <div className="modal">
        <h3>{title}</h3>
        <div className="loglist">
          {lines.map((l, i) => (
            <div key={i}>{l}</div>
          ))}
        </div>
        <button className="primary" onClick={onClose}>
          关闭
        </button>
      </div>
    </div>
  );
}

export function EndOverlay({ result, onExit }: { result: 'win' | 'lose'; onExit: () => void }) {
  return (
    <div className="overlay">
      <div className="modal">
        <h3>{result === 'win' ? '天下一统！' : '势力灭亡……'}</h3>
        <button className="primary" onClick={onExit}>
          回主菜单
        </button>
      </div>
    </div>
  );
}
