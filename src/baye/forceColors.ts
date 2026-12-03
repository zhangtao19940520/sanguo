// 明亮的势力标识色：用于深色地图、旗帜及选君预览，同一剧本不重复。
export const colors = [
  '#ff756b', '#60b5ff', '#ffd166', '#b59aff', '#ff9f43', '#45dfb1',
  '#f884cf', '#91c8ff', '#d4ed68', '#d6ac80', '#42d8ed', '#b5bfff',
  '#80df86', '#ffb3a4', '#ed8dff', '#f3e6b2', '#66d5c1', '#e7bdff',
  '#b9cf96', '#ffaecb', '#a5dfe9', '#e4cf87', '#c6b3e6', '#e6c7ab',
];

const signatureColors: Record<string, string> = {
  曹操: colors[1], 曹丕: colors[1],
  刘备: colors[5], 刘禅: colors[5],
  孙坚: colors[0], 孙策: colors[0], 孙权: colors[0],
  董卓: colors[3], 李傕: colors[3],
  袁绍: colors[2], 袁术: colors[4],
  马腾: colors[10], 吕布: colors[6],
  刘焉: colors[12], 刘璋: colors[12],
  公孙瓒: colors[15], 公孙度: colors[7], 公孙康: colors[7],
  张鲁: colors[14], 刘表: colors[8], 孟获: colors[9],
};

export function assignForceColors(names: string[]): string[] {
  const reserved = new Set(names.map(name => signatureColors[name]).filter(Boolean));
  const used = new Set<string>();
  return names.map(name => {
    const preferred = signatureColors[name];
    const color = preferred && !used.has(preferred) ? preferred
      : colors.find(color => !reserved.has(color) && !used.has(color))
        ?? colors.find(color => !used.has(color))
        ?? colors[used.size % colors.length];
    used.add(color);
    return color;
  });
}
