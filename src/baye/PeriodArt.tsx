import { useEffect, useRef } from 'react';
import { drawEra } from './eraArt';

/* 时期插图：代码原生 canvas 绘制（与 BattleScreen/WorldMap 同模式），
 * 按容器宽度 × DPR 渲染，ResizeObserver 触发重绘，任意分辨率清晰。 */
export function PeriodArt({ id }: { id: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const render = () => {
      const w = canvas.clientWidth,
        h = canvas.clientHeight;
      if (!w || !h) return;
      const dpr = window.devicePixelRatio || 1;
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      const c = canvas.getContext('2d');
      if (!c) return;
      c.setTransform(dpr, 0, 0, dpr, 0, 0);
      drawEra(c, id, w, h);
    };
    render();
    const ro = new ResizeObserver(render);
    ro.observe(canvas);
    return () => ro.disconnect();
  }, [id]);
  return <canvas ref={ref} className="baye-period-art" aria-hidden="true" />;
}