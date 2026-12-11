import test from 'node:test';
import assert from 'node:assert/strict';
import { layout, edgePath } from '../src/core/pathlayout.ts';
// An empty stand-in for the browser's storage: nothing is saved between runs.
const noStorage: Storage = {
  length: 0,
  clear() {},
  key: () => null,
  getItem: () => null,
  setItem() {},
  removeItem() {},
};
globalThis.localStorage = noStorage;
const C = await import('../src/core/curriculum.ts');
const nodes = C.sections.map((x) => ({ id: x.id, requires: x.requires || [] }));
const L = layout(nodes);

test('every section has a box and boxes in a row do not overlap', () => {
  for (const n of nodes) assert.ok(L.boxes[n.id]);
  const bs = Object.values(L.boxes);
  for (const a of bs) for (const b of bs) if (a !== b && a.y === b.y) assert.ok(a.x + a.w <= b.x || b.x + b.w <= a.x);
  for (const b of bs) assert.ok(b.x >= 0 && b.x + b.w <= L.width && b.y + b.h <= L.height);
});

test('no arrow passes behind a box it does not start or end at', () => {
  for (const e of L.edges)
    for (let i = 1; i < e.points.length; i++) {
      const [x1, y1] = e.points[i - 1],
        [x2, y2] = e.points[i];
      for (const [id, b] of Object.entries(L.boxes)) {
        if (id === e.from || id === e.to) continue;
        // a segment only shares a row's vertical band with a box when it is a straight lane segment
        const overlapsBand = Math.min(y1, y2) < b.y + b.h && Math.max(y1, y2) > b.y;
        if (overlapsBand) {
          assert.equal(x1, x2, `${e.from}->${e.to} bends inside the row of ${id}`);
          assert.ok(x1 < b.x || x1 > b.x + b.w, `${e.from}->${e.to} runs behind ${id}`);
        }
      }
    }
});

test('implied prerequisites are not drawn, direct ones are', () => {
  const has = (a: string, b: string) => L.edges.some((e) => e.from === a && e.to === b);
  assert.ok(!has('esp32', 'capstones'), 'esp32 -> capstones is implied by protocols');
  assert.ok(has('protocols', 'capstones'));
  assert.ok(has('rtos', 'defense') && has('security', 'defense'));
  for (const n of nodes)
    for (const r of n.requires) assert.ok(L.boxes[r].y < L.boxes[n.id].y, `${r} must sit above ${n.id}`);
});

test('the arrangement keeps crossings low and paths are valid', () => {
  assert.ok(L.crossings <= 4, `crossings: ${L.crossings}`);
  for (const e of L.edges) assert.match(edgePath(e.points), /^M[\d.]+ [\d.]+( [LC][\d. ]+)+$/);
});
