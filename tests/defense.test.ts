// The Embedded Defense map and the security-implication notes must refer to lessons that exist.
import test from 'node:test';
import assert from 'node:assert/strict';
import type { Implication } from '../src/core/types.ts';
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
const { DOMAINS, TIERS } = await import('../src/content/defense/map.ts');
const implications: Record<string, Implication | undefined> = (await import('../src/content/defense/implications.ts'))
  .default;
/** The keys TIERS lists, each of which is a list of unit ids on every domain. */
type Tier = 'base' | 'apply' | 'defend';

test('the map has seven domains and every listed unit exists', () => {
  assert.equal(DOMAINS.length, 7);
  for (const d of DOMAINS) {
    assert.equal(d.covers.length, 5, d.id);
    for (const [tier] of TIERS as [Tier, string][]) {
      assert.ok(d[tier].length > 0, `${d.id}.${tier} is empty`);
      for (const id of d[tier]) assert.ok(C.findUnit(id), `${d.id}.${tier}: unknown unit ${id}`);
    }
  }
});

test('every lesson of the Defense in Depth section appears on the map', () => {
  const onMap = new Set(DOMAINS.flatMap((d) => [...d.base, ...d.apply, ...d.defend]));
  const sec = C.section('defense');
  assert.ok(sec);
  for (const u of [...sec.lessons, ...sec.labs])
    if (u.id !== 'def-intro-field') assert.ok(onMap.has(u.id), `${u.id} is not on the map`);
});

test('security implications attach to existing lessons and point at existing lessons', () => {
  for (const [id, imp] of Object.entries(implications)) {
    const hit = C.findUnit(id);
    assert.ok(imp && hit && !hit.isLab, `implication for unknown lesson ${id}`);
    assert.ok(imp.md.length > 80, `${id}: implication too thin`);
    assert.ok(imp.see.length > 0, `${id}: no lesson to go to`);
    for (const s of imp.see) assert.ok(C.findUnit(s), `${id}: see ${s} does not exist`);
    const notes = hit.unit.blocks.filter(
      (b) => typeof b === 'object' && b.t === 'callout' && b.title === 'Security implication',
    );
    assert.equal(notes.length, 1, `${id}: expected exactly one attached note`);
  }
});

test('implications are not attached to lessons with no direct security link', () => {
  for (const id of ['elec-vir', 'elec-kirchhoff', 'elec-rc', 'fnd-how-to-learn'])
    assert.equal(implications[id], undefined);
});
