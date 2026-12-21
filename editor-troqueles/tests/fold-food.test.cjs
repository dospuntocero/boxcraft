const test = require('node:test');
const assert = require('node:assert/strict');
const models = require('../dist/assets/modelos.json');
require('../dist/fold-geometry.js');
require('../dist/fold-food.js');
const foldFood = BoxFold.build;

const ids = ['12109002', '180320', '15030101', '180370'];
const near = (actual, expected, tolerance = 1e-7) =>
  assert.ok(Math.abs(actual - expected) <= tolerance, `${actual} no coincide con ${expected}`);

function modelFor(id) {
  return models.find(model => model.id === id);
}

function pointsOf(face) {
  return [...face.points, ...face.holes.flat()];
}

function pairDistances(points) {
  return points.map(point => Math.hypot(
    point[0] - points[0][0],
    point[1] - points[0][1],
    point[2] - points[0][2]
  ));
}

function face(result, name) {
  const found = result.find(item => item.name === name);
  assert.ok(found, `falta la cara ${name}`);
  return found;
}

for (const id of ids) {
  const model = modelFor(id);

  test(`${id}: conserva caras, contornos y huecos durante el plegado`, () => {
    const flatClosed = foldFood(id, model.layer, model.dims, 0, 0);
    const flatOpen = foldFood(id, model.layer, model.dims, 0, 1);
    const closed = foldFood(id, model.layer, model.dims, 1, 0);
    const open = foldFood(id, model.layer, model.dims, 1, 1);

    assert.deepEqual(flatOpen, flatClosed);
    for (const result of [flatClosed, closed, open]) {
      assert.deepEqual(result.map(item => item.name), model.layer.faces.map(item => item.name));
      assert.equal(result.length, model.layer.faces.length);
      for (const item of result) {
        assert.ok(item.points.length >= 3, `${item.name} requiere un polígono`);
        assert.ok(Array.isArray(item.holes));
        for (const point of pointsOf(item)) {
          assert.equal(point.length, 3);
          assert.ok(point.every(Number.isFinite));
        }
      }
    }
    assert.deepEqual(closed.map(item => [item.points.length, item.holes.map(hole => hole.length)]),
      flatClosed.map(item => [item.points.length, item.holes.map(hole => hole.length)]));
    assert.deepEqual(open.map(item => [item.points.length, item.holes.map(hole => hole.length)]),
      flatClosed.map(item => [item.points.length, item.holes.map(hole => hole.length)]));
  });

  test(`${id}: los paneles siguen siendo rígidos y progresan por etapas`, () => {
    const flat = foldFood(id, model.layer, model.dims, 0, 0);
    for (const [progress, lid] of [[0.2, 0], [0.55, 0], [0.85, 0], [1, 0], [1, 0.5], [1, 1]]) {
      const result = foldFood(id, model.layer, model.dims, progress, lid);
      assert.equal(result.length, flat.length);
      result.forEach((item, index) => {
        const initialPoints = pointsOf(flat[index]);
        const transformedPoints = pointsOf(item);
        assert.equal(transformedPoints.length, initialPoints.length, item.name);
        const originalDistances = pairDistances(initialPoints);
        const transformedDistances = pairDistances(transformedPoints);
        transformedDistances.forEach((distance, pointIndex) =>
          near(distance, originalDistances[pointIndex]));
      });
    }
    assert.notDeepEqual(
      foldFood(id, model.layer, model.dims, 0.2, 0),
      foldFood(id, model.layer, model.dims, 0.85, 0)
    );
  });
}

test('12109002 alinea las dos mitades del asa al cambiar las medidas', () => {
  const model = modelFor('12109002');
  const engines = require('../dist/engines.js');
  for (const dims of [model.initialDims, {L:220,W:150,H:90}]) {
    const layer = engines.generate(model, dims);
    const closed = foldFood(model.id, layer, dims, 1, 0);
    const front = face(closed, 'FT2'), back = face(closed, 'FB2');
    const z = front.points[0][2];
    assert.ok([...front.points, ...back.points].every(p => Math.abs(p[2] - z) < 1));
    assert.ok(front.points.some(p => p[1] > dims.H));
  }
});

test('180320 pliega las pestañas de la ventana contra las paredes del prisma', () => {
  const model = modelFor('180320');
  const closed = foldFood(model.id, model.layer, model.dims, 1, 0);
  const span = axis => {
    const values = closed.flatMap(f => f.points.map(p => p[axis]));
    return Math.max(...values) - Math.min(...values);
  };
  near(span(0), model.dims.L, 1);
  near(span(1), model.dims.L, 1);
  near(span(2), model.dims.W, 1);
});


test('12109002 folds side slots into the handle last and releases them first', () => {
  const model = modelFor('12109002');
  const dims = model.initialDims;
  const layer = require('../dist/engines.js').generate(model, dims);
  const make = (progress, lid) => foldFood(model.id, layer, dims, progress, lid);
  const closed = make(1, 0);
  const handle = face(closed, 'FT2');
  // The first straight section after the hinge is the edge of the slot.
  const [, start, end] = face(closed, 'FL1').points;
  assert.ok(end[0] > start[0] && end[1] > start[1]);
  assert.ok(handle.points.some(([x,y]) => Math.hypot(x-end[0], y-end[1]) < 1),
    'the slot reaches the notch at the side of the handle');
  const released = make(1, .22);
  assert.deepEqual(face(released, 'FL1').points, face(make(.9, 0), 'FL1').points);
  assert.ok(face(released, 'FL1').points[2][0] < start[0]);
  assert.deepEqual(face(released, 'FT2').points, handle.points);
  assert.notDeepEqual(face(make(1, .61), 'FT2').points, handle.points);
});

test('15030101 lifts the window lid at the catalog opening', () => {
  const model = modelFor('15030101');
  const closed = face(foldFood(model.id, model.layer, model.dims, 1, 0), 'T');
  const reference = face(foldFood(model.id, model.layer, model.dims, 1, .62), 'T');
  const spanY = item => {
    const values = item.points.map(point => point[1]);
    return Math.max(...values) - Math.min(...values);
  };

  assert.ok(spanY(closed) < 1, 'the closed lid should be horizontal');
  assert.ok(spanY(reference) > model.dims.W * .8, 'the window rises above the base');
});

test('180320 y 15030101 conservan sus ventanas', () => {
  const sandwich = modelFor('180320');
  const cake = modelFor('15030101');
  assert.equal(face(foldFood('180320', sandwich.layer, sandwich.dims, 1, 0), 'F').holes.length, 1);
  assert.equal(face(foldFood('15030101', cake.layer, cake.dims, 1, 0), 'T').holes.length, 1);
});

test('lid abre los paneles articulados y no altera el envase abierto de papas', () => {
  for (const [id, panel] of [['12109002', 'FT1'], ['180320', 'F'], ['15030101', 'T']]) {
    const model = modelFor(id);
    assert.notDeepEqual(
      face(foldFood(id, model.layer, model.dims, 1, 0), panel),
      face(foldFood(id, model.layer, model.dims, 1, 1), panel),
      `${id} debe abrir su tapa`
    );
  }
  const model = modelFor('180370');
  assert.deepEqual(
    foldFood('180370', model.layer, model.dims, 1, 0),
    foldFood('180370', model.layer, model.dims, 1, 1)
  );
});

test('BoxFold rechaza ids y rangos inválidos', () => {
  const model = modelFor('12109002');
  assert.throws(() => foldFood('unknown', model.layer, model.dims, 1, 0), /no disponible/);
  assert.throws(() => foldFood('12109002', model.layer, model.dims, 1.01, 0), /entre 0 y 1/);
  assert.throws(() => foldFood('12109002', model.layer, model.dims, 1, -0.01), /entre 0 y 1/);
});
