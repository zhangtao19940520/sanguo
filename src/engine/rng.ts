export function rand(state: { rngState: number }): number {
  let s = (state.rngState + 0x6d2b79f5) | 0;
  state.rngState = s;
  let t = Math.imul(s ^ (s >>> 15), 1 | s);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

export function randInt(state: { rngState: number }, min: number, max: number): number {
  return min + Math.floor(rand(state) * (max - min + 1));
}

export function pick<T>(state: { rngState: number }, arr: T[]): T {
  return arr[randInt(state, 0, arr.length - 1)];
}

export function chance(state: { rngState: number }, p: number): boolean {
  return rand(state) < p;
}
