const test = require('node:test');
const assert = require('node:assert/strict');
require('../dist/engines.js');
const model = require('../dist/assets/modelos.json').find(m => m.id === '102010');

test('102010 keeps the corner arcs local when resizing the locking bottom', () => {
  for (const W of [57, 56, 52, 51, 40]) {
    for (const H of [30, 48, 80]) {
      const layer = globalThis.TroquelEngines.generate(model, { L: 114, W, H });
      for (const { name, dlist } of layer.faces) {
        if (!['H', 'F', 'FL', 'FR'].includes(name)) continue;
        for (const [i, p] of dlist.entries()) {
          if (p.mtd !== 'A') continue;
          const prev = dlist[i - 1];
          // A longer chord forces the renderer to enlarge the fillet into a semicircle.
          assert.ok(Math.hypot((p.x - prev.x) / p.rx, (p.y - prev.y) / p.ry) <= 2.000001,
            name + ' has an oversized arc at 114 × ' + W + ' × ' + H);
        }
      }
    }
  }
});
