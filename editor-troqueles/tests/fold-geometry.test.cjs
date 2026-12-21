const test = require('node:test');
const assert = require('node:assert/strict');
const models = require('../dist/assets/modelos.json');
const engines = require('../dist/engines.js');
require('../dist/fold-geometry.js');

const ids = ['10001006', '200010', '102010'];
const near = (actual, expected, tolerance = 0.05) => {
  assert.ok(Math.abs(actual - expected) <= tolerance, `${actual} no coincide con ${expected} ± ${tolerance}`);
};
function bounds(polygons) {
  const points = polygons.flatMap(face => face.points);
  return [0, 1, 2].map(axis => [
    Math.min(...points.map(point => point[axis])),
    Math.max(...points.map(point => point[axis]))
  ]);
}
function face(id, model, progress, lid, name) {
  return globalThis.BoxFold.build(id, model.layer, model.dims, progress, lid).find(item => item.name === name);
}
function normal(polygon) {
  const points = polygon.points;
  const origin = points[0];
  for (let i = 1; i < points.length - 1; i++) {
    for (let j = i + 1; j < points.length; j++) {
      const a = points[i].map((value, axis) => value - origin[axis]);
      const b = points[j].map((value, axis) => value - origin[axis]);
      const cross = [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
      const length = Math.hypot(...cross);
      if (length > 1e-7) return cross.map(value => value / length);
    }
  }
  throw new Error(`${polygon.name} is degenerate`);
}
function parallel(a, b) {
  return Math.abs(a.reduce((sum, value, axis) => sum + value * b[axis], 0)) > 1 - 1e-6;
}

for (const id of ids) {
  const model = models.find(candidate => candidate.id === id);
  test(`${id} conserva contornos y vértices entre estados`, () => {
    const flatClosed = globalThis.BoxFold.build(id, model.layer, model.dims, 0, 0);
    const flatOpen = globalThis.BoxFold.build(id, model.layer, model.dims, 0, 1);
    const closed = globalThis.BoxFold.build(id, model.layer, model.dims, 1, 0);
    const open = globalThis.BoxFold.build(id, model.layer, model.dims, 1, 1);

    assert.deepEqual(flatOpen, flatClosed);
    assert.deepEqual(closed.map(face => face.name), model.layer.faces.map(face => face.name));
    for (const state of [flatClosed, closed, open]) {
      assert.equal(state.length, model.layer.faces.length);
      for (const face of state) {
        assert.ok(face.points.length >= 3, `${face.name} requiere un polígono`);
        assert.ok(Array.isArray(face.holes));
        for (const point of face.points) assert.ok(point.every(Number.isFinite));
      }
    }
    assert.deepEqual(
      closed.map(face => face.points.length),
      flatClosed.map(face => face.points.length)
    );
    assert.deepEqual(
      open.map(face => face.points.length),
      flatClosed.map(face => face.points.length)
    );
  });

  test(`${id} cierra al tamaño nominal y permite abrir las solapas`, () => {
    const closed = globalThis.BoxFold.build(id, model.layer, model.dims, 1, 0);
    const open = globalThis.BoxFold.build(id, model.layer, model.dims, 1, 1);
    const closedBounds = bounds(closed);
    const openBounds = bounds(open);
    const [length, height, depth] = [model.dims.L, model.dims.H, model.dims.W];

    const edgeTolerance = id === '200010' ? 0.05 : 0.6;
    near(closedBounds[1][1] - closedBounds[1][0], height, edgeTolerance);
    near(closedBounds[2][1] - closedBounds[2][0], depth, 0.05);
    near(closedBounds[0][1] - closedBounds[0][0], length, 0.05);
    near(closedBounds[1][0], 0, edgeTolerance);
    near(closedBounds[1][1], height, edgeTolerance);
    assert.ok(openBounds[1][1] > closedBounds[1][1] + 1, 'las solapas abiertas deben rebasar el borde superior');
  });

  test(`${id} interpola de cuerpo a solapas sin alterar ejes`, () => {
    const early = globalThis.BoxFold.build(id, model.layer, model.dims, 0.2, 0);
    const middle = globalThis.BoxFold.build(id, model.layer, model.dims, 0.55, 0);
    const late = globalThis.BoxFold.build(id, model.layer, model.dims, 0.85, 0);
    assert.notDeepEqual(early, middle);
    assert.notDeepEqual(middle, late);
    assert.equal(early.length, middle.length);
    assert.equal(middle.length, late.length);

    const smallAtStart = face(id, model, 0.2, 0, 'FRT');
    const smallAtMiddle = face(id, model, 0.55, 0, 'FRT');
    const topMain = id === '200010' ? 'HT' : 'HT2';
    const largeAtMiddle = face(id, model, 0.55, 0, topMain);
    const largeAtEnd = face(id, model, 0.85, 0, topMain);
    assert.equal(parallel(normal(smallAtStart), normal(face(id, model, 0.2, 0, 'FR'))), true);
    assert.equal(parallel(normal(smallAtMiddle), normal(face(id, model, 0.55, 0, 'FR'))), false, 'las solapas pequeñas pliegan tras el cuerpo');
    assert.equal(parallel(normal(largeAtMiddle), normal(face(id, model, 0.55, 0, 'H'))), true);
    assert.equal(parallel(normal(largeAtEnd), normal(face(id, model, 0.85, 0, 'H'))), false, 'las solapas grandes pliegan al final');
    assert.equal(parallel(normal(face(id, model, 1, 0, 'FRT')), normal(face(id, model, 1, 0.2, 'FRT'))), true, 'la tapa grande abre antes que las solapas pequeñas');
    assert.equal(parallel(normal(face(id, model, 1, 0, topMain)), normal(face(id, model, 1, 0.2, topMain))), false);
  });
}

test('rechaza progreso fuera de rango y despacha el mailer', () => {
  const model = models.find(candidate => candidate.id === ids[0]);
  assert.throws(() => globalThis.BoxFold.build(ids[0], model.layer, model.dims, 1.1, 0), /entre 0 y 1/);
  globalThis.BoxFoldMailer150010 = (...args) => args;
  const result = globalThis.BoxFold.build('150010', model.layer, model.dims, 0.5, 0.25);
  assert.deepEqual(result.slice(2), [0.5, 0.25]);
  delete globalThis.BoxFoldMailer150010;
});

test('las dimensiones editadas conservan ancho y profundidad al cerrar', () => {
  const edited = {
    '10001006': {L:65, W:35, H:115},
    '200010': {L:375, W:166, H:240},
    '102010': {L:90, W:45, H:90}
  };
  for (const [id, dims] of Object.entries(edited)) {
    const model = models.find(candidate => candidate.id === id);
    const layer = engines.generate(model, dims);
    const result = bounds(globalThis.BoxFold.build(id, layer, dims, 1, 0));
    near(result[0][1] - result[0][0], dims.L, 0.05);
    near(result[2][1] - result[2][0], dims.W, 0.05);
    near(result[1][1] - result[1][0], dims.H, 0.6);
  }
});

test('102010 pliega el fondo ranurado antes de los costados y deja la lengüeta para el final', () => {
  const model = models.find(m => m.id === '102010');
  const at = (name, t) => normal(face(model.id, model, t, 0, name));
  assert.ok(parallel(at('HB', .65), at('HB', 1)));
  assert.ok(!parallel(at('FRB', .65), at('FRB', 1)));
  assert.ok(parallel(at('FB', .65), at('F', .65)));
  assert.ok(parallel(at('FRB', .78), at('FRB', 1)));
  assert.ok(!parallel(at('FB', .78), at('FB', 1)));
});

test('los estuches abiertos conservan las solapas laterales inclinadas y la pestaña doblada', () => {
  for (const id of ['102010','10001006']) {
    const model = models.find(m => m.id === id);
    const open = name => normal(face(id, model, 1, 1, name));
    assert.ok(!parallel(open('HT1'), open('HT2')));
    for (const name of ['FRT','FLT']) near(Math.abs(open(name)[1]), Math.sin(34*Math.PI/180), 1e-6);
  }
});

test('200010 abre las solapas laterales para liberar la tapa', () => {
  const model = models.find(m => m.id === '200010');
  const open = name => normal(face(model.id, model, 1, 1, name));
  for (const name of ['FRT', 'FLT']) {
    near(Math.abs(open(name)[1]), Math.sin(34*Math.PI/180), 1e-6);
  }
});
