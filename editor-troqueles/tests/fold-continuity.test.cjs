const test = require('node:test');
const assert = require('node:assert/strict');
const models = require('../dist/assets/modelos.json');
const profiles = require('../dist/assets/capacidades-materiales.json');
const engines = require('../dist/engines.js');
for (const name of ['geometry','cartons','mailer','food','rigid','sleeve']) require('../dist/fold-'+name+'.js');

const distance = (a,b) => Math.hypot(...a.map((v,i) => b[i]-v));

// A split crease can end halfway along an edge, or on an interior ring
// (the finger tab of 112310). Locate it in the flat contours only once.
function locate(contours, point) {
  for (const [ring,path] of contours.entries()) {
    for (let i=0; i<path.length; i++) {
      const j=(i+1)%path.length;
      const a=path[i], b=path[j], length=distance(a,b);
      if (!length) continue;
      const t=distance(a,point)/length;
      if (t > 1.00001 || distance(a.map((v,k)=>v+t*(b[k]-v)),point) > 1e-4) continue;
      return face => {
        const vertices = ring ? face.holes[ring-1] : face.points;
        return vertices[i].map((v,k)=>v+t*(vertices[j][k]-v));
      };
    }
  }
}

function checkCreases(model,layer,dims) {
  const contours=layer.faces.map(face => [face.dlist,...(face.holes||[])].map(BoxFold.pathPoints));
  const hinges=layer.folds.map(fold=>{
    const ends=[[fold.x1,fold.y1],[fold.x2,fold.y2]];
    const shared=[];
    contours.forEach((rings,i)=>{
      const locations = ends.map(point=>locate(rings,point));
      if (locations.every(Boolean)) shared.push(faces=>locations.map(fn=>fn(faces[i])));
    });
    const label = model.id+' '+fold.name+' '+ends.join(' → ');
    assert.equal(shared.length,2,label);
    // Greyboard walls meet the base on their inner surface, half a sheet from the midplane.
    const allowance = /^[FT]G_/.test(fold.name) ? layer.thickness/2 : 0;
    return {shared,label,allowance};
  });
  for (const [p,lid] of [[0,0],[.2,0],[.35,0],[.57,0],[.82,0],[1,0],[1,.5],[1,1]]) {
    const faces=BoxFold.build(model.id,layer,dims,p,lid);
    for (const {shared,label,allowance} of hinges) {
      const [a,b]=shared.map(read=>read(faces));
      for (let i=0;i<2;i++) assert.ok(distance(a[i],b[i])<allowance+.001,label+' at '+p+'/'+lid+' gap '+distance(a[i],b[i]));
    }
  }
}

// Curved stock, hexagonal gussets and the continuous bag bottom have dedicated tests.
for (const model of models.filter(m=>!['187000','188060','220041'].includes(m.id))) {
  test(model.id+' joins both sides of every crease throughout assembly',()=>{
    const dims=model.initialDims||model.dims;
    checkCreases(model,engines.generate(model,dims),dims);
    // The shipping carton already fills the stock width, so scale it down.
    const resized=Object.fromEntries(Object.entries(dims).map(([k,v])=>[k,v*(model.id==='200010' ? .9 : 1.1)]));
    checkCreases(model,engines.generate(model,resized),resized);
    for (const {layer} of profiles[model.id].physicalProfiles) checkCreases(model,layer,model.dims);
  });
}

test('180320 keeps a square end and centers the window as length and width vary independently',()=>{
  const source=models.find(m=>m.id==='180320');
  const model={...source,bounds:source.expandedBounds};
  for (const L of [90,120,180]) for (const W of [56.25,75,112.5]) {
    const dims={L,W}, layer=engines.generate(model,dims);
    checkCreases(model,layer,dims);
    const faces=BoxFold.build(model.id,layer,dims,1,0);
    const points=name=>faces.find(f=>f.name===name).points;
    const depth=points('B')[0][2];
    for (const p of points('L')) assert.ok(Math.abs(p[2]-depth-W)<1e-6);
    assert.ok(Math.abs(points('R')[0][1]-L)<1e-6);
    assert.deepEqual(layer.faces.find(f=>f.name==='F').holes,layer.holes);
    const hole=faces.find(f=>f.name==='F').holes[0];
    const edges=hole.map(p=>p[2]-depth);
    assert.ok(Math.abs(Math.min(...edges)+Math.max(...edges)-W)<1e-6);
    assert.ok(Math.min(...edges)>0 && Math.max(...edges)<W);
  }
});

test('150010 rebuilds the paperboard contours from the resized cuts and slots',()=>{
  const Materials=require('../dist/materials.js');
  const stock=require('../dist/assets/materiales.json').materials;
  const model={...models.find(m=>m.id==='150010'),materialCapability:profiles['150010']};
  for (const dims of [{L:100,W:51,H:40},{L:300,W:180,H:55},{L:315,W:202,H:60}]) {
    const layer=Materials.generate(model,dims,{materialId:102,thickness:.42},stock);
    checkCreases(model,layer,dims);
    for (const face of layer.faces) {
      assert.ok(face.dlist.length>3);
      for (const p of face.dlist) {
        assert.ok(p.x>=0 && p.x<=layer.totalX+1e-6 && p.y>=0 && p.y<=layer.totalY+1e-6);
        if (p.mtd==='A') assert.ok(p.rx>0 && p.ry>0);
      }
    }
  }
});
