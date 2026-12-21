const test = require('node:test');
const assert = require('node:assert/strict');
const models = require('../dist/assets/modelos.json');
const profiles = require('../dist/assets/capacidades-materiales.json');
const engines = require('../dist/engines.js');
for (const name of ['geometry','cartons','mailer','food','rigid']) require('../dist/fold-'+name+'.js');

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

// Curved stock and the hexagonal gussets have dedicated tests.
for (const model of models.filter(m=>!['187000','188060'].includes(m.id))) {
  test(model.id+' joins both sides of every crease throughout assembly',()=>{
    const dims=model.initialDims||model.dims;
    checkCreases(model,engines.generate(model,dims),dims);
    // The shipping carton already fills the stock width, so scale it down.
    const resized=Object.fromEntries(Object.entries(dims).map(([k,v])=>[k,v*(model.id==='200010' ? .9 : 1.1)]));
    checkCreases(model,engines.generate(model,resized),resized);
    for (const {layer} of profiles[model.id].physicalProfiles) checkCreases(model,layer,model.dims);
  });
}
