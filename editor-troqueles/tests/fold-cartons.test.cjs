const test = require('node:test');
const assert = require('node:assert/strict');

require('../dist/fold-geometry.js');
require('../dist/fold-cartons.js');
const buildCarton = BoxFold.build;
const models = require('../dist/assets/modelos.json');
const ids = ['112047', '112310', '10002003', '110060', '102610'];

function byName(faces, name) {
  const face = faces.find(item => item.name === name);
  assert.ok(face, `missing ${name} face`);
  return face;
}

function values(faces) {
  return faces.flatMap(face => [...face.points, ...face.holes.flat()]).flat();
}

function bounds(points) {
  return [0, 1, 2].map(axis => {
    const values = points.map(point => point[axis]);
    return [Math.min(...values), Math.max(...values)];
  });
}

function centroid(points) {
  return points.reduce((result, point) => result.map((value, axis) => value + point[axis] / points.length), [0, 0, 0]);
}

test('fold-cartons starts flat and preserves all panels, holes, and finite coordinates', () => {
  for (const id of ids) {
    const model = models.find(item => item.id === id);
    assert.ok(model, `missing model ${id}`);
    const flat = buildCarton(id, model.layer, model.dims, 0, 0);
    const assembled = buildCarton(id, model.layer, model.dims, 1, 0.4);

    assert.deepEqual(flat.map(face => face.name), model.layer.faces.map(face => face.name));
    assert.deepEqual(
      assembled.map(face => ({name: face.name, points: face.points.length, holes: face.holes.map(ring => ring.length)})),
      flat.map(face => ({name: face.name, points: face.points.length, holes: face.holes.map(ring => ring.length)}))
    );
    assert.ok(values(flat).every(Number.isFinite), `${id}: flat result has non-finite coordinates`);
    assert.ok(values(assembled).every(Number.isFinite), `${id}: assembled result has non-finite coordinates`);
  }
});

test('fold-cartons uses lid to open the top closure while keeping the body assembled', () => {
  const lidFaces = {
    '112047': 'HT',
    '112310': 'HT1',
    '10002003': 'HT2',
    '110060': 'HT',
    '102610': 'FT'
  };

  for (const id of ids) {
    const model = models.find(item => item.id === id);
    const closed = buildCarton(id, model.layer, model.dims, 1, 0);
    const opened = buildCarton(id, model.layer, model.dims, 1, 1);
    const panelName = lidFaces[id];
    assert.notDeepEqual(byName(closed, panelName).points, byName(opened, panelName).points, `${id}: lid did not move`);
    assert.deepEqual(byName(closed, 'H').points, byName(opened, 'H').points, `${id}: root wall moved`);
  }
});

test('10002003 keeps its paired hanger holes aligned above the carton', () => {
  const model = models.find(item => item.id === '10002003');
  const closed = buildCarton('10002003', model.layer, model.dims, 1, 0);
  const front = byName(closed, 'F');
  const hanger = byName(closed, 'FT1');
  const frontHole = byName(closed, 'FT').holes[0];
  const hangerHole = hanger.holes[0];

  assert.equal(byName(closed, 'FT').holes.length, 1);
  assert.equal(hanger.holes.length, 1);
  assert.ok(bounds(hanger.points)[1][1] > bounds(front.points)[1][1] + 20, 'hanger should rise above the front wall');
  const [frontCenter, hangerCenter] = [centroid(frontHole), centroid(hangerHole)];
  assert.ok(Math.hypot(...frontCenter.map((value, axis) => value - hangerCenter[axis])) < 0.2,
    'the two hanger perforations should line up after folding');
});

test('fold-cartons rejects invalid progress, lid, and unsupported IDs', () => {
  const model = models.find(item => item.id === '112047');
  assert.throws(() => buildCarton('112047', model.layer, model.dims, -0.1, 0), RangeError);
  assert.throws(() => buildCarton('112047', model.layer, model.dims, 0, 1.1), RangeError);
  assert.throws(() => buildCarton('unknown', model.layer, model.dims, 0, 0), /no disponible/);
});
