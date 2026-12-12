import { useEffect, useRef, useState } from 'react';

type Scene = 'menu' | 'strategy' | 'battle';
type Cue = 'click' | 'confirm' | 'cancel' | 'error';
type Preferences = { music: number; effects: number };
export function playGameCue(cue: Cue = 'click') {
  document.dispatchEvent(new CustomEvent('sgby-audio-cue', { detail: cue }));
}
const base = `${import.meta.env.BASE_URL}audio/`;
const tracks = {
  menu: [{ title: '山河序章', file: 'mountains-rivers.mp3' }],
  strategy: [
    { title: '江南春渡', file: 'spring-ferry.mp3' },
    { title: '北关行云', file: 'northern-pass.mp3' },
    { title: '帷幄清风', file: 'quiet-council.mp3' },
    { title: '庭前月色', file: 'moonlit-court.mp3' },
  ],
  battle: [{ title: '沙场点兵', file: 'war-drums.mp3' }],
};
const defaults: Preferences = { music: 35, effects: 55 };

function readPreferences(): Preferences {
  try {
    const saved = JSON.parse(localStorage.getItem('sgby.audio.v1') ?? 'null');
    if (!saved) return defaults;
    const volume = (v: unknown, fallback: number) => typeof v === 'number' && Number.isFinite(v) ? Math.min(100, Math.max(0, v)) : fallback;
    return { music: volume(saved.music, 35), effects: volume(saved.effects, 55) };
  } catch { return defaults; }
}

export class GameSound {
  private context: AudioContext | null = null;
  private buffers = new Map<Cue, AudioBuffer>();
  private music: HTMLAudioElement | null = null;
  private scene: Scene | null = null;
  private unlocked = false;
  private hidden = document.hidden;
  private fade = 0;
  private previous: HTMLAudioElement | null = null;
  private lastCue = 0;
  private disposed = false;
  preferences = defaults;

  private mapIndex = -1;

  constructor(private onMapTrack: (index: number) => void) {}

  nextTrack() {
    if (this.scene === 'strategy') this.update('strategy', this.preferences, true);
  }

  unlock(scene: Scene) {
    if (this.disposed) return;
    this.unlocked = true;
    if (!this.context) {
      try {
        this.context = new AudioContext();
        const context = this.context;
        for (const cue of ['click', 'confirm', 'cancel', 'error'] as Cue[]) {
          void fetch(`${base}${cue}.wav`).then(r => {
            if (!r.ok) throw new Error('Audio unavailable');
            return r.arrayBuffer();
          }).then(bytes => context.decodeAudioData(bytes)).then(buffer => {
            if (!this.disposed) this.buffers.set(cue, buffer);
          }).catch(() => {});
        }
      } catch { /* Game remains usable when audio is unavailable. */ }
    }
    if (this.context?.state === 'suspended') void this.context.resume().catch(() => {});
    this.update(scene, this.preferences);
  }

  update(scene: Scene, preferences: Preferences, advance = false) {
    this.preferences = preferences;
    if (!this.unlocked || this.disposed) return;
    if (this.scene !== scene || advance) {
      window.clearInterval(this.fade);
      this.previous?.pause();
      if (this.music) {
        this.music.onended = null;
        this.music.ontimeupdate = null;
      }
      this.previous = this.music;
      this.scene = scene;
      if (scene === 'strategy') {
        this.mapIndex = (this.mapIndex + 1) % tracks.strategy.length;
        this.onMapTrack(this.mapIndex);
      }
      const track = tracks[scene][scene === 'strategy' ? this.mapIndex : 0];
      this.music = new Audio(`${base}${track.file}`);
      this.music.loop = scene !== 'strategy';
      this.music.preload = 'auto';
      this.music.volume = 0;
      const old = this.previous;
      const next = this.music;
      if (scene === 'strategy') {
        next.onended = () => this.nextTrack();
        next.ontimeupdate = () => {
          if (!next.paused && next.duration - next.currentTime <= 0.9) this.nextTrack();
        };
      }
      const oldVolume = old?.volume ?? 0;
      const start = performance.now();
      const step = () => {
        const progress = Math.min(1, (performance.now() - start) / 900);
        next.volume = this.hidden ? 0 : progress * this.preferences.music / 100;
        if (old) old.volume = this.hidden ? 0 : oldVolume * (1 - progress);
        if (progress >= 1) {
          old?.pause();
          this.previous = null;
          window.clearInterval(this.fade);
          this.fade = 0;
        }
      };
      // Audio fading must progress even when the browser stops painting frames.
      this.fade = window.setInterval(step, 40);
    }
    if (this.music) {
      if (!this.fade) this.music.volume = preferences.music / 100;
      if (this.hidden || preferences.music === 0) {
        this.music.pause();
        this.previous?.pause();
      } else if (this.music.paused) void this.music.play().catch(() => {});
    }
  }

  cue(cue: Cue) {
    if (this.hidden || !this.preferences.effects || !this.context || this.disposed) return;
    const now = performance.now();
    if (now - this.lastCue < 45) return;
    const buffer = this.buffers.get(cue);
    if (!buffer) return;
    this.lastCue = now;
    const source = this.context.createBufferSource();
    const gain = this.context.createGain();
    source.buffer = buffer;
    gain.gain.value = this.preferences.effects / 100;
    source.connect(gain).connect(this.context.destination);
    source.onended = () => { source.disconnect(); gain.disconnect(); };
    source.start();
  }

  visibility(scene: Scene) {
    this.hidden = document.hidden;
    this.update(scene, this.preferences);
  }

  dispose() {
    this.disposed = true;
    window.clearInterval(this.fade);
    this.music?.pause();
    this.previous?.pause();
    if (this.context) void this.context.close().catch(() => {});
  }
}

export function useGameAudio(scene: Scene, error: string) {
  const [mapIndex, setMapIndex] = useState(0);
  const [preferences, setPreferences] = useState(readPreferences);
  const audiblePreferences = useRef(preferences.music || preferences.effects ? preferences : defaults);
  const engine = useRef<GameSound | null>(null);
  const sceneRef = useRef(scene);
  sceneRef.current = scene;
  useEffect(() => {
    const sound = new GameSound(setMapIndex);
    engine.current = sound;
    sound.preferences = readPreferences();
    const unlock = () => sound.unlock(sceneRef.current);
    const click = (event: MouseEvent) => {
      const target = event.target instanceof Element ? event.target.closest('button, [role="button"], input[type="checkbox"], select, [data-sound]') : null;
      if (!target || target.matches(':disabled, [aria-disabled="true"]')) return;
      unlock();
      const text = target.textContent ?? '';
      sound.cue(/取消|返回|关闭/.test(text) ? 'cancel' : /确认|确定|开始|出征|执行/.test(text) ? 'confirm' : 'click');
    };
    const key = (event: KeyboardEvent) => {
      if (event.repeat || event.ctrlKey || event.metaKey || event.altKey) return;
      unlock();
      if (event.key === 'Escape') sound.cue('cancel');
    };
    const visibility = () => sound.visibility(sceneRef.current);
    const cue = (event: Event) => {
      unlock();
      sound.cue((event as CustomEvent<Cue>).detail);
    };
    document.addEventListener('pointerdown', unlock, { once: true });
    document.addEventListener('click', click, true);
    document.addEventListener('keydown', key);
    document.addEventListener('visibilitychange', visibility);
    document.addEventListener('sgby-audio-cue', cue);
    return () => {
      document.removeEventListener('pointerdown', unlock);
      document.removeEventListener('click', click, true);
      document.removeEventListener('keydown', key);
      document.removeEventListener('visibilitychange', visibility);
      document.removeEventListener('sgby-audio-cue', cue);
      sound.dispose();
      engine.current = null;
    };
  }, []);
  useEffect(() => {
    engine.current?.update(scene, preferences);
    try { localStorage.setItem('sgby.audio.v1', JSON.stringify(preferences)); } catch { /* Private browsing. */ }
  }, [scene, preferences]);
  useEffect(() => { if (error) engine.current?.cue('error'); }, [error]);
  const toggleMute = () => {
    if (preferences.music || preferences.effects) {
      audiblePreferences.current = preferences;
      setPreferences({ music: 0, effects: 0 });
    } else setPreferences(audiblePreferences.current);
  };
  const trackTitle = tracks[scene][scene === 'strategy' ? mapIndex : 0].title;
  const nextTrack = scene === 'strategy' ? () => engine.current?.nextTrack() : null;
  return { preferences, setPreferences, toggleMute, trackTitle, nextTrack };
}

export function AudioSettings({ audio }: { audio: ReturnType<typeof useGameAudio> }) {
  const { preferences, setPreferences, toggleMute, trackTitle, nextTrack } = audio;
  const muted = !preferences.music && !preferences.effects;
  return <section className="baye-audio-settings" aria-label="音乐与音效">
    <div className="baye-settings-heading"><h4>音乐与音效</h4><button className="baye-mute-button" aria-pressed={muted} onClick={toggleMute}>{muted ? '恢复声音' : '全部静音'}</button></div>
    <p className="baye-now-playing"><span aria-hidden="true">♫</span> {trackTitle}
      {nextTrack ? <button type="button" onClick={nextTrack}>下一首</button> : <span>随场景切换</span>}
    </p>
    <label className="baye-volume-row"><span><b>背景音乐</b><small>山河入曲，运筹帷幄</small></span><input aria-label="背景音乐音量" type="range" min="0" max="100" value={preferences.music} onChange={e => setPreferences(p => ({ ...p, music: Number(e.target.value) }))} /><output>{preferences.music}%</output></label>
    <label className="baye-volume-row"><span><b>操作音效</b><small>点击、确认与右键取消</small></span><input aria-label="点击音效音量" type="range" min="0" max="100" value={preferences.effects} onChange={e => setPreferences(p => ({ ...p, effects: Number(e.target.value) }))} /><output>{preferences.effects}%</output></label>
  </section>;
}
