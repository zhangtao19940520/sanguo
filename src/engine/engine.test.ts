import { describe, expect, it } from 'vitest';
import {
  newGame,
  endTurn,
  applyCommand,
  execCommand,
  forceAlive,
  saveGame,
  loadGame,
  clearSave,
  saveToSlot,
  loadSlot,
  clearSlotSave,
  slotMeta,
  counterMultiplier,
  dominantUnitType,
  inferUnitType,
  avgCounterMultiplier,
  COMMAND_RATE,
} from './index';
import { scenario194 } from '../data/scenario194';
import type { GameState } from './types';

const fresh = (): GameState => newGame(scenario194, '曹操', 42);

/* 强攻阵容：陈留统率前 5 各配部曲 12000（Σ=城兵 60000），攻方全骑兵、濮阳守军全步兵（克制加成保必胜） */
const stageMarch = (s: GameState): { from: number; ids: number[]; puyang: number } => {
  const from = cityId(s, '陈留');
  const puyang = cityId(s, '濮阳');
  s.cities[from].troops = 60000;
  s.cities[from].food = 60000;
  const picks = s.officers
    .filter((o) => o.status === 'active' && o.forceId === s.playerForceId && o.cityId === from)
    .sort((a, b) => b.leadership - a.leadership)
    .slice(0, 5);
  for (const o of picks) {
    o.troops = 12000;
    o.unitType = 'cavalry';
  }
  for (const o of s.officers) if (o.cityId === puyang) o.unitType = 'infantry';
  return { from, ids: picks.map((o) => o.id), puyang };
};

function officerId(s: GameState, name: string): number {
  return s.officers.find((o) => o.name === name)!.id;
}
function cityId(s: GameState, name: string): number {
  return s.cities.find((c) => c.name === name)!.id;
}

describe('newGame', () => {
  it('装载剧本且无校验错误', () => {
    const s = fresh();
    expect(s.year).toBe(194);
    expect(s.cities).toHaveLength(40);
    expect(s.forces).toHaveLength(13);
    const caoCao = s.officers[officerId(s, '曹操')];
    expect(caoCao.forceId).toBe(s.playerForceId);
  });
});

describe('develop', () => {
  it('提升数值、扣金钱、占行动', () => {
    let s = fresh();
    const cid = cityId(s, '许昌');
    const oid = officerId(s, '荀彧');
    const before = { agri: s.cities[cid].agriculture, gold: s.cities[cid].gold };
    const { state, error } = applyCommand(s, { type: 'develop', cityId: cid, officerId: oid, stat: 'agriculture' });
    expect(error).toBeNull();
    s = state;
    expect(s.cities[cid].agriculture).toBeGreaterThan(before.agri);
    expect(s.cities[cid].gold).toBeLessThan(before.gold);
    expect(s.officers[oid].acted).toBe(true);
    const again = applyCommand(s, { type: 'develop', cityId: cid, officerId: oid, stat: 'agriculture' });
    expect(again.error).toContain('已行动');
    expect(again.state).toBe(s);
  });
});

describe('recruit', () => {
  it('增兵扣金，越界拒绝', () => {
    let s = fresh();
    const cid = cityId(s, '许昌');
    const oid = officerId(s, '曹操');
    const before = s.cities[cid].troops;
    const { state, error } = applyCommand(s, { type: 'recruit', cityId: cid, officerId: oid, count: 1000 });
    expect(error).toBeNull();
    s = state;
    expect(s.cities[cid].troops).toBe(before + 1000);
    // 越界数量在陈留校验（许昌本月已征，月限判断在数量之前）
    const invalid = applyCommand(s, { type: 'recruit', cityId: cityId(s, '陈留'), officerId: officerId(s, '夏侯惇'), count: 10 });
    expect(invalid.error).toContain('数量');
  });
});

describe('march 空城', () => {
  it('出征相邻空城直接占领', () => {
    let s = fresh();
    const from = cityId(s, '许昌');
    const oid = officerId(s, '曹操');
    s.officers[oid].troops = 5000; // 分配部曲后出征，即带 5000
    const { state, error } = applyCommand(s, {
      type: 'march',
      officerIds: [oid],
      fromCityId: from,
      toCityId: cityId(s, '汝南'),
    });
    expect(error).toBeNull();
    s = state;
    expect(s.cities[cityId(s, '汝南')].forceId).toBe(s.playerForceId);
    expect(s.cities[cityId(s, '汝南')].troops).toBe(5000);
  });
});

describe('战斗', () => {
  it('压倒性兵力攻城必胜且产出城破战报', () => {
    let s = fresh();
    const { from, ids } = stageMarch(s);
    const { state, error } = applyCommand(s, {
      type: 'march',
      officerIds: ids,
      fromCityId: from,
      toCityId: cityId(s, '濮阳'),
    });
    expect(error).toBeNull();
    s = state;
    expect(s.cities[cityId(s, '濮阳')].forceId).toBe(s.playerForceId);
    expect(s.logs.some((l) => l.kind === 'battle' && l.text.includes('城破'))).toBe(true);
  });
});

describe('回合结算', () => {
  it('七月征税、十月收粮、月份推进', () => {
    let s = fresh();
    const cid = cityId(s, '许昌');
    s.month = 7;
    const gold = s.cities[cid].gold;
    s = endTurn(s);
    expect(s.month).toBe(8);
    expect(s.cities[cid].gold).toBe(gold + s.cities[cid].commerce * 2);
    s.month = 10;
    const food = s.cities[cid].food;
    s = endTurn(s);
    expect(s.month).toBe(11);
    expect(s.cities[cid].food).toBeGreaterThan(food);
  });

  it('AI 会行动且空城被逐步吞并', () => {
    let s = fresh();
    for (let i = 0; i < 60; i++) s = endTurn(s, true);
    const owned = s.cities.filter((c) => c.forceId !== null).length;
    expect(owned).toBeGreaterThan(26);
    expect(s.officers.some((o) => o.acted === false)).toBe(true);
  });
});

describe('势力灭亡与胜负', () => {
  it('玩家失去全部城池判负', () => {
    let s = fresh();
    for (const c of s.cities) if (c.forceId === s.playerForceId) c.forceId = null;
    s = endTurn(s);
    expect(s.over).toBe('lose');
    expect(forceAlive(s, s.playerForceId)).toBe(false);
  });
});

describe('指令战报', () => {
  it('玩家操作写日志，AI 操作不写', () => {
    let s = fresh();
    const cid = cityId(s, '许昌');
    const before = s.logs.length;
    let r = applyCommand(s, { type: 'develop', cityId: cid, officerId: officerId(s, '荀彧'), stat: 'agriculture' });
    s = r.state;
    expect(s.logs.length).toBe(before + 1);
    expect(s.logs[s.logs.length - 1].text).toContain('开垦农业');
    // 同一操作由 AI 势力执行：不产生日志
    const aiState = structuredClone(s);
    const liubei = aiState.officers.find((o) => o.name === '刘备')!;
    const xiaopei = aiState.cities.find((c) => c.name === '小沛')!;
    const logsBefore = aiState.logs.length;
    const err = execCommand(aiState, { type: 'develop', cityId: xiaopei.id, officerId: liubei.id, stat: 'agriculture' }, liubei.forceId!);
    expect(err).toBeNull();
    expect(aiState.logs.length).toBe(logsBefore);
  });
});

describe('搜索反馈', () => {
  it('每次搜索都有明确反馈，金粮收获与空手而归都有提示', () => {
    let lootRuns = 0;
    let noneRuns = 0;
    for (let i = 0; i < 40; i++) {
      const s = fresh();
      s.rngState = 5000 + i;
      // 许昌：有隐居武将，测人才 + 收获
      const cid = cityId(s, '许昌');
      const gold0 = s.cities[cid].gold;
      const food0 = s.cities[cid].food;
      const before = s.logs.length;
      const err = execCommand(s, { type: 'search', cityId: cid, officerId: officerId(s, '荀彧') }, s.playerForceId);
      expect(err).toBeNull();
      const added = s.logs.slice(before);
      expect(added.length).toBeGreaterThan(0); // 人才播报与玩家反馈至少一条
      const gotLoot = s.cities[cid].gold > gold0 || s.cities[cid].food > food0;
      const saidLoot = added.some((l) => l.text.includes('得金') || l.text.includes('余粮'));
      expect(gotLoot).toBe(saidLoot); // 拿到奖励必有提示，没拿必无奖励提示
      if (gotLoot) lootRuns++;
      // 陈留：无隐居武将，测空手而归提示（同一 seed 两条独立判定链）
      const cid2 = cityId(s, '陈留');
      const before2 = s.logs.length;
      const gold1 = s.cities[cid2].gold;
      const food1 = s.cities[cid2].food;
      const err2 = execCommand(s, { type: 'search', cityId: cid2, officerId: officerId(s, '夏侯惇') }, s.playerForceId);
      expect(err2).toBeNull();
      const added2 = s.logs.slice(before2);
      expect(added2.length).toBeGreaterThan(0);
      const empty2 = s.cities[cid2].gold === gold1 && s.cities[cid2].food === food1;
      if (empty2) {
        expect(added2.some((l) => l.text.includes('未搜索到任何收获'))).toBe(true);
        noneRuns++;
      }
    }
    expect(lootRuns).toBeGreaterThan(3); // 智力94 → 收获率≈44%，40 次期望 ~17 次
    expect(noneRuns).toBeGreaterThan(5); // 陈留空手率 ≈ 1-0.44 = 56%，40 次期望 ~22 次
  });
});

describe('俘虏处置', () => {
  const stageCaptive = (s: GameState, name: string, city: string) => {
    const o = s.officers[officerId(s, name)];
    o.status = 'captive';
    o.forceId = s.playerForceId;
    o.cityId = cityId(s, city);
    o.loyalty = 40;
  };

  it('释放：俘虏归为在野，执行者消耗行动', () => {
    let s = fresh();
    stageCaptive(s, '吕布', '许昌');
    const r = applyCommand(s, { type: 'release', officerId: officerId(s, '荀彧'), targetId: officerId(s, '吕布') });
    expect(r.error).toBeNull();
    s = r.state;
    const lv = s.officers[officerId(s, '吕布')];
    expect(lv.status).toBe('free');
    expect(lv.forceId).toBeNull();
    expect(s.officers[officerId(s, '荀彧')].acted).toBe(true);
    expect(s.logs[s.logs.length - 1].text).toContain('释放');
  });

  it('处斩：目标死亡，己方其余在任武将忠诚 -2', () => {
    let s = fresh();
    stageCaptive(s, '吕布', '许昌');
    const r = applyCommand(s, { type: 'execute', officerId: officerId(s, '荀彧'), targetId: officerId(s, '吕布') });
    expect(r.error).toBeNull();
    s = r.state;
    expect(s.officers[officerId(s, '吕布')].status).toBe('dead');
    const others = s.officers.filter(
      (o) => o.status === 'active' && o.forceId === s.playerForceId && o.id !== officerId(s, '荀彧'),
    );
    expect(others.every((o) => o.loyalty === 73)).toBe(true);
  });

  it('破城接管牢狱：城中俘虏移交新主', () => {
    let s = fresh();
    // 模拟"原武将失守被俘"：曹洪为吕布势力俘虏，关押在濮阳
    const puyang = cityId(s, '濮阳');
    const hong = s.officers[officerId(s, '曹洪')];
    hong.status = 'captive';
    hong.forceId = s.officers[officerId(s, '吕布')].forceId;
    hong.cityId = puyang;
    const { from, ids } = stageMarch(s);
    const r = applyCommand(s, {
      type: 'march',
      officerIds: ids,
      fromCityId: from,
      toCityId: puyang,
    });
    expect(r.error).toBeNull();
    s = r.state;
    expect(s.cities[puyang].forceId).toBe(s.playerForceId);
    const after = s.officers[officerId(s, '曹洪')];
    expect(after.status).toBe('captive');
    expect(after.forceId).toBe(s.playerForceId);
    expect(s.logs.some((l) => l.text.includes('接管'))).toBe(true);
  });

  it('在任君主不可登用', () => {
    const s = fresh();
    const lv = s.officers[officerId(s, '吕布')];
    lv.status = 'free';
    lv.forceId = null;
    const err = execCommand(s, { type: 'employ', officerId: officerId(s, '荀彧'), targetId: lv.id }, s.playerForceId);
    expect(err).toBe('在任君主不可登用');
  });

  it('低忠诚俘虏会脱走流亡', () => {
    let escapes = 0;
    for (let i = 0; i < 24; i++) {
      const s = fresh();
      s.rngState = 9000 + i;
      const c = s.officers[officerId(s, '吕布')];
      c.status = 'captive';
      c.forceId = s.playerForceId;
      c.cityId = cityId(s, '许昌');
      c.loyalty = 14;
      const s2 = endTurn(s, true);
      if (s2.logs.some((l) => l.text.includes('脱走'))) escapes++;
    }
    expect(escapes).toBeGreaterThan(0);
  });
});

describe('征兵新规', () => {
  it('每城每月限一次，次月重置', () => {
    let s = fresh();
    const cid = cityId(s, '许昌');
    let r = applyCommand(s, { type: 'recruit', cityId: cid, officerId: officerId(s, '曹操'), count: 1000 });
    expect(r.error).toBeNull();
    s = r.state;
    expect(s.cities[cid].recruited).toBe(true);
    const again = applyCommand(s, { type: 'recruit', cityId: cid, officerId: officerId(s, '荀彧'), count: 1000 });
    expect(again.error).toBe('本月该城已征兵');
    s = endTurn(s);
    expect(s.cities[cid].recruited).toBe(false);
    const next = applyCommand(s, { type: 'recruit', cityId: cid, officerId: officerId(s, '荀彧'), count: 1000 });
    expect(next.error).toBeNull();
  });

  it('数量随魅力浮动：500 保底，满魅 5000 封顶', () => {
    const s = fresh();
    const cid = cityId(s, '许昌');
    // 曹操魅力 96 → 上限 4820
    const over = applyCommand(s, { type: 'recruit', cityId: cid, officerId: officerId(s, '曹操'), count: 5000 });
    expect(over.error).toContain('4820');
    const under = applyCommand(s, { type: 'recruit', cityId: cid, officerId: officerId(s, '曹操'), count: 400 });
    expect(under.error).toContain('500');
    // 满魅：上限恰为 5000
    const s2 = fresh();
    s2.officers[officerId(s2, '曹操')].charm = 100;
    const top = applyCommand(s2, { type: 'recruit', cityId: cityId(s2, '许昌'), officerId: officerId(s2, '曹操'), count: 5000 });
    expect(top.error).toBeNull();
  });

  it('城池兵力上限 10 万', () => {
    const s = fresh();
    const cid = cityId(s, '许昌');
    s.cities[cid].troops = 98000;
    const over = applyCommand(s, { type: 'recruit', cityId: cid, officerId: officerId(s, '曹操'), count: 3000 });
    expect(over.error).toBe('超出城池兵力上限');
    s.cities[cid].troops = 97000;
    const ok = applyCommand(s, { type: 'recruit', cityId: cid, officerId: officerId(s, '曹操'), count: 3000 });
    expect(ok.error).toBeNull();
    expect(ok.state.cities[cid].troops).toBe(100000);
  });
});

describe('战死与继承（R6）', () => {
  it('常规战斗中参战武将存在战死', () => {
    let deaths = 0;
    for (let i = 0; i < 400; i++) {
      const s = fresh();
      s.rngState = 20000 + i;
      const { from, ids } = stageMarch(s);
      const r = applyCommand(s, {
        type: 'march',
        officerIds: ids,
        fromCityId: from,
        toCityId: cityId(s, '濮阳'),
      });
      deaths += r.state.officers.filter((o) => o.status === 'dead').length;
    }
    expect(deaths).toBeGreaterThan(0);
  });

  it('败方君主阵亡触发继承，君主之位易人', () => {
    for (let i = 0; i < 400; i++) {
      const s = fresh();
      s.rngState = 30000 + i;
      const from = cityId(s, '陈留');
      s.cities[from].troops = 2000;
      s.cities[from].food = 60000;
      // 曹操在许昌，先移镇陈留，再亲征弱兵必败：败方君主 5% 阵亡
      s.officers[officerId(s, '曹操')].cityId = from;
      const r = applyCommand(s, {
        type: 'march',
        officerIds: [officerId(s, '曹操')],
        fromCityId: from,
        toCityId: cityId(s, '濮阳'),
      });
      const s2 = r.state;
      const caocao = s2.officers[officerId(s2, '曹操')];
      if (caocao.status === 'dead') {
        expect(s2.logs.some((l) => l.text.includes('继任') || l.text.includes('瓦解'))).toBe(true);
        expect(s2.forces[s2.playerForceId].rulerId).not.toBe(caocao.id);
        return;
      }
    }
    throw new Error('400 场败仗中君主从未阵亡，概率异常');
  });

  it('战死的攻方武将不被占领移入城中', () => {
    // 0.1% 战死率下属攻方诸将，扫足够多的种子直到出现一次攻方战死（确定性）
    for (let i = 0; i < 3000; i++) {
      const s = fresh();
      s.rngState = 40000 + i;
      const { from, ids } = stageMarch(s);
      const r = applyCommand(s, {
        type: 'march',
        officerIds: ids,
        fromCityId: from,
        toCityId: cityId(s, '濮阳'),
      });
      const s2 = r.state;
      const dead = s2.officers.filter((o) => o.status === 'dead' && ids.includes(o.id));
      if (dead.length > 0) {
        const puyang = cityId(s2, '濮阳');
        if (s2.cities[puyang].forceId === s2.playerForceId) {
          for (const d of dead) expect(d.cityId).not.toBe(puyang);
        }
        return;
      }
    }
    throw new Error('3000 场战斗中攻方无战死，概率异常');
  });
});

import { officersDebut } from '../data/officersDebut';

describe('RO11 数据导入', () => {
  it('剧本五维与生卒年已按能力表校准，登场表 30 人', () => {
    const sc = scenario194;
    const zhuge = sc.officers.find((o) => o.name === '诸葛亮')!;
    expect(zhuge.war).toBe(38); // RO11 诸葛亮武力 38（原手调 60）
    expect(zhuge.charm).toBe(92);
    const guanyu = sc.officers.find((o) => o.name === '关羽')!;
    expect(guanyu.war).toBe(97);
    const caocao = sc.officers.find((o) => o.name === '曹操')!;
    expect(caocao.deathYear).toBe(220);
    expect(officersDebut.length).toBe(30);
    expect(officersDebut.find((d) => d.name === '孙权')!.year).toBe(196);
    expect(officersDebut.find((d) => d.name === '羊祜')!.year).toBe(240);
    expect(officersDebut.every((d) => scenario194.cities.some((c) => c.name === d.city))).toBe(true);
  });
});

describe('人才登场', () => {
  it('史实武将按年份以隐居状态登场', () => {
    const s = fresh();
    s.year = 216; // RO11 邓艾登场年 216
    s.month = 1;
    const s2 = endTurn(s);
    const deng = s2.officers.find((o) => o.name === '邓艾');
    expect(deng).toBeDefined();
    expect(deng!.status).toBe('hidden');
    expect(s2.cities[deng!.cityId].name).toBe('宛');
    expect(s2.logs.some((l) => l.text.includes('听闻邓艾'))).toBe(true);
  });

  it('人才总量低于阈值时年初随机补充在野武将', () => {
    const s = fresh();
    // 人为折损一半武将，使在编+在野跌破阈值；年份取 194（早于一切登场年 195+），避免与史实登场混淆
    s.officers.forEach((o, i) => {
      if (i % 2 === 0 && o.status !== 'hidden') o.status = 'dead';
    });
    s.year = 194;
    s.month = 1;
    const before = s.officers.length;
    const s2 = endTurn(s);
    expect(s2.officers.length).toBeGreaterThan(before);
    const added = s2.officers.slice(before);
    expect(added.length).toBeGreaterThanOrEqual(1);
    expect(added.every((o) => o.status === 'free')).toBe(true);
    expect(added.every((o) => s2.officers.filter((x) => x.name === o.name).length === 1)).toBe(true);
  });
});

describe('兵种克制（GDD §2A）', () => {
  it('克制三角：克制 ×1.3、被克 ×0.8', () => {
    expect(counterMultiplier('infantry', 'archer', false)).toBe(1.3);
    expect(counterMultiplier('archer', 'cavalry', false)).toBe(1.3);
    expect(counterMultiplier('cavalry', 'infantry', false)).toBe(1.3);
    expect(counterMultiplier('archer', 'infantry', false)).toBe(0.8);
    expect(counterMultiplier('cavalry', 'archer', false)).toBe(0.8);
    expect(counterMultiplier('infantry', 'cavalry', false)).toBe(0.8);
    expect(counterMultiplier('infantry', 'infantry', false)).toBe(1);
  });

  it('水兵仅在水城战场 ×1.4，对水兵无效', () => {
    expect(counterMultiplier('navy', 'infantry', true)).toBe(1.4);
    expect(counterMultiplier('navy', 'cavalry', true)).toBe(1.4);
    expect(counterMultiplier('navy', 'infantry', false)).toBe(1);
    expect(counterMultiplier('navy', 'navy', true)).toBe(1);
    expect(counterMultiplier('infantry', 'navy', true)).toBe(1);
  });

  it('主兵种判定：多数派优先，平票按 步>弓>骑>水，空阵步兵', () => {
    expect(dominantUnitType([{ unitType: 'cavalry' }, { unitType: 'cavalry' }, { unitType: 'archer' }])).toBe('cavalry');
    expect(dominantUnitType([{ unitType: 'cavalry' }, { unitType: 'archer' }])).toBe('archer'); // 平票 弓>骑
    expect(dominantUnitType([{ unitType: 'navy' }, { unitType: 'cavalry' }])).toBe('cavalry'); // 平票 骑>水
    expect(dominantUnitType([])).toBe('infantry');
  });

  it('兵种归属：RO11 查表优先，表外按五维启发式', () => {
    expect(inferUnitType({ name: '吕布', war: 100, intelligence: 26, politics: 13 })).toBe('cavalry');
    expect(inferUnitType({ name: '甘宁', war: 94, intelligence: 32, politics: 18 })).toBe('navy');
    expect(inferUnitType({ name: '曹安民', war: 40, intelligence: 40, politics: 40 })).toBe('infantry');
    expect(inferUnitType({ name: '某小将', war: 90, intelligence: 50, politics: 50 })).toBe('cavalry');
    expect(inferUnitType({ name: '某谋士', war: 50, intelligence: 90, politics: 50 })).toBe('archer');
  });

  it('混编取均值：2步1骑 vs 纯弓 = (1.3+1.3+0.8)/3', () => {
    const mul = avgCounterMultiplier(
      [{ unitType: 'infantry' }, { unitType: 'infantry' }, { unitType: 'cavalry' }],
      'archer',
      false,
    );
    expect(mul).toBeCloseTo((1.3 + 1.3 + 0.8) / 3, 5);
  });

  it('实战：骑兵克制步兵，同种子伏兵更伤（同种子确定对比）', () => {
    const base = fresh();
    const { from, ids } = stageMarch(base);
    const puyang = cityId(base, '濮阳');
    const setup = (s: GameState) => {
      // 攻方全骑兵 vs 守方全步兵
      for (const id of ids) s.officers[id].unitType = 'cavalry';
      for (const o of s.officers) if (o.cityId === puyang) o.unitType = 'infantry';
    };
    const countered = structuredClone(base);
    setup(countered);
    countered.rngState = 42;
    const plain = structuredClone(base);
    setup(plain);
    for (const id of ids) plain.officers[id].unitType = 'infantry';
    plain.rngState = 42;
    const run = (s: GameState) =>
      applyCommand(s, {
        type: 'march',
        officerIds: ids,
        fromCityId: from,
        toCityId: puyang,
      });
    const r1 = run(countered);
    const r2 = run(plain);
    const city1 = r1.state.cities[puyang];
    const city2 = r2.state.cities[puyang];
    // 克制方攻城时守军掉得更多（同种子下可确定对比：城破则守军归零）
    expect(r1.state.logs.some((l) => l.text.includes('兵种相克'))).toBe(true);
    expect(r2.state.logs.some((l) => l.text.includes('兵种相克'))).toBe(false);
    if (city2.forceId === r2.state.playerForceId) {
      // 无克制也破城：对比攻方残余兵力，克制方应损失更小
      expect(city1.troops).toBeGreaterThan(city2.troops);
    } else {
      expect(city1.forceId).toBe(r1.state.playerForceId);
    }
  });

  it('旧存档无 unitType 字段按步兵兜底不崩溃', () => {
    const s = fresh();
    const o = s.officers[officerId(s, '夏侯惇')] as Partial<typeof s.officers[0]>;
    delete o.unitType;
    expect(dominantUnitType([s.officers[officerId(s, '夏侯惇')]])).toBe('infantry');
    expect(avgCounterMultiplier([s.officers[officerId(s, '夏侯惇')]], 'archer', false)).toBe(1.3); // 步兵对弓 ×1.3
  });
});

describe('部曲分配与出征成军', () => {
  it('分配受统御上限与预备兵约束；出征带所选部曲合计', () => {
    const s = fresh();
    const from = cityId(s, '许昌'); // 兵力 14000
    const caocao = officerId(s, '曹操'); // 统 96，上限 14400
    // 开局已均分：每人 1272 左右。全收归预备再测：
    for (const o of s.officers) o.troops = 0;
    let r = applyCommand(s, { type: 'allocate', officerId: caocao, troops: 99999 });
    expect(r.error).toBeNull();
    expect(r.state.officers[caocao].troops).toBe(14000); // min(统御上限 14400, 预备 14000)
    // 预备耗尽后他人只能分到 0
    r = applyCommand(r.state, { type: 'allocate', officerId: officerId(r.state, '李典'), troops: 99999 });
    expect(r.state.officers[officerId(r.state, '李典')].troops).toBe(0);
    // 自动分兵（剧本顺序从上到下设满额）：曹操统 96 上限 14400 > 城兵 14000 → 全给曹操，李典为 0
    r = applyCommand(r.state, { type: 'allocateAll', cityId: from });
    expect(r.state.officers[caocao].troops).toBe(14000);
    expect(r.state.officers[officerId(r.state, '李典')].troops).toBe(0);
    // 传列表顺序生效：把李典排最前则李典先满额，曹操得剩余
    const li = officerId(r.state, '李典');
    r = applyCommand(r.state, { type: 'allocateAll', cityId: from, officerIds: [li, caocao] });
    expect(r.state.officers[li].troops).toBe(r.state.officers[li].leadership * COMMAND_RATE);
    expect(r.state.officers[caocao].troops).toBe(14000 - r.state.officers[li].leadership * COMMAND_RATE);
    // 出征 = 所选部曲合计：曹操(剩余)+乐进(0) → 宛（空城进驻）
    const yuejin = officerId(r.state, '乐进');
    const total = r.state.officers[caocao].troops + r.state.officers[yuejin].troops;
    expect(total).toBeGreaterThanOrEqual(500);
    const m = applyCommand(r.state, { type: 'march', officerIds: [caocao, yuejin], fromCityId: from, toCityId: cityId(r.state, '宛') });
    expect(m.error).toBeNull();
    expect(m.state.cities[cityId(m.state, '宛')].troops).toBe(total); // 空城进驻，部曲成为新城防
    // 出征后本部清空、城内相应扣减
    expect(m.state.officers[caocao].troops).toBe(0);
    expect(m.state.cities[from].troops).toBe(14000 - total);
  });

  it('部曲合计不足 500 拒绝出征', () => {
    const s = fresh();
    const from = cityId(s, '许昌');
    for (const o of s.officers) o.troops = 100; // 合计 1100？仅 2 将出征则 200
    const ids = s.officers.filter((o) => o.status === 'active' && o.cityId === from).slice(0, 2).map((o) => o.id);
    const r = applyCommand(s, { type: 'march', officerIds: ids, fromCityId: from, toCityId: cityId(s, '宛') });
    expect(r.error).toContain('不足');
  });
});

describe('存档', () => {
  it('保存后可完整读回', () => {
    const mem = new Map<string, string>();
    const storage = {
      getItem: (k: string) => mem.get(k) ?? null,
      setItem: (k: string, v: string) => void mem.set(k, v),
      removeItem: (k: string) => void mem.delete(k),
    };
    const s = fresh();
    saveGame(s, storage);
    const loaded = loadGame(storage);
    expect(loaded).toEqual(s);
    clearSave(storage);
    expect(loadGame(storage)).toBeNull();
  });

  it('多档位：4 档独立读写删，自动档兼容旧接口', () => {
    const mem = new Map<string, string>();
    const storage = {
      getItem: (k: string) => mem.get(k) ?? null,
      setItem: (k: string, v: string) => void mem.set(k, v),
      removeItem: (k: string) => void mem.delete(k),
    };
    const a = newGame(scenario194, '曹操', 42);
    const b = newGame(scenario194, '刘备', 7);
    saveToSlot(1, a, storage);
    saveToSlot(2, b, storage);
    expect(loadSlot(1, storage)!.forces[loadSlot(1, storage)!.playerForceId].name).toBe('曹操');
    expect(loadSlot(2, storage)!.forces[loadSlot(2, storage)!.playerForceId].name).toBe('刘备');
    expect(slotMeta(1, storage)!.cities).toBe(2);
    expect(slotMeta(3, storage)).toBeNull();
    clearSlotSave(1, storage);
    expect(loadSlot(1, storage)).toBeNull();
    expect(loadSlot(2, storage)).not.toBeNull();
    // 旧接口 = 档位 0
    saveGame(a, storage);
    expect(loadSlot(0, storage)!.year).toBe(a.year);
    expect(loadGame(storage)!.year).toBe(a.year);
    clearSave(storage);
    expect(loadSlot(0, storage)).toBeNull();
  });
});
