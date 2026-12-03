import { useEffect, useRef, useState } from 'react';
import type { IncomeReport } from '../engine';
import { StatIcon } from './icons';
import './IncomeModal.css';

export function IncomeModal({ income, onClose }: { income: IncomeReport; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [fading, setFading] = useState(false);
  const isTax = income.kind === 'tax';
  const resource = isTax ? '税金' : '粮草';

  useEffect(() => {
    const node = dialog.current;
    node?.showModal();
    setFading(false);
    const fadeTimer = window.setTimeout(() => setFading(true), 10000);
    const closeTimer = window.setTimeout(onClose, 10500);
    return () => {
      window.clearTimeout(fadeTimer);
      window.clearTimeout(closeTimer);
      node?.close();
    };
  }, [income, onClose]);

  return (
    <dialog
      ref={dialog}
      className={`income-modal${fading ? ' income-modal-fading' : ''}`}
      aria-labelledby="income-title"
      aria-describedby="income-summary"
      onCancel={(event) => { event.preventDefault(); onClose(); }}
      onClick={(event) => { if (event.target === event.currentTarget) onClose(); }}
    >
      <div className="income-heading">
        <span className="income-date">{income.year} 年 · {income.month} 月</span>
        <div className="income-emblem"><StatIcon k={isTax ? 'gold' : 'food'} size={42} /></div>
        <h2 id="income-title">{isTax ? '征税入库' : '秋收入仓'}</h2>
        <p id="income-summary">{income.cities.length} 座城池 · 本次{resource}已到账</p>
      </div>
      <div className="income-total"><span>+{income.total.toLocaleString('zh-CN')}</span><small>{resource}</small></div>
      <div className="income-details">
        <table>
          <thead><tr><th scope="col">城池</th><th scope="col">本次入库{resource}</th></tr></thead>
          <tbody>{income.cities.map((city) => (
            <tr key={city.cityId}><td>{city.name}</td><td>+{city.amount.toLocaleString('zh-CN')}</td></tr>
          ))}</tbody>
        </table>
        {income.cities.length === 0 && <p className="income-empty">本次暂无城池收入</p>}
      </div>
      <div className="income-footer"><span>稍后自动渐隐 · 明细可查看战报</span><button autoFocus onClick={onClose}>关闭</button></div>
    </dialog>
  );
}
