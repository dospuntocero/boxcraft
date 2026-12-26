const test = require('node:test');
const assert = require('node:assert/strict');
const models = require('../dist/assets/modelos.json');
const capabilities = require('../dist/assets/capacidades-materiales.json');
const engines = require('../dist/engines.js');
const {readFileSync} = require('node:fs');
const {join} = require('node:path');

// Test the same modules and load order as the published editor.
const html = readFileSync(join(__dirname, '../dist/index.html'), 'utf8');
for (const [,file] of html.matchAll(/<script src="(fold-[a-z-]+\.js)(?:\?[^"]*)?"/g)) {
  require('../dist/' + file);
}

for (const model of models) {
  const {id} = model;
  test(id + ': all material profiles produce finite, triangulated 3D panels', async () => {
    const {makePanel} = await import('../dist/fold-view.js');
    assert.ok(BoxFold.supports(id));
    const cap = capabilities[id];
    const dims = model.initialDims || model.dims;
    const original = {layer:engines.generate(model, dims), thickness:cap.originalThickness};
    for (const profile of [original, ...cap.physicalProfiles]) {
      const {layer, thickness} = profile;
      const size = profile === original ? dims : model.dims;
      const faces = BoxFold.build(id, layer, size, 1, 0);
      assert.equal(faces.length, layer.faces.length);
      const frames = [[0,0],[.4,0],[.8,0],[1,1]].map(([p,lid]) =>
        BoxFold.build(id, layer, size, p, lid));
      const moved = frame => frame.some((face,i) => face.points.some((point,j) =>
        point.some((v,k) => Math.abs(v - faces[i].points[j][k]) > 1e-5)));
      assert.ok(moved(frames[0]), 'the net must fold');
      assert.equal(moved(frames.at(-1)), !['180370','funda','220041'].includes(id), 'opening the lid');
      for (const frame of [...frames, faces]) {
        assert.equal(frame.length, faces.length);
        frame.forEach(({name, points}, i) => {
          assert.equal(name, faces[i].name);
          assert.equal(points.length, faces[i].points.length);
          assert.ok(points.every(p => p.length === 3 && p.every(Number.isFinite)));
        });
      }
      for (const [i,face] of faces.entries()) {
        const {mesh,update} = makePanel(face, face.thickness ?? thickness, []);
        const {geometry} = mesh;
        if (face.triangles || face.panels) {
          assert.ok(geometry.index.count >= 3 && geometry.index.count % 3 === 0);
          assert.ok(geometry.index.array.every(j => j < face.points.length));
          for (const frame of frames) {
            assert.deepEqual(frame[i].triangles, face.triangles);
            assert.deepEqual(frame[i].panels, face.panels);
            update(frame[i].points);
            assert.ok(geometry.attributes.normal.array.every(Number.isFinite));
          }
        } else assert.ok(geometry.groups[0]?.count >= 6, face.name + ' needs both caps');
        assert.ok(geometry.attributes.position.array.every(Number.isFinite));
        geometry.dispose();
      }
    }
  });
}

test('edited dimensions keep panel vertices rigid during assembly and opening', () => {
  for (const [id, dims] of Object.entries({
    '10001006':{L:65,W:35,H:115}, '102010':{L:90,W:45,H:90},
    '150010':{L:300,W:195,H:60}, '200010':{L:375,W:166,H:240}
  })) {
    const model = models.find(m => m.id === id);
    const layer = engines.generate(model, dims);
    const flat = BoxFold.build(id, layer, dims, 0, 0);
    const distances = points => points.map(([x,y,z]) =>
      Math.hypot(x-points[0][0], y-points[0][1], z-points[0][2]));
    for (const [progress, lid] of [[.37,0],[.81,0],[1,0],[1,.56],[1,1]]) {
      const result = BoxFold.build(id, layer, dims, progress, lid);
      assert.equal(result.length, flat.length);
      result.forEach(({points, name}, i) => {
        const original = distances(flat[i].points);
        assert.equal(name, flat[i].name);
        assert.equal(points.length, original.length);
        distances(points).forEach((value, j) =>
          assert.ok(Math.abs(value - original[j]) < 1e-6, id + ' ' + name));
      });
    }
  }
});

test('closed cartons contain the bottom tabs and keep the roof, handle and hanger upright', () => {
  for (const [id, extraHeight] of Object.entries({
    '112047':35, '112310':70, '10002003':38, '110060':0, '102610':0
  })) {
    const model = models.find(m => m.id === id);
    const dims = model.initialDims || model.dims;
    const layer = engines.generate(model, dims);
    const points = BoxFold.build(id, layer, dims, 1, 0).flatMap(f => f.points);
    const span = axis => {
      const values = points.map(p => p[axis]);
      return Math.max(...values) - Math.min(...values);
    };
    assert.ok(Math.abs(span(0) - dims.L) < 1, id + ' length');
    assert.ok(Math.abs(span(2) - dims.W) < 1, id + ' width');
    assert.ok(span(1) >= dims.H + extraHeight - .01, id + ' height');
  }
});

test('inside and outside caps keep distinct materials in flat and assembled poses', async () => {
  const {makePanel} = await import('../dist/fold-view.js');
  for (const model of models.filter(m => ['150010','102010','110060','102610'].includes(m.id))) {
    const dims = model.initialDims || model.dims;
    const layer = engines.generate(model, dims);
    const flat = BoxFold.build(model.id, layer, dims, 0, 0);
    for (const pose of [flat, BoxFold.build(model.id, layer, dims, 1, 1)]) {
      for (const [i,face] of pose.entries()) {
        const {mesh} = makePanel(face, 1, [], null, flat[i]);
        const geometry = mesh.geometry;
        const caps = geometry.groups.filter(g => g.materialIndex !== 1);
        assert.deepEqual(caps.map(g => g.materialIndex).sort(), [0,2]);
        assert.equal(caps[0].count, caps[1].count);
        for (const {start,count} of caps) {
          const z = geometry.attributes.position.getZ(start);
          for (let j=start; j<start+count; j++) assert.equal(geometry.attributes.position.getZ(j), z);
        }
        geometry.dispose();
      }
    }
  }
});

test('188060 keeps the gussets attached without stretching the stock at wide openings', () => {
  const model = models.find(m => m.id === '188060');
  for (const W of [20, 40.6, 45, 59, 60, 70]) {
    const dims = {...model.dims, W};
    const layer = engines.generate(model, dims);
    const lengths = (progress, lid) => BoxFold.build(model.id, layer, dims, progress, lid)
      .filter(face => face.triangles)
      .flatMap(({points, triangles}) => triangles.map((a,i) => {
        const b = triangles[i % 3 === 2 ? i-2 : i+1];
        return Math.hypot(...points[a].map((v,j) => v - points[b][j]));
      }));
    const flat = lengths(0,0);
    assert.ok(flat.length > 0);
    for (const progress of [.35, .8, 1]) {
      for (const lid of [0, .25, .5, .75, 1]) {
        const folded = lengths(progress, lid);
        folded.forEach((v,i) => assert.ok(Math.abs(v - flat[i]) < 1e-6, 'W=' + W));
      }
    }
  }
});
