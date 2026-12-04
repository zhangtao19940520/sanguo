export interface UnitLabelAnchor { id: number; x: number; y: number; priority: number }
export interface LabelRect { x: number; y: number; width: number; height: number }
export interface UnitLabel extends LabelRect { id: number; anchorX: number; anchorY: number }
// Keep each card centered along the top inside its troop cell. Neighboring labels must never
// relocate it to another cell; draw the active troop last when labels overlap.
export function layoutUnitLabels(anchors: UnitLabelAnchor[], pixel: number): UnitLabel[] {
  const width = Math.min(84 * pixel, 20), height = width * 14 / 84;
  return [...anchors].sort((a, b) => a.priority - b.priority).map(anchor => ({
    id: anchor.id, x: anchor.x - width / 2, y: anchor.y - 11.2,
    width, height, anchorX: anchor.x, anchorY: anchor.y,
  }));
}

export function drawUnitLabel(c: CanvasRenderingContext2D, label: UnitLabel,
  unit: { name: string; arms: number; initialArms: number; type: number; ally: boolean; selected: boolean }, portrait?: HTMLImageElement) {
  const edge = unit.ally ? '#96aa8c' : '#c28670';
  c.save();
  c.translate(label.x, label.y); c.scale(label.width / 84, label.width / 84);
  c.fillStyle = unit.ally ? '#193027f5' : '#472e27f5'; c.strokeStyle = edge; c.lineWidth = .7;
  c.beginPath(); c.roundRect(0, 0, 84, 14, 2); c.fill(); c.stroke();
  c.save(); c.beginPath(); c.roundRect(2, 1, 12, 12, 1); c.clip();
  c.fillStyle = '#344536'; c.fillRect(2, 1, 12, 12);
  if (portrait?.complete && portrait.naturalWidth > 0) {
    const side = Math.min(portrait.naturalWidth, portrait.naturalHeight);
    c.drawImage(portrait, (portrait.naturalWidth - side) / 2, (portrait.naturalHeight - side) * .15, side, side, 2, 1, 12, 12);
  } else {
    c.fillStyle = '#e4d1a3'; c.font = '10px "SGBY Serif", serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillText(unit.name[0] ?? '?', 8, 7);
  }
  c.restore();
  c.textAlign = 'left'; c.textBaseline = 'middle';
  c.fillStyle = unit.selected ? '#fff0c5' : '#f0e1bb'; c.font = '600 10px "SGBY Serif", serif';
  c.fillText(unit.name, 18, 5.5, 31);
  c.textAlign = 'right'; c.fillStyle = '#e2d5ae'; c.font = '9px "SGBY Serif", serif';
  c.fillText(Math.max(0, unit.arms).toLocaleString(), 80, 5.5, 29);
  c.fillStyle = '#0c1b15'; c.fillRect(18, 10, 62, 2);
  c.fillStyle = unit.ally ? '#b4c390' : '#d2987a';
  c.fillRect(18, 10, 62 * Math.max(0, Math.min(1, unit.arms / Math.max(1, unit.initialArms))), 2);
  c.restore();
}
