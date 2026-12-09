import { useState } from 'react';

interface Props {
  name: string;
  size?: number;
}

/* 头像文件异体字/别名映射：数据用名 → public/portraits 实际文件名。
   原版数据与头像素材的用字不一致（如 许褚/许禇），不映射会 404 只剩占位。 */
const portraitAliases: Record<string, string> = {
  吕范: '吕笵',
  庞仪: '庞义',
  阿会喃: '阿哙喃',
  陈圭: '陈珪',
  孙乾: '孙干',
  乔瑁: '桥瑁',
  许褚: '许禇',
  诸葛谨: '诸葛瑾',
  泠苞: '冷苞',
  潘浚: '潘濬',
  博士仁: '傅士仁',
  毋丘俭: '毌丘俭',
  孙浩: '孙皓',
  祝融夫人: '祝融',
  马云禄: '马云𫘧',
};

export const portraitFile = (name: string) => portraitAliases[name] ?? name;

/* 武将头像：有图用图（三国志11 头像），无图回退为姓名首字占位。
   通过 /portraits/{name}.jpg 按需加载，不打包进 bundle。
   broken 记录的是「加载失败的那个名字」：换将（name 变化）后自动重试，
   避免月末回报逐条切换时，上一条的 404 污染后续武将的头像。 */
export function OfficerAvatar({ name, size = 32 }: Props) {
  const [brokenName, setBrokenName] = useState<string | null>(null);
  if (brokenName === name) {
    return (
      <span
        className="avatar avatar-fallback"
        style={{ width: size, height: size, fontSize: Math.round(size * 0.48) }}
        aria-label={name}
      >
        {name[0]}
      </span>
    );
  }
  return (
    <img
      className="avatar"
      src={`/portraits/${encodeURIComponent(portraitFile(name))}.jpg`}
      width={size}
      height={size}
      alt={name}
      loading="lazy"
      onError={() => setBrokenName(name)}
    />
  );
}
