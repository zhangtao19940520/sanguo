import type { GameState } from './types';

export const SAVE_VERSION = 1;
export const SAVE_KEY = 'sgby-save-v1';
export const SLOT_COUNT = 4; // 档位 0 = 自动存档，1-3 = 手动档

const slotKey = (slot: number) => (slot === 0 ? SAVE_KEY : `${SAVE_KEY}-slot${slot}`);

interface StorageLike {
  getItem(k: string): string | null;
  setItem(k: string, v: string): void;
  removeItem(k: string): void;
}

function store(custom?: StorageLike): StorageLike | undefined {
  return custom ?? (globalThis as { localStorage?: StorageLike }).localStorage;
}

function write(key: string, state: GameState, custom?: StorageLike): void {
  try {
    store(custom)?.setItem(key, JSON.stringify({ version: SAVE_VERSION, state }));
  } catch {
    // 存储不可用或已满时静默失败，游戏继续
  }
}

function read(key: string, custom?: StorageLike): GameState | null {
  try {
    const raw = store(custom)?.getItem(key);
    if (!raw) return null;
    const data = JSON.parse(raw) as { version: number; state: GameState };
    if (data.version !== SAVE_VERSION) return null;
    return data.state;
  } catch {
    return null;
  }
}

/* 自动存档（档位 0）：回合结束自动写入，菜单"继续游戏"读取此档 */
export function saveGame(state: GameState, custom?: StorageLike): void {
  write(SAVE_KEY, state, custom);
}

export function loadGame(custom?: StorageLike): GameState | null {
  return read(SAVE_KEY, custom);
}

export function hasSave(custom?: StorageLike): boolean {
  return loadGame(custom) !== null;
}

export function clearSave(custom?: StorageLike): void {
  try {
    store(custom)?.removeItem(SAVE_KEY);
  } catch {
    // 同上
  }
}

/* 多档位：手动存/读/删（档位 0 即自动档） */
export function saveToSlot(slot: number, state: GameState, custom?: StorageLike): void {
  write(slotKey(slot), state, custom);
}

export function loadSlot(slot: number, custom?: StorageLike): GameState | null {
  return read(slotKey(slot), custom);
}

export function clearSlotSave(slot: number, custom?: StorageLike): void {
  try {
    store(custom)?.removeItem(slotKey(slot));
  } catch {
    // 同上
  }
}

/* 档位摘要（列表展示用） */
export interface SlotMeta {
  force: string;
  year: number;
  month: number;
  cities: number;
  officers: number;
}

export function slotMeta(slot: number, custom?: StorageLike): SlotMeta | null {
  try {
    const raw = store(custom)?.getItem(slotKey(slot));
    if (!raw) return null;
    const data = JSON.parse(raw) as { version: number; state: GameState };
    if (data.version !== SAVE_VERSION) return null;
    const s = data.state;
    return {
      force: s.forces[s.playerForceId]?.name ?? '',
      year: s.year,
      month: s.month,
      cities: s.cities.filter((c) => c.forceId === s.playerForceId).length,
      officers: s.officers.filter((o) => o.status === 'active' && o.forceId === s.playerForceId).length,
    };
  } catch {
    return null;
  }
}
