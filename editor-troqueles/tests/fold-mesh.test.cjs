const test = require('node:test');
const assert = require('node:assert/strict');
const models = require('../dist/assets/modelos.json');
const capabilities = require('../dist/assets/capacidades-materiales.json');
const engines = require('../dist/engines.js');
require('../dist/fold-geometry.js');
require('../dist/fold-mailer.js');

for (const id of ['10001006', '102010', '200010', '150010']) {
  test(id + ': all material profiles produce finite, triangulated 3D panels', async () => {
    const {makePanel} = await import('../dist/fold-view.js');
    const model = models.find(m => m.id === id);
    const cap = capabilities[id];
    const dims = model.initialDims || model.dims;
    const original = {layer:engines.generate(model, dims), thickness:cap.originalThickness};
    for (const profile of [original, ...cap.physicalProfiles]) {
      const {layer, thickness} = profile;
      const size = profile === original ? dims : model.dims;
      const faces = BoxFold.build(id, layer, size, 1, 0);
      assert.equal(faces.length, layer.faces.length);
      for (const face of faces) {
        const {mesh} = makePanel(face, thickness, []);
        const {geometry} = mesh;
        assert.ok(geometry.groups[0]?.count >= 6, face.name + ' needs both caps');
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
