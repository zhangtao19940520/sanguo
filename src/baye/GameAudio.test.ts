import { afterEach, expect, it, vi } from 'vitest';
import { GameSound } from './GameAudio';

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

it('rotates map tracks on fade, skip, end and return from battle', () => {
  vi.useFakeTimers({ toFake: ['performance', 'setInterval', 'clearInterval'] });
  vi.stubGlobal('window', globalThis);
  vi.stubGlobal('document', { hidden: false });
  const players: HTMLAudioElement[] = [];
  vi.stubGlobal('Audio', class {
    paused = true;
    duration = 80;
    currentTime = 0;
    constructor(public src: string) { players.push(this as unknown as HTMLAudioElement); }
    async play() { this.paused = false; }
    pause() { this.paused = true; }
  });
  const indices: number[] = [];
  const sound = new GameSound(index => indices.push(index));
  sound.unlock('menu');
  expect(players[0].loop).toBe(true);
  sound.unlock('strategy');
  const first = players[1];
  expect(first.loop).toBe(false);
  first.currentTime = 79.3;
  first.ontimeupdate!(new Event('timeupdate'));
  expect(first.onended).toBeNull();
  vi.advanceTimersByTime(1000);
  expect(first.paused).toBe(true);
  sound.nextTrack();
  players[3].onended!(new Event('ended'));
  sound.unlock('battle');
  expect(players[5].loop).toBe(true);
  sound.nextTrack();
  sound.unlock('strategy');
  sound.unlock('strategy');
  expect(indices).toEqual([0, 1, 2, 3, 0]);
  expect(players[6].src).toBe(first.src);
  sound.dispose();
  expect(players.every(p => p.paused)).toBe(true);
});
