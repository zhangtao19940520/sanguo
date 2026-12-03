export interface Resource { url: string; bytes: number; revision: string }
export interface LoadProgress {
  phase: 'checking' | 'loading' | 'ready';
  total: number; completed: number; loadedBytes: number; totalBytes: number;
  cached: number; downloaded: number; persistent: boolean;
}
export const RESOURCE_CACHE = 'sgby-resources-v1';

async function persistentCache(): Promise<Cache | null> {
  try {
    if (!('serviceWorker' in navigator) || !('caches' in window)) return null;
    await navigator.serviceWorker.register(`${import.meta.env.BASE_URL}resource-worker.js`);
    if (!navigator.serviceWorker.controller) {
      await new Promise<void>((resolve, reject) => {
        const changed = () => {
          if (!navigator.serviceWorker.controller) return;
          clearTimeout(timer);
          navigator.serviceWorker.removeEventListener('controllerchange', changed);
          resolve();
        };
        const timer = setTimeout(() => {
          navigator.serviceWorker.removeEventListener('controllerchange', changed);
          reject(new Error('Resource cache activation timed out'));
        }, 8000);
        navigator.serviceWorker.addEventListener('controllerchange', changed);
        changed();
      });
    }
    return await caches.open(RESOURCE_CACHE);
  } catch { return null; }
}

export async function loadResources(report: (progress: LoadProgress) => void) {
  const progress: LoadProgress = { phase: 'checking', total: 0, completed: 0, loadedBytes: 0, totalBytes: 0, cached: 0, downloaded: 0, persistent: false };
  const publish = () => report({ ...progress });
  publish();
  const response = await fetch(`${import.meta.env.BASE_URL}resource-manifest.json`, { cache: 'no-store', signal: AbortSignal.timeout(20000) });
  if (!response.ok) throw new Error('无法获取资源清单，请检查网络后重试。');
  const resources: Resource[] = await response.json();
  if (!Array.isArray(resources) || !resources.length || resources.some(r =>
    typeof r.url !== 'string' || new URL(r.url, location.href).origin !== location.origin ||
    !Number.isFinite(r.bytes) || r.bytes <= 0 || typeof r.revision !== 'string')) {
    throw new Error('资源清单异常，请刷新页面后重试。');
  }
  let cache = await persistentCache();
  progress.persistent = !!cache;
  progress.total = resources.length;
  progress.totalBytes = resources.reduce((sum, r) => sum + r.bytes, 0);
  publish();
  let cursor = 0;
  const failures: string[] = [];
  await Promise.all(Array.from({ length: Math.min(6, resources.length) }, async () => {
    while (cursor < resources.length) {
      const resource = resources[cursor++];
      let credited = 0;
      try {
        let hit: Response | undefined;
        try { hit = await cache?.match(resource.url); } catch { cache = null; progress.persistent = false; }
        if (hit?.headers.get('X-SGBY-Revision') === resource.revision) {
          progress.cached++;
          progress.loadedBytes += resource.bytes;
        } else {
          progress.phase = 'loading';
          publish();
          if (hit && cache) {
            try { await cache.delete(resource.url); }
            catch { cache = null; progress.persistent = false; }
          }
          // Bypass an old worker entry and refresh the normal HTTP cache as well.
          // This also warms the actual resource URL if persistent storage is denied.
          const fresh = await fetch(resource.url, {
            headers: { 'X-SGBY-Resource-Download': resource.revision },
            cache: 'reload', signal: AbortSignal.timeout(60000),
          });
          if (!fresh.ok || fresh.headers.get('Content-Type')?.includes('text/html')) throw new Error('Resource unavailable');
          const chunks: Uint8Array[] = [];
          const reader = fresh.body?.getReader();
          if (reader) {
            for (;;) {
              const { done, value } = await reader.read();
              if (done) break;
              chunks.push(value);
              const increment = Math.min(value.byteLength, resource.bytes - credited);
              credited += increment;
              progress.loadedBytes += increment;
              publish();
            }
          } else chunks.push(new Uint8Array(await fresh.arrayBuffer()));
          const blob = new Blob(chunks as BlobPart[]);
          if (blob.size !== resource.bytes) throw new Error('Incomplete resource');
          if (cache) {
            const headers = new Headers(fresh.headers);
            headers.delete('Content-Encoding');
            headers.set('Content-Length', String(blob.size));
            headers.set('X-SGBY-Revision', resource.revision);
            try { await cache.put(resource.url, new Response(blob, { headers })); }
            catch { cache = null; progress.persistent = false; }
          }
          progress.loadedBytes += resource.bytes - credited;
          progress.downloaded++;
        }
        progress.completed++;
      } catch {
        progress.loadedBytes -= credited;
        failures.push(resource.url);
      }
      publish();
    }
  }));
  if (failures.length) throw new Error(`${failures.length} 项资源未能下载完成，请检查网络后重试。已缓存的资源会保留。`);
  // Remove retired assets only after all current resources are safely available.
  if (cache) {
    const active = new Set(resources.map(r => new URL(r.url, location.href).href));
    try {
      for (const key of await cache.keys()) if (!active.has(key.url)) await cache.delete(key);
    } catch { /* Storage may be unavailable or evicted; the game can still run. */ }
  }
  progress.phase = 'ready';
  publish();
}
