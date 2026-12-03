import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import type { Plugin } from 'vite';

// Derived from file contents so replacing a portrait at the same URL invalidates it.
export function resourceManifest(): Plugin {
  let root = '';
  let base = '/';
  const entry = (url: string, bytes: Uint8Array) => ({
    url, bytes: bytes.byteLength,
    revision: createHash('sha256').update(bytes).digest('hex'),
  });
  const publicEntries = () => {
    const entries: ReturnType<typeof entry>[] = [];
    const walk = (dir: string) => {
      for (const file of readdirSync(resolve(root, 'public', dir), { withFileTypes: true })) {
        const path = `${dir}/${file.name}`;
        if (file.isDirectory()) walk(path);
        else if (/\.(jpg|jpeg|png|webp|svg|mp3|ogg|wav|woff2|json)$/i.test(path)) {
          entries.push(entry(`${base}${path.split('/').map(encodeURIComponent).join('/')}`, readFileSync(resolve(root, 'public', path))));
        }
      }
    };
    for (const dir of ['portraits', 'audio', 'battle', 'maps', 'fonts', 'pixel']) walk(dir);
    return entries;
  };
  return {
    name: 'game-resource-manifest',
    configResolved(config) { root = config.root; base = config.base; },
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        if (req.url?.split('?')[0] !== `${base}resource-manifest.json`) return next();
        const entries = publicEntries();
        for (const file of ['world-atlas-mist-v2.png', 'citadel-small-v2.png', 'citadel-medium-v2.png', 'citadel-large-v2.png', 'sidebar-ink-landscape.png', 'menu-stone-logo-v2.png', 'menu-battlefield-horizon.png', 'bronze-fret-frame-v2.png', 'battle-ink-ground-v1.png', 'battle-ink-scenery-v1.png', 'battle-ink-forest-v1.png']) {
          const path = `src/baye/assets/${file}`;
          entries.push(entry(`${base}${path}`, readFileSync(resolve(root, path))));
        }
        res.setHeader('Content-Type', 'application/json');
        res.setHeader('Cache-Control', 'no-store');
        res.end(JSON.stringify(entries));
      });
    },
    generateBundle(_, bundle) {
      const entries = publicEntries();
      for (const asset of Object.values(bundle)) {
        if (asset.type === 'asset' && /\.(webp|png|jpg|svg|woff2)$/.test(asset.fileName)) {
          entries.push(entry(`${base}${asset.fileName}`, typeof asset.source === 'string' ? Buffer.from(asset.source) : asset.source));
        }
      }
      this.emitFile({ type: 'asset', fileName: 'resource-manifest.json', source: JSON.stringify(entries) });
    },
  };
}
