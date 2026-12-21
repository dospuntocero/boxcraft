const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const models = JSON.parse(fs.readFileSync(path.join(root, 'dist/assets/modelos.json'), 'utf8'));
const engines = require(path.join(root, 'dist/engines.js'));
require(path.join(root, 'dist/fold-geometry.js'));
require(path.join(root, 'dist/fold-special.js'));

function model(id) {
  const result = models.find(candidate => candidate.id === id);
  assert.ok(result, `falta modelo ${id}`);
  return result;
}

function bounds(faces) {
  const points = faces.flatMap(face => face.points);
  return [0, 1, 2].map(axis => [
    Math.min(...points.map(point => point[axis])),
    Math.max(...points.map(point => point[axis]))
  ]);
}

function validateFaces(faces, expectedNames) {
  assert.deepEqual(faces.map(face => face.name), expectedNames);
  for (const face of faces) {
    assert.ok(face.points.length >= 3, `${face.name} debe tener puntos`);
    assert.ok(Array.isArray(face.holes), `${face.name} debe tener holes`);
    assert.ok(face.points.flat().every(Number.isFinite), `${face.name} contiene coordenadas inválidas`);
    if (face.dynamic) {
      assert.ok(Array.isArray(face.triangles) && face.triangles.length >= 3, `${face.name} debe tener triángulos`);
      assert.ok(face.triangles.every(index => Number.isInteger(index) && index >= 0 && index < face.points.length), `${face.name} tiene índices inválidos`);
    }
  }
}

function near(actual, expected, tolerance = 1e-5) {
  assert.ok(Math.abs(actual - expected) <= tolerance, `${actual} no coincide con ${expected} ± ${tolerance}`);
}

function distance(a, b) {
  return Math.hypot(...a.map((value, axis) => value - b[axis]));
}

function assertHingesMeet(layer, result, tolerance = 1e-5) {
  for (const fold of layer.folds) {
    const [parentName, childName] = fold.name.split('_');
    if (!parentName || !childName || fold.name === 'x') continue;
    const sourceParent = layer.faces.find(face => face.name === parentName);
    const sourceChild = layer.faces.find(face => face.name === childName);
    const parent = result.find(face => face.name === parentName);
    const child = result.find(face => face.name === childName);
    if (!sourceParent || !sourceChild || !parent || !child) continue;
    const parentPath = BoxFold.pathPoints(sourceParent.dlist);
    const childPath = BoxFold.pathPoints(sourceChild.dlist);
    for (const hingePoint of [[fold.x1, fold.y1], [fold.x2, fold.y2]]) {
      const indexAt = path => {
        let index = -1, nearest = Infinity;
        path.forEach((point, i) => {
          const gap = distance(point, hingePoint);
          if (gap < nearest) { nearest = gap; index = i; }
        });
        return nearest <= tolerance ? index : -1;
      };
      const parentIndex = indexAt(parentPath), childIndex = indexAt(childPath);
      if (parentIndex < 0 || childIndex < 0) continue;
      near(distance(parent.points[parentIndex], child.points[childIndex]), 0, tolerance);
    }
  }
}

test('187000 curva las caras y mantiene la costura mientras abre un extremo', () => {
  const descriptor = model('187000');
  for (const dims of [descriptor.dims, {L:143, W:82, H:26}]) {
    const layer = engines.generate(descriptor, dims);
    const names = layer.faces.map(face => face.name);
    const flat = BoxFold.build('187000', layer, dims, 0, 0);
    const closed = BoxFold.build('187000', layer, dims, 1, 0);
    const open = BoxFold.build('187000', layer, dims, 1, 1);

    for (const state of [flat, closed, open]) validateFaces(state, names);
    assert.ok(closed.find(face => face.name === 'H').points.some(point => Math.abs(point[1]) > 0.1), 'H debe curvarse');
    assert.ok(closed.find(face => face.name === 'F').points.some(point => Math.abs(point[1]) > 0.1), 'F debe curvarse');
    for (const name of ['H', 'F', 'HL']) {
      assert.deepEqual(open.find(face => face.name === name), closed.find(face => face.name === name), `${name} permanece cerrada al abrir el extremo`);
    }
    assert.notDeepEqual(open.find(face => face.name === 'HT').points, closed.find(face => face.name === 'HT').points, 'el extremo derecho debe abrirse');
    assert.notDeepEqual(closed, flat, 'el estado armado debe cambiar respecto al troquel plano');
    // End-flap roots follow the same curved edge samples as the main panels.
    const body = name => closed.find(face => face.name === name).points;
    const joined = (a, ai, b, bi) => near(distance(body(a)[ai], body(b)[bi]), 0);
    for (let row = 0; row <= 48; row++) {
      const reverseRow = 48 - row;
      joined('H', row * 2 + 1, 'HT', row * 2);
      joined('H', row * 2, 'HB', row * 2 + 1);
      joined('F', reverseRow * 2 + 1, 'FT', reverseRow * 2);
      joined('F', reverseRow * 2, 'FB', reverseRow * 2 + 1);
      if (row === 0 || row === 48) {
        joined('H', row * 2, 'F', reverseRow * 2);
        joined('H', row * 2 + 1, 'F', reverseRow * 2 + 1);
      }
    }
    const back = closed.find(face => face.name === 'H');
    const front = closed.find(face => face.name === 'F');
    const middleRow = Math.floor(back.points.length / 4);
    near(back.points[middleRow * 2][1], dims.H / 2);
    near(back.points[middleRow * 2][2], back.points[0][2] + dims.W / 2);
    near(front.points[middleRow * 2][1], -dims.H / 2);
    for (const progress of [0, 0.35, 0.72, 1]) {
      const state = BoxFold.build('187000', layer, dims, progress, progress === 1 ? 1 : 0);
      validateFaces(state, names);
      assert.deepEqual(state.map(face => face.points.length), flat.map(face => face.points.length));
      assert.deepEqual(state.map(face => face.triangles?.length || 0), flat.map(face => face.triangles?.length || 0));
    }
    assert.equal(flat.find(face => face.name === 'H').points[0][1], 0);
    assert.ok(bounds(closed).every(axis => axis.every(Number.isFinite)));
  }
});

test('188060 pliega el hexágono según su perfil y abre la tapa superior', () => {
  const descriptor = model('188060');
  for (const dims of [descriptor.dims, {L:110, W:45, H:190}]) {
    const layer = engines.generate(descriptor, dims);
    const names = layer.faces.map(face => face.name);
    const flat = BoxFold.build('188060', layer, dims, 0, 0);
    const closed = BoxFold.build('188060', layer, dims, 1, 0);
    const open = BoxFold.build('188060', layer, dims, 1, 1);
    for (const state of [flat, closed, open]) validateFaces(state, names);
    assertHingesMeet(layer, closed);

    assert.deepEqual(closed.map(face => face.points.length), flat.map(face => face.points.length));
    assert.notDeepEqual(closed, flat, 'el cuerpo debe plegarse');
    assert.notDeepEqual(open.find(face => face.name === 'BT').points, closed.find(face => face.name === 'BT').points, 'la tapa superior debe abrirse');
    assert.deepEqual(open.find(face => face.name === 'BB').points, closed.find(face => face.name === 'BB').points, 'la base conserva su cierre');

    const closedBounds = bounds(closed);
    const openBounds = bounds(open);
    assert.ok(closedBounds.flat().every(Number.isFinite));
    assert.ok(openBounds[1][1] >= closedBounds[1][1], 'la tapa abierta debe extenderse desde el cuerpo');

    const bevel = layer.faces.find(face => face.name === 'BR');
    const source = BoxFold.pathPoints(bevel.dlist);
    const hinge = layer.folds.find(fold => fold.name === 'B_BR');
    const point = closed.find(face => face.name === 'BR').points[1];
    const angle = Math.asin(dims.W / (2 * bevel.w));
    near(point[0], hinge.x1 + bevel.w * Math.cos(angle));
    near(point[1], bevel.w * Math.sin(angle));
    near(point[2], source[1][1]);
    const mid = BoxFold.build('188060', layer, dims, 0.5, 0);
    assert.notDeepEqual(mid, flat, 'progreso intermedio debe interpolar el plegado');
  }
});
