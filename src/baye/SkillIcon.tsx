import { skillSymbol } from './skillSymbols';
export function SkillIcon({ id, size = 22 }: { id: number; size?: number }) {
  const symbol = skillSymbol(id);
  return <svg className="baye-skill-icon" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={symbol.color} strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false"><path d={symbol.path}/></svg>;
}
