import { describe, it, expect } from 'vitest';
import { existsSync } from 'node:fs';
import { original } from '../data/generated/baye';
import { portraitFile } from './OfficerAvatar';

/* 月末回报（含搜索武将）头像加载：数据用名与头像文件异体字必须对得上，
   否则 /portraits/{name}.jpg 404，弹窗只剩姓名首字占位。 */
describe('武将头像文件解析', () => {
  const aliases: [string, string][] = [
    ['陈圭', '陈珪'],
    ['孙乾', '孙干'],
    ['乔瑁', '桥瑁'],
    ['许褚', '许禇'],
    ['诸葛谨', '诸葛瑾'],
    ['泠苞', '冷苞'],
    ['潘浚', '潘濬'],
    ['博士仁', '傅士仁'],
    ['毋丘俭', '毌丘俭'],
    ['孙浩', '孙皓'],
    ['祝融夫人', '祝融'],
  ];
  it('异体字/别名映射到实际存在的头像文件', () => {
    for (const [name, file] of aliases) {
      expect(portraitFile(name), name).toBe(file);
      expect(
        existsSync(`public/portraits/${file}.jpg`),
        `public/portraits/${file}.jpg 应存在`
      ).toBe(true);
    }
  });
  it('常规武将名原样解析且头像存在', () => {
    for (const name of ['关羽', '刘备', '曹操', '诸葛亮']) {
      expect(portraitFile(name)).toBe(name);
      expect(existsSync(`public/portraits/${name}.jpg`)).toBe(true);
    }
  });
  it('所有剧本的具名武将都能加载头像', () => {
    const names = new Set(Object.values(original.periods).flatMap(period =>
      period.persons.filter(person => !person.empty_slot).map(person => person.name)
    ));
    for (const name of names) {
      expect(existsSync(`public/portraits/${portraitFile(name)}.jpg`), name).toBe(true);
    }
  });
});
