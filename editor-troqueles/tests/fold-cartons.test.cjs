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

function spans(face) {
  return [0, 1, 2].map(axis => {
    const values = face.points.map(point => point[axis]);
    return Math.max(...values) - Math.min(...values);
  });
}

test('112310 releases side slots before separating the handle', () => {
  const model = models.find(item => item.id === '112310');
  for (const lid of [0, .22, 1]) {
    const assembled = buildCarton('112310', model.layer, model.dims, 1, lid);
    for (const name of ['FRT', 'FLT']) {
      const [width, height] = spans(byName(assembled, name));
      assert.ok(height > 70, name + ' should rise beside the handle');
      if (lid === 0) assert.ok(width > 35 && width < 45, name + ' should lean inward toward the handle');
      else assert.ok(width < .01, name + ' should release the handle');
      if (lid === .22) {
        const closed = buildCarton('112310', model.layer, model.dims, 1, 0);
        assert.deepEqual(byName(assembled,'HT2'), byName(closed,'HT2'));
      }
    }
  }
});

test('110060 opens with diagonal side ears and a slightly bent tuck tab', () => {
  const model = models.find(item => item.id === '110060');
  const closed = buildCarton('110060', model.layer, model.dims, 1, 0);
  const opened = buildCarton('110060', model.layer, model.dims, 1, 1);
  for (const name of ['HLT', 'HRT']) {
    const [width, height] = spans(byName(opened, name));
    assert.ok(width > 8 && height > 8, name + ' should open diagonally');
    assert.notDeepEqual(byName(closed, name).points, byName(opened, name).points);
  }
  assert.ok(spans(byName(opened, 'HT1'))[2] > 3, 'the tuck tab should turn slightly');
});

test('102610 opens with diagonal side ears and a turned end tab', () => {
  const model = models.find(item => item.id === '102610');
  const closed = buildCarton('102610', model.layer, model.dims, 1, 0);
  const opened = buildCarton('102610', model.layer, model.dims, 1, 1);
  for (const name of ['FLT', 'FRT']) {
    const [width, height] = spans(byName(opened, name));
    assert.ok(width > 20 && height > 20, name + ' should open diagonally');
    assert.notDeepEqual(byName(closed, name).points, byName(opened, name).points);
  }
  assert.ok(spans(byName(opened, 'FT1'))[2] > 4, 'the end tab should turn slightly');
});

test('fold-cartons rejects invalid progress, lid, and unsupported IDs', () => {
  const model = models.find(item => item.id === '112047');
  assert.throws(() => buildCarton('112047', model.layer, model.dims, -0.1, 0), RangeError);
  assert.throws(() => buildCarton('112047', model.layer, model.dims, 0, 1.1), RangeError);
  assert.throws(() => buildCarton('unknown', model.layer, model.dims, 0, 0), /no disponible/);
});
