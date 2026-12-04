// Authored in the same 24×20 sprite space as the atlas. Broad lamellar armour,
// enclosed helmets and paired halberd blades keep 极兵 readable at map scale.
export function drawEliteFormation(c: CanvasRenderingContext2D, enemy: boolean) {
  const cloth = enemy ? '#a64434' : '#315f85';
  const path = (d: string, fill: string, stroke = '#18221f', width = .65) => {
    const shape = new Path2D(d);
    c.fillStyle = fill; c.strokeStyle = stroke; c.lineWidth = width;
    c.fill(shape); c.stroke(shape);
  };
  const soldier = (x: number, y: number, scale: number) => {
    c.save(); c.translate(x, y); c.scale(scale, scale);
    // Cloak, planted boots, and a wide plated torso.
    path('M-3-2-5 6-2 5 0 6 2 5 5 6 3-2Z', cloth);
    path('M-3 3-3.6 6-1 6-.5 3Zm4 0 .1 3h2.7L3 3Z', '#28302b');
    path('M-3.5-2.5 0-3.5 3.5-2.5 3 2 2 4H-2L-3 2Z', '#46594f');
    path('M-4.8-2.5-2-3.5-1.5-.5-4.5.5Zm6.3-1L4.8-2.5 4.5.5l-3-.9Z', '#b39a61');
    path('M-2 1 0 0 2 1 2 4 0 5-2 4Z', '#627068');
    c.strokeStyle = '#d0ba7d'; c.lineWidth = .45;
    for (const row of [0, 3]) {
      c.beginPath(); c.moveTo(-2.1, row); c.lineTo(2.1, row); c.stroke();
    }
    path('M0-2.6 1.2-1.2 0 .3-1.2-1.2Z', '#d7b86c');
    // High crest and a narrow visor instead of an exposed face.
    path('M-1-5.5-.8-8 1.5-7.5 3-6.5 4-6 1-6 .8-4.8Z', cloth);
    path('M-2.6-3-2.4-5.5 0-6.5 2.4-5.5 2.6-3 1.8-.8 0-1.4-1.8-.8Z', '#596159');
    path('M-2.4-4.8 0-5.8 2.4-4.8 1.9-3.4H-1.9Z', '#9f9878');
    path('M-1.8-3.7 0-3.2 1.8-3.7 1.6-2.8H-1.6Z', '#141d1b', '#141d1b', .35);
    c.strokeStyle = '#c4aa70'; c.lineWidth = .55;
    c.beginPath(); c.moveTo(0, -5.7); c.lineTo(0, -1.8); c.stroke();
    // Oversized twin blades are visible even when the armour detail disappears.
    path('M4-6.5 4.6-8 5.2-6.5 4.6-5Z', '#ddd5ba');
    path('M4.6-5.3Q2.1-5.2 2.2-7Q.8-3.1 4.6-2.8Q8.2-3.1 6.9-7Q7-5.2 4.6-5.3Z', '#c8cfbf');
    c.strokeStyle = '#d6bc7f'; c.lineWidth = .85;
    c.beginPath(); c.moveTo(4.6, -6.5); c.lineTo(4.6, 6); c.stroke();
    path('M2.7-.6 4.9-.8 5.1.5 3 .8Z', '#a78e61');
    c.restore();
  };
  c.save(); c.lineJoin = 'round'; c.lineCap = 'round';
  soldier(5.6, 9.4, .61);
  soldier(17.3, 9.4, .61);
  soldier(10.5, 11.6, .94);
  c.restore();
}
