const test = require('node:test');
const assert = require('node:assert/strict');

global.I18n = {t: key => key, locale: 'es-CL'};
global.TroquelEngines = require('../dist/engines.js');
require('../dist/fold-geometry.js');
const Materials = require('../dist/materials.js');
const buildMailer = require('../dist/fold-mailer.js');
const models = require('../dist/assets/modelos.json');
const capabilities = require('../dist/assets/capacidades-materiales.json');
const materials = require('../dist/assets/materiales.json').materials;
const sourceModel = models.find(model => model.id === '150010');
const capability = capabilities['150010'];
const model = {...sourceModel, materialCapability: capability};

function namedFace(faces, name) {
  const face = faces.find(item => item.name === name);
  assert.ok(face, `missing ${name} face`);
  return face;
}

function bounds(points) {
  return points.reduce((result, point) => {
    result.minX = Math.min(result.minX, point[0]);
    result.maxX = Math.max(result.maxX, point[0]);
    result.minY = Math.min(result.minY, point[1]);
    result.maxY = Math.max(result.maxY, point[1]);
    result.minZ = Math.min(result.minZ, point[2]);
    result.maxZ = Math.max(result.maxZ, point[2]);
    return result;
  }, {minX: Infinity, maxX: -Infinity, minY: Infinity, maxY: -Infinity, minZ: Infinity, maxZ: -Infinity});
}

test('150010 keeps H fixed while F opens upward toward negative Z', () => {
  const closed = buildMailer(sourceModel.layer, sourceModel.dims, 1, 0);
  const opened = buildMailer(sourceModel.layer, sourceModel.dims, 1, 1);
  const baseClosed = namedFace(closed, 'H');
  const baseOpened = namedFace(opened, 'H');
  const lidClosed = namedFace(closed, 'F');
  const lidOpened = namedFace(opened, 'F');

  assert.deepEqual(baseOpened.points, baseClosed.points);
  assert.deepEqual(baseOpened.holes, baseClosed.holes);
  assert.equal(sourceModel.layer.holes.length, 4, 'source dieline should contain four lock slots');
  assert.equal(baseClosed.holes.length, 0, 'H contour already carries the four slots');
  assert.equal(baseClosed.points.length, global.BoxFold.pathPoints(sourceModel.layer.faces.find(face => face.name === 'H').dlist).length);
  assert.ok(baseClosed.points.every(point => Math.abs(point[1]) < 1e-7), 'H should stay on the XZ floor');

  const closedBounds = bounds(lidClosed.points);
  const openBounds = bounds(lidOpened.points);
  assert.ok(openBounds.minY >= sourceModel.dims.H - 1, 'open lid should not pass below the box top');
  assert.ok(openBounds.maxY > closedBounds.maxY + sourceModel.dims.H * 0.5, 'open lid should rise above its closed height');
  assert.ok(openBounds.minZ < closedBounds.minZ - sourceModel.dims.H * 0.5, 'open lid should swing toward negative Z');
  assert.ok(openBounds.maxZ <= closedBounds.maxZ - sourceModel.dims.W * 0.5, 'open lid should rotate away from the positive-Z camera side');
});

test('150010 preserves the source face order and vertex counts across progress and lid states', () => {
  const reference = buildMailer(sourceModel.layer, sourceModel.dims, 0, 0);
  const referenceShapes = reference.map(face => ({name: face.name, points: face.points.length, holes: face.holes.map(ring => ring.length)}));
  assert.equal(reference.length, 19);
  for (const [progress, lid] of [[0.25, 0], [0.5, 0.4], [1, 1]]) {
    const result = buildMailer(sourceModel.layer, sourceModel.dims, progress, lid);
    assert.deepEqual(result.map(face => ({name: face.name, points: face.points.length, holes: face.holes.map(ring => ring.length)})), referenceShapes);
    assert.ok(result.flatMap(face => [...face.points, ...face.holes.flat()]).flat().every(Number.isFinite));
  }
});

test('150010 supports all physical profiles with their actual 17- or 19-face layers', () => {
  assert.equal(capability.physicalProfiles.length, 16);
  assert.equal(sourceModel.layer.faces.length, 19);

  const faceCounts = new Set();
  for (const profile of capability.physicalProfiles) {
    const physical = {materialId: profile.materialIds[0], thickness: profile.thickness};
    const layer = Materials.generate(model, sourceModel.dims, physical, materials);
    const faces = buildMailer(layer, sourceModel.dims, 1, 0.5);
    const expectedNames = layer.faces.map(face => face.name);

    assert.ok([17, 19].includes(layer.faces.length), `unexpected ${layer.faces.length}-face physical layer`);
    assert.deepEqual(faces.map(face => face.name), expectedNames);
    assert.equal(faces.reduce((count, face) => count + face.holes.length, 0), 0, 'slots stay in H contour without duplicated rings');
    assert.ok(faces.flatMap(face => [...face.points, ...face.holes.flat()]).flat().every(Number.isFinite));
    faceCounts.add(layer.faces.length);
  }
  assert.deepEqual([...faceCounts].sort(), [17, 19]);
});

test('150010 tucks the lid wings inside the double walls and folds the skirt before insertion', () => {
  const build = progress => buildMailer(sourceModel.layer, sourceModel.dims, progress, 0);
  const closed = build(1);
  const extent = (state,name) => bounds(namedFace(state,name).points);
  assert.ok(extent(closed,'FL').maxX > extent(closed,'HL').maxX + 1);
  assert.ok(extent(closed,'FR').minX < extent(closed,'HR').minX - 1);
  const early = build(.77);
  assert.ok(extent(early,'FT').maxZ - extent(early,'FT').minZ > 10);
});
