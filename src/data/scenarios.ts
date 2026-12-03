import { scenario194 } from './scenario194';
import type { Scenario } from '../engine';

export interface ScenarioMeta {
  id: string;
  name: string;
  year: number;
  desc: string;
  ready: boolean;
}

/* 六剧本框架：仅 194 可玩，其余待开发（后续补 Scenario 数据并置 ready） */
export const scenarioList: ScenarioMeta[] = [
  { id: '184', name: '黄巾之乱', year: 184, desc: '太平道举事，天下响应，汉室倾颓，豪杰并起。', ready: false },
  { id: '190', name: '董卓弄权', year: 190, desc: '董卓焚洛阳、迁长安，讨董联盟名存实亡。', ready: false },
  { id: '194', name: '曹操崛起', year: 194, desc: '吕布袭兖州，曹操卷土复起，群雄逐鹿中原。', ready: true },
  { id: '200', name: '官渡之战', year: 200, desc: '曹操据兖豫，袁绍统一河北，决战中原霸主。', ready: false },
  { id: '208', name: '赤壁之战', year: 208, desc: '曹操南取荆州，孙刘联手，赤壁一战定三分。', ready: false },
  { id: '220', name: '三国鼎立', year: 220, desc: '曹丕代汉称帝，魏蜀吴三分天下成定局。', ready: false },
];

export function scenarioData(id: string): Scenario | null {
  return id === '194' ? scenario194 : null;
}

export function scenarioMeta(id: string): ScenarioMeta | null {
  return scenarioList.find((s) => s.id === id) ?? null;
}
