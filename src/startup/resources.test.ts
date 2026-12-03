import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { loadResources, type LoadProgress, type Resource } from './resources';

const origin = 'https://game.test';
const resources: Resource[] = [
  { url: '/portraits/hero.jpg', bytes: 3, revision: 'portrait-v1' },
  { url: '/audio/menu.mp3', bytes: 5, revision: 'music-v1' },
];
let stored: Map<string, Response>;
let manifest: Resource[];
let fail: string;
let downloads: string[];
let cache: { match: ReturnType<typeof vi.fn>; put: ReturnType<typeof vi.fn>; keys: ReturnType<typeof vi.fn>; delete: ReturnType<typeof vi.fn> };

beforeEach(() => {
  stored = new Map(); manifest = resources.map(r => ({ ...r })); fail = ''; downloads = [];
  const absolute = (url: string) => new URL(url, origin).href;
  cache = {
    match: vi.fn(async (url: string) => stored.get(absolute(url))?.clone()),
    put: vi.fn(async (url: string, response: Response) => { stored.set(absolute(url), response); }),
    keys: vi.fn(async () => [...stored.keys()].map(url => new Request(url))),
    delete: vi.fn(async (key: Request | string) => stored.delete(typeof key === 'string' ? absolute(key) : key.url)),
  };
  vi.stubGlobal('location', { origin, href: `${origin}/` });
  vi.stubGlobal('window', { caches: {} });
  vi.stubGlobal('navigator', { serviceWorker: { register: vi.fn(async () => ({})), controller: {} } });
  vi.stubGlobal('caches', { open: vi.fn(async () => cache) });
  vi.stubGlobal('fetch', vi.fn(async (input: string | URL) => {
    const url = new URL(input, origin);
    if (url.pathname.endsWith('/resource-manifest.json')) return Response.json(manifest);
    downloads.push(url.pathname);
    if (url.pathname === fail) return new Response('', { status: 503 });
    const resource = manifest.find(r => r.url === url.pathname)!;
    return new Response(new Uint8Array(resource.bytes), { headers: { 'Content-Type': 'application/octet-stream' } });
  }));
});
afterEach(() => vi.unstubAllGlobals());

describe('startup resource preparation', () => {
  it('downloads once, reports byte progress, and reuses verified cache on reopening', async () => {
    const updates: LoadProgress[] = [];
    await loadResources(p => updates.push(p));
    expect(downloads).toHaveLength(2);
    expect(updates.at(-1)).toMatchObject({ phase: 'ready', completed: 2, loadedBytes: 8, totalBytes: 8, downloaded: 2, cached: 0 });
    downloads = [];
    await loadResources(p => updates.push(p));
    expect(downloads).toEqual([]);
    expect(updates.at(-1)).toMatchObject({ cached: 2, downloaded: 0, persistent: true });
  });

  it('only downloads changed files and removes retired assets', async () => {
    await loadResources(() => {});
    stored.set(`${origin}/portraits/retired.jpg`, new Response('old'));
    downloads = [];
    manifest[0].revision = 'portrait-v2';
    await loadResources(() => {});
    expect(downloads).toEqual(['/portraits/hero.jpg']);
    expect(stored.has(`${origin}/portraits/retired.jpg`)).toBe(false);
    expect(stored.get(`${origin}/portraits/hero.jpg`)?.headers.get('X-SGBY-Revision')).toBe('portrait-v2');
  });

  it('retains successful downloads on failure, then retries only missing resources', async () => {
    fail = '/audio/menu.mp3';
    await expect(loadResources(() => {})).rejects.toThrow('1 项资源');
    expect(stored.size).toBe(1);
    downloads = []; fail = '';
    await loadResources(() => {});
    expect(downloads).toEqual(['/audio/menu.mp3']);
  });

  it('continues when persistent storage is unavailable', async () => {
    cache.put.mockRejectedValue(new Error('QuotaExceededError'));
    let result: LoadProgress | undefined;
    await loadResources(p => { result = p; });
    expect(result).toMatchObject({ phase: 'ready', persistent: false, completed: 2 });
  });

  it('rejects incomplete responses without recording them as cached', async () => {
    const fetchMock = vi.mocked(fetch);
    const implementation = fetchMock.getMockImplementation()!;
    fetchMock.mockImplementation(async (...args) => new Headers(args[1]?.headers).has('X-SGBY-Resource-Download')
      ? new Response('x') : implementation(...args));
    await expect(loadResources(() => {})).rejects.toThrow('2 项资源');
    expect(stored.size).toBe(0);
  });
});
