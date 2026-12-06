import { data } from './data';

const goodsNames = new Set(data.goods.map((goods) => goods.name));

/** 共用搜索回报的名称样式，也兼容只有纯文本的历史日志。 */
export function SearchResultText({ text }: { text: string }) {
  const officer = /^(.+?)(搜索得将：|访到)([^。，]+)([。，].*)$/.exec(text);
  if (officer) return <>
    <strong className="baye-search-officer">{officer[1]}</strong>{officer[2]}
    <strong className="baye-search-officer">{officer[3]}</strong>{officer[4]}
  </>;

  const goods = /^(.+?发现)(.+)。$/.exec(text);
  if (goods && goodsNames.has(goods[2])) return <>
    {goods[1]}<strong className="baye-search-goods">{goods[2]}</strong>。
  </>;

  return <>{text}</>;
}
