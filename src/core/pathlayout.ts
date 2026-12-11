// Layered layout for the prerequisite diagram. Pure: takes ids and their prerequisites, returns boxes and edge paths.
//
// What keeps the picture clean:
//  - an arrow that is already implied by a longer chain is not drawn (transitive reduction);
//  - an arrow that skips a row is routed through an empty lane in that row, never behind a box;
//  - the order within each row is chosen to minimise crossings;
//  - arrows leave and enter a box at separate points instead of converging on its centre.

/** A box of the diagram and the ids of the boxes it depends on. Ids that are not in the list are ignored. */
export interface PathNode {
  id: string;
  requires?: string[];
}
export interface LayoutOptions {
  /** Box width and height. */
  W?: number;
  H?: number;
  /** Gap between items in a row, and between rows. */
  GX?: number;
  GY?: number;
  /** Width reserved for an arrow that passes through a row. */
  LANE?: number;
  PAD?: number;
}
export type Point = [x: number, y: number];
export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}
export interface Edge {
  from: string;
  to: string;
  points: Point[];
}
export interface Layout {
  width: number;
  height: number;
  boxes: Record<string, Box>;
  edges: Edge[];
  crossings: number;
}
/** An entry of a row: a real node, or the lane an arrow takes through the row. */
interface Item {
  id: string;
  real: boolean;
}
type Neighbours = Record<string, string[] | undefined>;

export function layout(
  nodes: PathNode[],
  { W = 168, H = 34, GX = 16, GY = 34, LANE = 18, PAD = 4 }: LayoutOptions = {},
): Layout {
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const reqs = (id: string): string[] => (byId.get(id)!.requires || []).filter((r) => byId.has(r));

  // depth = length of the longest prerequisite chain above the node
  const depth: Record<string, number> = {};
  const d = (id: string): number => depth[id] ?? (depth[id] = reqs(id).length ? 1 + Math.max(...reqs(id).map(d)) : 0);
  nodes.forEach((n) => d(n.id));

  // transitive reduction: drop a prerequisite that another prerequisite already depends on
  const anc: Record<string, Set<string>> = {};
  const ancestors = (id: string): Set<string> =>
    anc[id] ?? (anc[id] = new Set(reqs(id).flatMap((r) => [r, ...ancestors(r)])));
  const edges: { from: string; to: string }[] = [];
  for (const n of nodes)
    for (const r of reqs(n.id))
      if (!reqs(n.id).some((o) => o !== r && ancestors(o).has(r))) edges.push({ from: r, to: n.id });

  // layers of real nodes, plus one lane per row for every arrow that passes through that row
  const layers: Item[][] = [];
  for (const n of nodes) (layers[depth[n.id]] ||= []).push({ id: n.id, real: true });
  const chains = edges.map((e) => {
    const chain = [e.from];
    for (let k = depth[e.from] + 1; k < depth[e.to]; k++) {
      const id = `${e.from}>${e.to}@${k}`;
      layers[k].push({ id, real: false });
      chain.push(id);
    }
    chain.push(e.to);
    return chain;
  });
  const up: Neighbours = {},
    down: Neighbours = {};
  for (const c of chains)
    for (let i = 0; i + 1 < c.length; i++) {
      (down[c[i]] ||= []).push(c[i + 1]);
      (up[c[i + 1]] ||= []).push(c[i]);
    }

  // order rows by repeated barycentre sweeps and keep the arrangement with the fewest crossings
  const index = (): Record<string, number> => {
    const ix: Record<string, number> = {};
    for (const L of layers)
      L.forEach((it, i) => {
        ix[it.id] = i;
      });
    return ix;
  };
  const crossings = (): number => {
    const ix = index();
    let n = 0;
    for (let k = 0; k + 1 < layers.length; k++) {
      const segs = layers[k].flatMap((a) => (down[a.id] || []).map((b) => [ix[a.id], ix[b]]));
      for (let i = 0; i < segs.length; i++)
        for (let j = i + 1; j < segs.length; j++) if ((segs[i][0] - segs[j][0]) * (segs[i][1] - segs[j][1]) < 0) n++;
    }
    return n;
  };
  const sweep = (k: number, nb: Neighbours): void => {
    const ix = index();
    const key = (it: Item, i: number): number => {
      const ns = nb[it.id] || [];
      return ns.length ? ns.reduce((a, x) => a + ix[x], 0) / ns.length : i;
    };
    layers[k] = layers[k]
      .map((it, i) => ({ it, v: key(it, i), i }))
      .sort((a, b) => a.v - b.v || a.i - b.i)
      .map((x) => x.it);
  };
  let best = layers.map((L) => L.slice()),
    bestN = crossings();
  for (let pass = 0; pass < 12 && bestN > 0; pass++) {
    if (pass % 2 === 0) for (let k = 1; k < layers.length; k++) sweep(k, up);
    else for (let k = layers.length - 2; k >= 0; k--) sweep(k, down);
    const n = crossings();
    if (n < bestN) {
      bestN = n;
      best = layers.map((L) => L.slice());
    }
  }
  best.forEach((L, k) => {
    layers[k] = L;
  });

  // coordinates: start with every row centred, then pull each item toward the average position of what it
  // connects to, keeping the row order and the gaps. This straightens the lanes and lines parents up over children.
  const wOf = (it: Item): number => (it.real ? W : LANE);
  const rowW = (L: Item[]): number => L.reduce((a, it) => a + wOf(it), 0) + GX * (L.length - 1);
  const widest = Math.max(...layers.map(rowW));
  const c: Record<string, number> = {};
  layers.forEach((L) => {
    let x = (widest - rowW(L)) / 2;
    for (const it of L) {
      c[it.id] = x + wOf(it) / 2;
      x += wOf(it) + GX;
    }
  });
  const relax = (L: Item[]): void => {
    const want = L.map((it) => {
      const ns = [...(up[it.id] || []), ...(down[it.id] || [])];
      return ns.length ? ns.reduce((a, x) => a + c[x], 0) / ns.length : c[it.id];
    });
    const sep = (i: number): number => (wOf(L[i - 1]) + wOf(L[i])) / 2 + GX;
    const lo = want.slice(),
      hi = want.slice();
    for (let i = 1; i < L.length; i++) lo[i] = Math.max(lo[i], lo[i - 1] + sep(i));
    for (let i = L.length - 2; i >= 0; i--) hi[i] = Math.min(hi[i], hi[i + 1] - sep(i + 1));
    L.forEach((it, i) => {
      c[it.id] = (lo[i] + hi[i]) / 2;
    });
  };
  for (let pass = 0; pass < 40; pass++) {
    if (pass % 2 === 0) layers.forEach(relax);
    else [...layers].reverse().forEach(relax);
  }
  const all = layers.flat();
  const minX = Math.min(...all.map((it) => c[it.id] - wOf(it) / 2)),
    maxX = Math.max(...all.map((it) => c[it.id] + wOf(it) / 2));
  const width = Math.round(maxX - minX) + 2 * PAD,
    height = layers.length * (H + GY) - GY + 2 * PAD;
  const at: Record<string, { x: number; y: number; w: number; real: boolean }> = {};
  layers.forEach((L, k) => {
    for (const it of L)
      at[it.id] = {
        x: Math.round(c[it.id] - wOf(it) / 2 - minX) + PAD,
        y: PAD + k * (H + GY),
        w: wOf(it),
        real: it.real,
      };
  });
  const cx = (id: string): number => at[id].x + at[id].w / 2;

  // spread the points where arrows leave and enter a box, ordered by where the other end is
  const port = (id: string, others: string[], other: string): number => {
    const sorted = [...others].sort((a, b) => cx(a) - cx(b)),
      i = sorted.indexOf(other),
      n = sorted.length;
    if (!at[id].real || n === 1) return cx(id);
    const span = Math.min(W * 0.6, (n - 1) * 26);
    return cx(id) - span / 2 + (span * i) / (n - 1);
  };
  // every chain was entered into `down` at its start and into `up` at its end when the chains were built
  const paths = chains.map((c): Edge => {
    const pts: Point[] = [];
    for (let i = 0; i < c.length; i++) {
      const id = c[i],
        p = at[id];
      if (i === 0) pts.push([port(id, down[id]!, c[1]), p.y + H]);
      else if (i === c.length - 1) pts.push([port(id, up[id]!, c[i - 1]), p.y - 2]);
      else pts.push([cx(id), p.y], [cx(id), p.y + H]);
    }
    return { from: c[0], to: c[c.length - 1], points: pts };
  });

  const boxes: Record<string, Box> = {};
  for (const n of nodes) boxes[n.id] = { x: at[n.id].x, y: at[n.id].y, w: W, h: H };
  return { width, height, boxes, edges: paths, crossings: bestN };
}

/** SVG path data for an edge: smooth between rows, straight down through a lane. */
export function edgePath(points: readonly Point[]): string {
  let dstr = `M${points[0][0]} ${points[0][1]}`;
  for (let i = 1; i < points.length; i++) {
    const [x1, y1] = points[i - 1],
      [x2, y2] = points[i];
    if (x1 === x2) dstr += ` L${x2} ${y2}`;
    else {
      const my = (y1 + y2) / 2;
      dstr += ` C${x1} ${my} ${x2} ${my} ${x2} ${y2}`;
    }
  }
  return dstr;
}
