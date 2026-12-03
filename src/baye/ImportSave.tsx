import { useRef, useState } from 'react';
import { load, MAX_SAVE_BYTES, parseSave, save } from './save';
import { ruler } from './data';
import type { Game } from './types';

export function ImportSave({ slot, confirm, notify, onImported }: {
  slot: number;
  confirm: (request: { text: string; run: () => void }) => void;
  notify: (text: string) => void;
  onImported: (game: Game) => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  return <>
    <input ref={input} type="file" accept=".json,application/json" hidden
      aria-label={`选择导入手动存档 ${slot} 的文件`}
      onChange={async e => {
        const file = e.target.files?.[0];
        e.target.value = '';
        if (!file) return;
        setBusy(true);
        try {
          if (file.size > MAX_SAVE_BYTES) throw new Error('存档文件过大，请选择 5 MB 以内的文件');
          const game = parseSave(await file.text());
          confirm({
            text: `将「${ruler(game, game.playerForceId)?.name ?? '未知君主'} · ${game.year}年${game.month}月」导入手动档位${slot}？${load(slot) ? '该档位已有存档，将被覆盖。' : ''}`,
            run: () => {
              const error = save(game, slot);
              if (error) { notify(error); return; }
              onImported(game);
            },
          });
        } catch (error) {
          notify(error instanceof Error ? error.message : '读取文件失败，请重试');
        } finally { setBusy(false); }
      }} />
    <button disabled={busy} aria-label={`导入手动存档 ${slot}`} onClick={() => input.current?.click()}>
      {busy ? '读取中…' : '导入存档'}
    </button>
  </>;
}
