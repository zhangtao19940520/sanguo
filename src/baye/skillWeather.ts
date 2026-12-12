// 晴、阴、风、雨、冰雹。每格为 [成功率修正（百分点）, 威力百分比]，null 禁用。
type Cell = readonly [number, number] | null;
type Row = readonly [Cell, Cell, Cell, Cell, Cell];
const normal = [0, 100] as const;
const charge: Row = [[5,110], normal, normal, [-10,80], null];
const rocks: Row = [normal, normal, normal, [5,110], null];
const arrows: Row = [[10,110], normal, [-15,75], [-10,80], null];
const control: Row = [normal, [5,100], normal, [5,100], [5,100]];
const magic: Row = [normal, [5,100], [5,100], [5,100], [10,100]];
const all: Row = [normal, normal, normal, normal, normal];
const rows: Record<number, Row> = {
  1: charge, 2: [[5,110], normal, normal, [-10,80], [-15,70]], 3: charge,
  4: [[-5,90], [10,110], [5,100], [5,100], normal],
  5: [[10,110], [-5,80], [15,130], null, null],
  6: rocks, 7: rocks, 8: [[5,105], normal, normal, [-5,90], null],
  9: arrows, 10: arrows,
  11: [[10,110], [-5,80], [5,120], null, null],
  12: [[-10,75], [0,90], [0,90], [15,130], null],
  13: [normal, normal, [5,110], [5,110], null],
  14: control, 15: control, 16: [normal, [5,100], normal, [5,100], null],
  17: all, 18: [[10,115], [-5,80], [15,130], null, null],
  19: [[-10,75], [0,90], [10,115], [15,130], null],
  20: magic, 21: magic, 22: all,
  23: [normal, [5,100], normal, normal, [5,100]],
  24: [[-5,90], [10,110], normal, [5,110], null],
  25: [[5,100], [5,100], [-10,100], [-5,100], null],
  26: [[-10,100], [10,100], [5,100], [15,100], [10,100]],
  27: [[5,100], normal, normal, [-5,100], null],
  28: [[5,100], normal, normal, [-10,100], null],
  29: all, 30: all,
};

export function skillWeather(id: number, weather: number) {
  const [points, power] = rows[id][weather - 1] ?? [0, 0];
  return { points, power };
}

export function weatherPower(id: number) {
  const [晴, 阴, 风, 雨, 冰雹] = rows[id].map(cell => cell?.[1] ?? 0);
  return { 晴, 阴, 风, 雨, 冰雹 };
}

export function weatherEffectText(id: number, weather: number) {
  const { points, power } = skillWeather(id, weather);
  if (!power) return '当前天气无法施展';
  return [points && `成功率${points > 0 ? '+' : ''}${points}个百分点`,
    power !== 100 && `威力${power > 100 ? '+' : ''}${power - 100}%`].filter(Boolean).join(' · ') || '天气无影响';
}
