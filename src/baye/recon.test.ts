import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { createElement } from 'react';
import { newGame, here } from './data';
import { applyCommand, cost } from './strategy';
import { CommandPanel } from './CommandPanel';

function fixture() {
  const state = newGame('1', 1, 42);
  const city = state.cities.find((c) => c.forceId === 1)!;
  const officer = here(state, city, true)[0];
  city.money = 1000;
  const neighbor = state.cities[city.neighbors[0]];
  neighbor.forceId = 2;
  const distant = state.cities.find((c) => c.id !== city.id && !city.neighbors.includes(c.id))!;
  distant.forceId = 2;
  const command = { kind: 'recon' as const, cityId: city.id, officerId: officer.id, targetId: neighbor.id };
  return { state, city, officer, neighbor, distant, command };
}

describe('侦察邻城', () => {
  it('允许敌方及空白邻城，并保留原有消耗', () => {
    const { state, city, officer, neighbor, command } = fixture();
    for (const forceId of [2, null]) {
      neighbor.forceId = forceId;
      const result = applyCommand(state, command);
      expect(result.error).toBeNull();
      expect(result.state.cities[city.id].money).toBe(city.money - cost('recon').money);
      expect(result.state.officers.find((o) => o.id === officer.id)?.thew).toBe(officer.thew - cost('recon').thew);
    }
  });

  it('拒绝非邻城且不扣资源，也不能侦察己方邻城', () => {
    const { state, city, neighbor, distant, command } = fixture();
    const result = applyCommand(state, { ...command, targetId: distant.id });
    expect(result.error).toBe('只能侦察相邻非己方城');
    expect(result.state.cities[city.id].money).toBe(city.money);
    neighbor.forceId = 1;
    expect(applyCommand(state, command).error).toBe('无需侦察己方城');
  });

  it.each(['recon', 'battle', 'move'] as const)('%s 直接列出合法邻城，无目标时禁用确认', (kind) => {
    const { state, city } = fixture();
    const render = () => renderToStaticMarkup(createElement(CommandPanel, {
      state, cityId: city.id, kind,
      onClose: () => {}, onSubmit: () => {}, onSubmitMany: () => {},
    }));
    const html = render();
    expect(html).not.toContain('<select');
    const options = [...html.matchAll(new RegExp(`<input\\b[^>]*name="${kind}-target"[^>]*>`, 'g'))].map(([input]) =>
      Number(input.match(/value="(\d+)"/)![1]),
    );
    for (const c of state.cities) {
      expect(options.includes(c.id)).toBe(
        city.neighbors.includes(c.id) && (kind === 'move'
          ? c.forceId === null || c.forceId === state.playerForceId
          : c.forceId !== state.playerForceId),
      );
    }
    for (const id of city.neighbors) state.cities[id].forceId = kind === 'move' ? 2 : 1;
    const empty = render();
    expect(empty).toContain(`本城没有可${kind === 'move' ? '移动' : kind === 'battle' ? '进攻' : '侦察'}的邻城`);
    expect(empty).toContain('type="submit" disabled=""');
  });
});
