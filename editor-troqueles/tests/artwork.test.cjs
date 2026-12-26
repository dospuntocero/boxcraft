const test = require('node:test');
const assert = require('node:assert/strict');
const models = require('../dist/assets/modelos.json');
const engines = require('../dist/engines.js');
const html = require('node:fs').readFileSync(__dirname+'/../dist/index.html','utf8');
for (const [,file] of html.matchAll(/src="(fold-[a-z-]+\.js)/g)) require('../dist/'+file);

test('artwork stays registered to the flat net when loaded mid-fold', async () => {
  const {makePanel, mapArtwork, sheetOffset} = await import('../dist/fold-view.js');
  for (const model of models) {
    const dims = model.initialDims || model.dims;
    const layer = engines.generate(model,dims);
    const flat = BoxFold.build(model.id,layer,dims,0,0);
    const offset = sheetOffset(flat,layer);
    const folded = BoxFold.build(model.id,layer,dims,.75,.3);
    for (const [i,face] of folded.entries()) {
      const panel = makePanel(face,.5,[]);
      mapArtwork(panel,flat[i],layer,offset);
      const {geometry} = panel.mesh;
      const {uv,position} = geometry.attributes;
      assert.equal(uv.count,position.count);
      assert.ok(uv.array.every(v => v >= -.001 && v <= 1.001),model.id+' '+face.name);
      const [x,y,z] = flat[i].points[0];
      const u = (x+offset.x)/layer.totalX;
      const v = 1-(offset.horizontal ? z : offset.y-y)/layer.totalY;
      assert.ok(uv.array.some((val,j)=>j%2===0 && Math.hypot(val-u,uv.array[j+1]-v)<.0001),model.id+' '+face.name);
      geometry.dispose();
    }
  }
});
