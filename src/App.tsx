import { useEffect, useState } from 'react';
import { useStore } from './store';
import type { ID } from './engine';
import { MapCanvas } from './ui/MapCanvas';
import { CityMenu } from './ui/CityMenu';
import { CityDetail } from './ui/CityDetail';
import { OfficerPicker, type PickerCommand } from './ui/OfficerPicker';
import { CaptiveModal } from './ui/CaptiveModal';
import { AllocateModal } from './ui/AllocateModal';
import { Menu, ForceSelect, ReportModal, EndOverlay } from './ui/Menu';
import { SaveModal } from './ui/SaveModal';
import { GameMenu } from './ui/GameMenu';
import { OfficerAvatar } from './ui/OfficerAvatar';
import { MessageLog } from './ui/MessageLog';
import { ScenarioSelect } from './ui/ScenarioSelect';
import { BattleChoice, BattleScreen } from './ui/BattleScreen';
import { scenarioMeta } from './data/scenarios';
import { IncomeModal } from './ui/IncomeModal';

/* 城池专门弹窗（内存态，不入存档）：详情 / 选将 / 俘虏处置 / 分配兵力 */
type CityOverlay =
  | { kind: 'detail'; cityId: ID }
  | { kind: 'picker'; cityId: ID; command: PickerCommand }
  | { kind: 'captive'; cityId: ID }
  | { kind: 'allocate'; cityId: ID }
  | null;

export default function App() {
  const { screen, scenarioId, state, report, toast, hasSave, toScenario, pickScenario, toMenu, startGame, continueGame, cmd, cmdMany, nextTurn, dismissReport, dismissToast, saveSlot, loadSlot, clearSlot } =
    useStore();
  const { war, chooseBattle, cancelBattle, battleAction, finishBattle } = useStore();
  const [showSave, setShowSave] = useState(false);
  const incomeReport = useStore((store) => store.incomeReport);
  const dismissIncomeReport = useStore((store) => store.dismissIncomeReport);
  const [showMenu, setShowMenu] = useState(false);
  const [showCities, setShowCities] = useState(true);
  const [showLogs, setShowLogs] = useState(true);
  /* 城池就地下钻菜单 + 专门弹窗（内存态，不入存档） */
  const [menuCityId, setMenuCityId] = useState<ID | null>(null);
  const [overlay, setOverlay] = useState<CityOverlay>(null);

  /* toast 3 秒自动消失，点击可立即关闭 */
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(dismissToast, 3000);
    return () => clearTimeout(t);
  }, [toast, dismissToast]);

  /* 战争会话/战报/收入结算出现时收起菜单与所有城池弹窗 */
  useEffect(() => {
    if (war || report || incomeReport) { setMenuCityId(null); setOverlay(null); }
  }, [war, report, incomeReport]);

  if (screen === 'menu') return <Menu hasSave={hasSave} onNew={toScenario} onContinue={continueGame} />;
  if (screen === 'scenario') return <ScenarioSelect onPick={pickScenario} onBack={toMenu} />;
  if (screen === 'select') {
    const meta = scenarioMeta(scenarioId);
    return <ForceSelect title={meta ? `${meta.name} · 选择君主` : '选择君主'} onPick={startGame} onBack={toScenario} />;
  }
  if (!state) return <Menu hasSave={hasSave} onNew={toScenario} onContinue={continueGame} />;

  if (war) {
    if (war.battle) return <BattleScreen key={`${war.encounter.fromCityId}-${war.encounter.targetCityId}`} battle={war.battle} onAction={battleAction} onFinish={finishBattle} error={toast} />;
    return <BattleChoice state={state} encounter={war.encounter} onChoose={chooseBattle} onCancel={war.backup ? cancelBattle : undefined} />;
  }

  const force = state.forces[state.playerForceId];
  const ruler = state.officers.find((officer) => officer.id === force.rulerId);
  const myCities = state.cities.filter((c) => c.forceId === state.playerForceId);
  const totalTroops = myCities.reduce((a, c) => a + c.troops, 0);

  /* 地图点城：己方城 → 就地下钻菜单；敌城/空城 → 只读详情（侦察） */
  const handleMapSelect = (id: ID) => {
    if (state.cities[id].forceId === state.playerForceId) setMenuCityId(id);
    else openDetail(id);
  };
  const openDetail = (id: ID) => { setMenuCityId(null); setOverlay({ kind: 'detail', cityId: id }); };
  const openPicker = (id: ID, command: PickerCommand) => { setMenuCityId(null); setOverlay({ kind: 'picker', cityId: id, command }); };
  const openCaptives = (id: ID) => { setMenuCityId(null); setOverlay({ kind: 'captive', cityId: id }); };
  const openAllocate = (id: ID) => { setMenuCityId(null); setOverlay({ kind: 'allocate', cityId: id }); };
  const closeOverlay = () => setOverlay(null);
  const focusCityId = overlay?.cityId ?? menuCityId;

  return (
    <div className="game">
      <div className="topbar">
        <b>
          {state.year}年{state.month}月
        </b>
        <div className="topbar-force">
          {ruler && <OfficerAvatar key={ruler.id} name={ruler.name} size={38} />}
          <div className="topbar-ruler"><span className="topbar-caption">君主</span><span><span className="dot" style={{ background: force.color }} />{ruler?.name ?? '—'}</span></div>
          <div className="topbar-stat"><span className="topbar-caption">城池</span><span>{myCities.length}</span></div>
          <div className="topbar-stat"><span className="topbar-caption">总兵力</span><span>{totalTroops.toLocaleString()}</span></div>
        </div>
        <span className="spacer" />
        <button onClick={() => { setMenuCityId(null); setOverlay(null); nextTurn(); }} className="primary">
          结束回合
        </button>
        <button onClick={() => setShowMenu(true)}>菜单</button>
      </div>
      <div className="main">
        <div className="mapwrap">
          <MapCanvas
            state={state}
            selectedCityId={focusCityId}
            onSelect={handleMapSelect}
            menuCityId={menuCityId}
            onBlank={() => setMenuCityId(null)}
            cityMenu={menuCityId !== null ? (
              <CityMenu
                key={menuCityId}
                state={state}
                cityId={menuCityId}
                onClose={() => setMenuCityId(null)}
                onDetail={() => openDetail(menuCityId)}
                onPick={(command) => openPicker(menuCityId, command)}
                onCaptives={() => openCaptives(menuCityId)}
                onAllocate={() => openAllocate(menuCityId)}
              />
            ) : null}
          />
          <section className="map-panel force-panel" aria-label="我方城池">
            <button className="map-panel-heading" onClick={() => setShowCities(!showCities)} aria-expanded={showCities}>
              <span className="force-heading-title"><span className="force-emblem" style={{ color: force.color }} aria-hidden="true">◆</span><span>{force.name} <span className="force-heading-divider">/</span> 城池</span><span className="force-city-count">{myCities.length}</span></span>
              <span className="force-heading-toggle" aria-hidden="true">{showCities ? '⌃' : '⌄'}</span>
            </button>
            {showCities && <div className="force-panel-body">
              <div className="force-city-columns" aria-hidden="true"><span>城池</span><span>驻军</span></div>
              <div className="force-city-list">
                {myCities.map((city) => <button key={city.id} className="force-city" onClick={() => openDetail(city.id)} aria-label={`${city.name}，驻军 ${city.troops.toLocaleString()}`}>
                  <span className="force-city-name"><span className="force-city-mark" aria-hidden="true" />{city.name}</span><span className="force-city-troops">{city.troops.toLocaleString()}</span><span className="force-city-arrow" aria-hidden="true">›</span>
                </button>)}
                {myCities.length === 0 && <span className="map-panel-empty">暂无城池</span>}
              </div>
            </div>}
          </section>
          <section className="map-panel message-panel" aria-label="消息">
            <button className="map-panel-heading" onClick={() => setShowLogs(!showLogs)} aria-expanded={showLogs}>
              <span>军情 · 消息</span><span className="map-panel-toggle">{showLogs ? '−' : '+'}</span>
            </button>
            {showLogs && <MessageLog logs={state.logs} />}
          </section>
        </div>
      </div>
      {overlay?.kind === 'detail' && (
        <CityDetail key={overlay.cityId} state={state} cityId={overlay.cityId} onClose={closeOverlay} onSelectCity={openDetail} onAllocate={() => openAllocate(overlay.cityId)} />
      )}
      {overlay?.kind === 'picker' && (
        <OfficerPicker key={`${overlay.cityId}-${overlay.command.kind}`} state={state} cityId={overlay.cityId} command={overlay.command} onClose={closeOverlay} onCommand={cmd} onCommandMany={cmdMany} />
      )}
      {overlay?.kind === 'captive' && (
        <CaptiveModal key={overlay.cityId} state={state} cityId={overlay.cityId} onClose={closeOverlay} onCommand={cmd} />
      )}
      {overlay?.kind === 'allocate' && (
        <AllocateModal key={overlay.cityId} state={state} cityId={overlay.cityId} onClose={closeOverlay} onCommands={cmdMany} />
      )}
      {incomeReport && <IncomeModal income={incomeReport} onClose={dismissIncomeReport} />}
      {report && !incomeReport && <ReportModal lines={report} title="战报与事件" onClose={dismissReport} />}
      {showMenu && (
        <GameMenu
          onSave={() => setShowSave(true)}
          onExit={() => {
            setShowMenu(false);
            toMenu();
          }}
          onClose={() => setShowMenu(false)}
        />
      )}
      {showSave && (
        <SaveModal
          hasState={state !== null}
          onClose={() => setShowSave(false)}
          onSave={saveSlot}
          onLoad={(slot) => {
            loadSlot(slot);
            setShowSave(false);
          }}
          onClear={clearSlot}
        />
      )}
      {toast && (
        <div className="toast" onClick={dismissToast}>
          {toast}
        </div>
      )}
      {state.over !== 'playing' && <EndOverlay result={state.over} onExit={toMenu} />}
    </div>
  );
}
