/* Valida la reconstrucción afín L/W/H de 102010 en la topología de 80 cortes. */
const fs = require('fs');
const path = require('path');
const assert = require('assert');
const root = path.resolve(__dirname, '..');
const E = require(path.join(root, 'dist/engines.js'));
const model = JSON.parse(fs.readFileSync(path.join(root, 'dist/assets/modelos.json'))).find(m => m.id === '102010');
const samples = ['knife-00', 'knife-03', 'knife-04', 'knife-05', 'knife-06', 'knife-07'];

function flat(o, p = '', out = {}) {
  if (o && typeof o === 'object') for (const [k, v] of Object.entries(o)) {
    if (typeof v === 'number') out[p + '/' + k] = v;
    else if (v && typeof v === 'object') flat(v, p + '/' + k, out);
  }
  return out;
}

assert.strictEqual(model.engine, 'affine');
assert.ok(model.rule && model.rule.rules);
let max = 0;
for (const name of samples) {
  const data = JSON.parse(fs.readFileSync(path.resolve(root, '..', 'geometria/modelos/102010/muestras', name + '.json'))).data;
  const dims = { L: data.knifeSize.L, W: data.knifeSize.W, H: data.knifeSize.H };
  const actual = flat(E.generate(model, dims));
  const expected = flat(data.layer.traditional);
  for (const key of Object.keys(expected)) {
    if (actual[key] === undefined) continue;
    max = Math.max(max, Math.abs(actual[key] - expected[key]));
  }
}
assert.ok(max < 1.9, `error afín ${max}`);
const base = E.generate(model, { L: 120.6, W: 60.6, H: 161.1 });
const original = flat(JSON.parse(fs.readFileSync(path.resolve(root, '..', 'geometria/modelos/102010/muestras/knife-00.json'))).data.layer.traditional);
for (const [k, v] of Object.entries(flat(base))) assert.ok(Math.abs(v - original[k]) < 1e-9, `base ${k}`);
for(const [L,W,tabs] of [[100,50,1],[100,49,1],[100,46,1],[100,45,2],[131,60,1],[132,60,2],[220,100,2],[139.7,60.6,2]]){
  const layer=E.generate(model,{L,W,H:161.1});
  assert.equal(layer.lockTabs,tabs);
  assert.equal(layer.cuts.length,tabs===2?92:80);
  assert.equal(layer.folds.length,12);
  assert.equal(layer.bleedCuts.at(-1).mtd,'Z');
  assert.ok(layer.faces.every(f=>f.dlist.length>2));
}
const reference=E.generate(model,{L:139.7,W:60.6,H:161.1});
assert.ok(Math.abs(reference.totalX-416.1)<1e-6);
assert.equal(reference.totalY,287.25);
assert.throws(()=>E.generate(model,{L:100,W:100,H:50}),/solapas/);
assert.ok(E.fieldBounds(model,model.dims,'L')[1]>139.7);
assert.ok(E.fieldBounds(model,{L:100,W:60,H:50},'W')[1]<100);
console.log(`102010 OK · ${samples.length} muestras · error afín ${max.toFixed(4)} mm · 80 y 92 cortes`);
