import { OfficerAvatar } from '../ui/OfficerAvatar';
import { data } from './data';
import { GameIcon } from './GameIcon';
import type { City, Officer, OrderKind } from './types';

export function CityHoldings({ city, captives, onCommand }: {
  city: City; captives: Officer[]; onCommand: (kind: OrderKind) => void;
}) {
  const found = city.goods.filter((g) => g.found);
  const undiscovered = city.goods.length - found.length;
  return (
    <div className="baye-city-holdings">
      <section className="baye-holdings-section" aria-label="道具库">
        <header className="baye-holdings-heading">
          <div><GameIcon name="reward" /><h4>道具库</h4><span className="baye-holdings-count">{found.length} 件</span></div>
          <span className="baye-holdings-note">未发现 {undiscovered} 件</span>
        </header>
        {found.length ? (
          <ul className="baye-inventory-list">
            {found.map((item, index) => {
              const good = data.goods.find((g) => g.id === item.id);
              const effects = [
                good?.at ? `武力 +${good.at}` : '',
                good?.iq ? `智力 +${good.iq}` : '',
                good?.arm_code ? `转为${good.arm_code === 1 ? '水军' : good.arm_code === 2 ? '玄兵' : '极兵'}` : '',
              ].filter(Boolean);
              return (
                <li key={`${item.id}-${index}`} className="baye-inventory-item">
                  <span className="baye-inventory-symbol"><GameIcon name={good?.arm_code ? 'armament' : good?.iq ? 'intellect' : 'reward'} size={22} /></span>
                  <div><b>{good?.name ?? '道具'}</b><small>{effects.join(' · ') || '可赏赐武将'}</small></div>
                  <span className="baye-inventory-type">{good?.useflag ? '消耗' : '装备'}</span>
                </li>
              );
            })}
          </ul>
        ) : (
          <div className="baye-holdings-empty"><GameIcon name="reward" size={28} /><b>暂无已发现道具</b><span>派遣武将搜索，发掘城中珍藏</span></div>
        )}
      </section>
      <section className="baye-holdings-section" aria-label="在押俘虏">
        <header className="baye-holdings-heading">
          <div><GameIcon name="officer" /><h4>在押俘虏</h4><span className="baye-holdings-count">{captives.length} 人</span></div>
          {captives.length > 0 && <span className="baye-holdings-note">待处置</span>}
        </header>
        {captives.length ? (
          <>
            <ul className="baye-captive-list">
              {captives.map((officer) => (
                <li key={officer.id} className="baye-captive-card">
                  <OfficerAvatar name={officer.name} size={40} />
                  <div className="baye-captive-identity"><b>{officer.name}<small>{officer.level}级</small></b><span>武力 <strong>{officer.war}</strong> · 智力 <strong>{officer.iq}</strong></span></div>
                  <div className="baye-captive-loyalty"><small>忠诚</small><b>{officer.devotion}</b></div>
                </li>
              ))}
            </ul>
            <footer className="baye-captive-actions">
              <button className="primary" onClick={() => onCommand('surrender')}><GameIcon name="surrender" size={16} />招降</button>
              <button onClick={() => onCommand('banish')}><GameIcon name="banish" size={16} />流放</button>
              <button className="baye-captive-execute" onClick={() => onCommand('kill')}><GameIcon name="kill" size={16} />处斩</button>
            </footer>
          </>
        ) : (
          <div className="baye-holdings-empty"><GameIcon name="officer" size={28} /><b>暂无在押俘虏</b><span>本城目前没有需要处置的俘虏</span></div>
        )}
      </section>
    </div>
  );
}
