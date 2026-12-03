import { useState } from 'react';
import { ConfirmDialog } from './ConfirmDialog';

interface Props {
  onSave: () => void;
  onExit: () => void;
  onClose: () => void;
}

/* 游戏菜单：低频动作统一收纳（存档/回主菜单），顶栏只留"菜单"一个入口 */
export function GameMenu({ onSave, onExit, onClose }: Props) {
  const [confirmExit, setConfirmExit] = useState(false);
  return (
    <div className="overlay" onClick={onClose}>
      <div className="modal gamemenu" onClick={(e) => e.stopPropagation()}>
        <h3>菜单</h3>
        <div className="menulist">
          <button className="menu-item" onClick={onSave}>
            <b>存档管理</b>
            <small className="muted">自动存档 + 三个手动档位</small>
          </button>
          <button className="menu-item" onClick={() => setConfirmExit(true)}>
            <b>返回主菜单</b>
            <small className="muted">本月未结束的进度将丢失</small>
          </button>
          <button className="menu-item primary" onClick={onClose}>
            <b>继续游戏</b>
            <small className="muted">回到当前回合</small>
          </button>
        </div>
      </div>
      {confirmExit && (
        <ConfirmDialog
          message="返回主菜单？本月尚未结束的进度将丢失。"
          onConfirm={() => {
            setConfirmExit(false);
            onExit();
          }}
          onCancel={() => setConfirmExit(false)}
        />
      )}
    </div>
  );
}
