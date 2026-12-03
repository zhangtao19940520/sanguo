import { useEffect, useState, type ComponentType } from 'react';
import { loadResources, type LoadProgress } from './resources';
import './startup.css';

const initial: LoadProgress = { phase: 'checking', total: 0, completed: 0, loadedBytes: 0, totalBytes: 0, cached: 0, downloaded: 0, persistent: false };
const megabytes = (bytes: number) => (bytes / 1024 / 1024).toFixed(1);
// One shared startup task also avoids duplicate downloads in React StrictMode.
let running: Promise<ComponentType> | null = null;
let latest = initial;
const listeners = new Set<(p: LoadProgress) => void>();
function start() {
  if (!running) running = loadResources(p => {
    latest = p;
    listeners.forEach(listener => listener(p));
  }).then(async () => (await import('../baye/App')).default).catch(error => {
    running = null;
    throw error;
  });
  return running;
}

export default function Startup() {
  const [progress, setProgress] = useState(latest);
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);
  const [Game, setGame] = useState<ComponentType | null>(null);
  useEffect(() => {
    let active = true;
    setError('');
    listeners.add(setProgress);
    start().then(app => { if (active) setGame(() => app); }).catch(() => {
      if (active) setError('资源准备未完成，请检查网络后重试。已缓存的资源会保留。');
    });
    return () => { active = false; listeners.delete(setProgress); };
  }, [attempt]);
  if (Game) return <Game />;
  const percent = progress.totalBytes ? Math.min(progress.phase === 'ready' ? 100 : 99, Math.floor(progress.loadedBytes / progress.totalBytes * 100)) : 0;
  return <main className="startup-screen">
    <section className="startup-card" aria-label="游戏资源加载">
      <div className="startup-seal" aria-hidden="true">三国</div>
      <p className="startup-eyebrow">群雄逐鹿 · 静候君临</p>
      <h1>新三国霸业</h1>
      <p className="startup-subtitle">一卷山河，待君开局</p>
      <div className="startup-status" role="status" aria-live="polite">
        <span>{error ? '资源加载遇到问题' : progress.phase === 'checking' ? '正在检查本地资源' : progress.phase === 'ready' ? '资源就绪，正在进入游戏' : '正在准备游戏资源'}</span>
        <strong>{percent}<small>%</small></strong>
      </div>
      <div className="startup-track" role="progressbar" aria-label="资源加载进度" aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent}>
        <div style={{ width: `${percent}%` }} />
      </div>
      <div className="startup-details"><span>{progress.total ? `${progress.completed} / ${progress.total} 项资源` : '核对头像、音乐与山河图景'}</span><span>{progress.totalBytes ? `${megabytes(progress.loadedBytes)} / ${megabytes(progress.totalBytes)} MB` : ''}</span></div>
      <p className="startup-hint">{progress.phase === 'checking' ? '每次启动会检查资源，已下载的内容可直接复用。' : progress.persistent ? progress.downloaded ? '首次或版本更新需要下载资源，下次进入会更快。' : '本地资源已备妥，即将进入游戏。' : '正在准备资源；本次将使用浏览器缓存。'}</p>
      {error && <div className="startup-error"><p role="alert">{error}</p><button onClick={() => setAttempt(n => n + 1)}>重新检查并加载</button></div>}
      <footer>运筹帷幄之中 · 决胜千里之外</footer>
    </section>
  </main>;
}
