// Vector reinterpretations of dat.lib.orig BING_PIC (resource 5), frames 0..11.
// FgtGenPIdx uses paired frames per class, mirrored enemies, and boats on rivers.
// These figures retain the original mounted/armed/cloaked silhouettes at modern DPI.
type Part = { d: string; fill?: boolean; detail?: boolean };
type Symbol = { name: string; motif: string; paths: Part[] };
export const troopSymbols: readonly Symbol[] = [
  {
    name: "骑兵", motif: "战马与缰绳",
    paths: [
      { d: "m5 21 2-6 5-6-4 1-4-2 4-2 1-4 3 2 4-3 1 4q5 6 2 16Z", fill: true },
      { d: "m10 6 3 1m-5 4 5-1 2-3m1 5q-1 4-5 7", detail: true },
    ],
  },
  {
    name: "步兵", motif: "持盾长矛",
    paths: [
      { d: "m4 22 3-18m-2 1 3-4 1 5" },
      { d: "m9 6 6-3 6 3-1 9q-1 4-5 7-5-3-6-7Z", fill: true },
      { d: "M15 6v12m-4-10 4 2 4-2", detail: true },
    ],
  },
  {
    name: "弓兵", motif: "张弓搭箭",
    paths: [
      { d: "M5 2q13 3 13 10T5 22q9-6 10-10Q14 7 5 2Z", fill: true },
      { d: "m5 2-3 10 3 10M2 12h20m-4-3 4 3-4 3" },
    ],
  },
  {
    name: "水军", motif: "扬帆战舟",
    paths: [
      { d: "M11 2v12M9 4 3 12h6Zm4 0 6 8h-6Z", fill: true },
      { d: "m2 14 11 2 9-5-4 8H6Z", fill: true },
      { d: "M2 22q3-2 5-1t5 0 5 0 5-1" },
    ],
  },
  {
    name: "极兵", motif: "覆面重盔与双刃战戟",
    paths: [
      { d: "M3 22V3m0-2-2 4h4Zm0 5L1 4v7l2 2 2-2V4Z", fill: true },
      { d: "m14 1 2 4 4 2 1 6-2 2v5l-5 3-5-3v-5l-2-2 1-6 4-2Z", fill: true },
      { d: "m8 8 6-2 6 2-1 4-5-2-5 2Zm6 3v10m-4-8 2 1m4 0 2-1m-8 3 4 2 4-2", detail: true },
    ],
  },
  {
    name: "玄兵", motif: "披袍执杖",
    paths: [
      { d: "m10 2 5 6-2 4 5 9H2l5-9-2-4Z", fill: true },
      { d: "m7 8 3 1 3-1m-3 5-3 6", detail: true },
      { d: "M20 22V8m0-7 3 4-3 4-3-4Z", fill: true },
    ],
  },
];
const boat: Symbol = {
  name: "渡河",
  motif: "原版河流船只",
  paths: [
    { d: "M3 12h18l-4 7H7Z", fill: true },
    { d: "M12 2v11M11 3 5 10h6ZM14 4l6 6h-6Z", fill: true },
    { d: "M1 22q3-2 5 0t5 0 5 0 6 0" },
  ],
};
const disrupted: Symbol = {
  name: "受控",
  motif: "原版混乱与石阵人物",
  paths: [
    { d: "M6 9q0-7 6-7t6 7v6q-1 6-6 7-5-1-6-7Z", fill: true },
    { d: "M9 9h1m4 0h1m-5 5q2-2 4 0", detail: true },
    { d: "M2 2h2m16 0h2M1 6h1m20 0h1" },
  ],
};
const paths = new Map<string, Path2D>();
export function drawTroopSymbol(
  c: CanvasRenderingContext2D,
  type: number,
  x: number,
  y: number,
  size: number,
  color = "#ffe6b1",
  visual?: "boat" | "disrupted"
) {
  const symbol =
    visual === "boat"
      ? boat
      : visual === "disrupted"
      ? disrupted
      : troopSymbols[type] ?? troopSymbols[1];
  c.save();
  c.translate(x - size / 2, y - size / 2);
  c.scale(size / 24, size / 24);
  c.lineCap = "round";
  c.lineJoin = "round";
  c.lineWidth = 1.55;
  for (const part of symbol.paths) {
    let path = paths.get(part.d);
    if (!path) {
      path = new Path2D(part.d);
      paths.set(part.d, path);
    }
    c.strokeStyle = part.detail ? "#20352c" : color;
    c.fillStyle = "#ddbd82";
    if (part.fill) c.fill(path);
    c.stroke(path);
  }
  c.restore();
}
