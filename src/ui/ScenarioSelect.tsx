import { scenarioList } from '../data/scenarios';

interface Props {
  onPick: (id: string) => void;
  onBack: () => void;
}

/* 时期选择：六剧本框架，仅已就绪者可进入选势力，其余标注待开发 */
export function ScenarioSelect({ onPick, onBack }: Props) {
  return (
    <div className="select">
      <div className="select-head">
        <button className="backbtn" onClick={onBack}>
          ← 返回
        </button>
        <h2>选择时期</h2>
      </div>
      <div className="cards">
        {scenarioList.map((sc) => (
          <button key={sc.id} className="card" disabled={!sc.ready} onClick={() => onPick(sc.id)}>
            {!sc.ready && <em className="badge-soon">待开发</em>}
            <b>
              {sc.name} <small className="muted">({sc.year}年)</small>
            </b>
            <small>{sc.desc}</small>
          </button>
        ))}
      </div>
    </div>
  );
}