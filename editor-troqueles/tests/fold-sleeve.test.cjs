const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const models = JSON.parse(fs.readFileSync(path.join(root, 'dist/assets/modelos.json'), 'utf8'));
const model = models.find(item => item.id === 'funda');
const engines = require(path.join(root, 'dist/engines.js'));
require(path.join(root, 'dist/fold-geometry.js'));
require(path.join(root, 'dist/fold-sleeve.js'));

function bounds(faces) {
  const points = faces.flatMap(face => face.points);
  return [0, 1, 2].map(axis => Math.max(...points.map(p => p[axis])) - Math.min(...points.map(p => p[axis])));
}
function distance(a, b) { return Math.hypot(...a.map((v, i) => v - b[i])); }

test('la funda genera un plano editable con cuatro pliegues y pestaña de 13 mm', () => {
  assert.ok(model);
  const layer = engines.generate(model, model.dims, { thickness: 0.5 });
  assert.deepEqual(layer.faces.map(f => f.name), ['P0', 'P1', 'P2', 'P3', 'P4']);
  assert.deepEqual(layer.folds.map(f => f.name), ['P0_P1', 'P1_P2', 'P2_P3', 'P3_P4']);
  assert.equal(layer.totalX, 2 * model.dims.L + 2 * model.dims.W + 13);
  assert.equal(layer.totalY, model.dims.H);
  assert.ok(layer.faces.every(f => f.dlist.length >= 5));
  assert.equal(layer.faces[4].w, 13);
  assert.ok(layer.cuts.length >= 7);
  assert.ok(layer.faces.flatMap(f => f.dlist).every(p => p.mtd === 'Z' || (Number.isFinite(p.x) && Number.isFinite(p.y))));
});

test('las medidas redibujan el troquel y mantienen una validación positiva', () => {
  const layer = engines.generate(model, { L: 140, W: 60, H: 45 }, { thickness: 0.5 });
  assert.equal(layer.totalX, 413);
  assert.equal(layer.totalY, 45);
  assert.throws(() => engines.generate(model, { L: 9, W: 50, H: 50 }, { thickness: 0.5 }), /10 mm/);
});

test('BoxFold anima la funda desde el plano hasta una manga rectangular sin extremos cerrados', () => {
  const layer = engines.generate(model, model.dims, { thickness: 0.5 });
  assert.equal(BoxFold.supports('funda'), true);
  const flat = BoxFold.build('funda', layer, model.dims, 0, 0);
  const closed = BoxFold.build('funda', layer, model.dims, 1, 0);
  assert.deepEqual(bounds(flat).map(v => Math.round(v)), [433, 80, 0]);
  assert.ok(bounds(closed).every(Number.isFinite));
  const extents = bounds(closed).sort((a,b)=>a-b);
  assert.deepEqual(extents.map(v=>Math.round(v)), [80,80,130]);
  assert.equal(flat.length, 5);
  assert.equal(closed.length, 5);
  const back = closed.find(f => f.name === 'P4').points;
  const body = closed.find(f => f.name === 'P0').points;
  const closest = Math.min(...back.map(a => Math.min(...body.map(b => distance(a,b)))));
  assert.ok(closest < 0.6, `la solapa debe aproximarse al panel de cierre, diferencia ${closest}`);
});
