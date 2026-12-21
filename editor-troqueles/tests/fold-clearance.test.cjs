const test = require('node:test');
const assert = require('node:assert/strict');
const models = require('../dist/assets/modelos.json');
const engines = require('../dist/engines.js');
for (const file of ['geometry','cartons','mailer','special','rigid','food','sleeve']) require('../dist/fold-'+file+'.js');

const sub = (a,b) => a.map((v,i) => v-b[i]);
const dot = (a,b) => a.reduce((s,v,i) => s+v*b[i],0);
const cross = (a,b) => a.map((_,i) => a[(i+1)%3]*b[(i+2)%3]-a[(i+2)%3]*b[(i+1)%3]);
const longest = vectors => vectors.reduce((a,b) => dot(a,a)>dot(b,b) ? a : b);

// Drop the dominant normal axis. An even/odd ray test includes concavities
// and holes, so a tab inserted through an actual slot remains legal.
function surface(name, points, holes=[]) {
  const origin = points[0];
  const vectors = points.map(p=>sub(p,origin));
  const axis = longest(vectors);
  const n = longest(vectors.map(v=>cross(axis,v)));
  const length = Math.hypot(...n);
  if (length < 1e-9) return []; // triangular strips taper to a point
  const normal = n.map(v=>v/length);
  const dominant = normal.map(Math.abs).indexOf(Math.max(...normal.map(Math.abs)));
  const x=(dominant+1)%3, y=(dominant+2)%3;
  const edges = [points,...holes].flatMap(ring=>ring.map((p,i)=>[p,ring[(i+1)%ring.length]]));
  const bounds = origin.map((_,i)=>{
    const values = points.map(p=>p[i]);
    return [Math.min(...values), Math.max(...values)];
  });
  function inside(p, margin) {
    let odd = false;
    for (const [a,b] of edges) {
      const v = sub(b,a), w = sub(p,a);
      const t = Math.max(0,Math.min(1,dot(w,v)/dot(v,v)||0));
      if (Math.hypot(...w.map((value,i)=>value-t*v[i])) <= margin) return false;
      if ((a[y]>p[y]) !== (b[y]>p[y]) && w[x]<v[x]*w[y]/v[y]) odd = !odd;
    }
    return odd;
  }
  return [{name,edges,bounds,inside,distance:p=>dot(sub(p,origin),normal)}];
}

function pierces(a,b,margin) {
  for (const [p,q] of a.edges) {
    const s=b.distance(p), t=b.distance(q);
    if (s*t>=0 || Math.min(Math.abs(s),Math.abs(t))<=margin) continue;
    const point = p.map((v,i)=>v+(q[i]-v)*s/(s-t));
    if (b.inside(point,margin)) return true;
  }
  return false;
}

function crossings(faces,margin,id) {
  const panels = faces.flatMap(f=>{
    if (f.panels) return f.panels.flatMap(ids=>surface(f.name,ids.map(i=>f.points[i]),ids===f.panels[0] ? f.holes : []));
    if (!f.triangles) return surface(f.name,f.points,f.holes);
    const strips=[];
    for (let i=0;i<f.triangles.length;i+=3) {
      strips.push(...surface(f.name,f.triangles.slice(i,i+3).map(j=>f.points[j])));
    }
    return strips;
  });
  const hits = [];
  for (let i=0;i<panels.length;i++) {
    const a=panels[i];
    for (let j=i+1;j<panels.length;j++) {
      const b=panels[j];
      if (a.name===b.name || a.bounds.some(([lo,hi],k)=>lo>b.bounds[k][1] || hi<b.bounds[k][0])) continue;
      // The hanger has two layers. At the shoulders of its tuck tab the
      // die deliberately seats the corners of both ears under that fold.
      const hanger = id==='10002003' && [a.name,b.name].includes('HT1') &&
        [a.name,b.name].some(name=>name==='FRT'||name==='FLT');
      const gap = hanger ? 2*margin : margin;
      if (pierces(a,b,gap) || pierces(b,a,gap)) hits.push(a.name+'/'+b.name);
    }
  }
  return hits;
}

test('detects a crossing but allows a tab through a slot',()=>{
  const tab = {name:'tab',points:[[0,0,-4],[0,0,4],[0,1,4],[0,1,-4]]};
  const square = r=>[[-r,-r,0],[r,-r,0],[r,r,0],[-r,r,0]];
  const lid = {name:'lid',points:square(5)};
  assert.deepEqual(crossings([lid,tab],.1),['lid/tab']);
  assert.deepEqual(crossings([{...lid,holes:[square(2)]},tab],.1),[]);
});

for (const model of models) {
  test(model.id+' flap clearance during folding, closing and reopening',()=>{
    const dims=model.initialDims||model.dims;
    const layer=engines.generate(model,dims);
    const margin = model.id==='366010' ? .15 : layer.thickness;
    assert.ok(margin>0);
    for (let i=1;i<=200;i++) {
      const p=Math.min(i/100,1), lid=Math.max(0,(i-100)/100);
      const faces=BoxFold.build(model.id,layer,dims,p,lid);
      assert.deepEqual(crossings(faces,margin+1e-6,model.id),[],model.id+' at '+p+'/'+lid);
    }
  });
}

// A whole tab can swing behind a wall between two samples. Test its tips
// against the receiving edge as well as checking polygon intersections.
for (const [id,tab,wall,sign,up=1] of [
  ['10001006','HT1','F',1], ['10001006','FB1','H',-1,-1],
  ['102010','HT1','F',1], ['10002003','HT1','F',1],
  ['10002003','FB1','H',-1,-1], ['110060','HT1','F',1],
  ['102610','FT1','H',-1], ['102610','FB1','H',-1,-1],
  ['15030101','T1','F',1]
]) {
  test(id+' keeps '+tab+' inside the receiving wall during insertion',()=>{
    const model=models.find(m=>m.id===id);
    const dims=model.initialDims||model.dims;
    const layer=engines.generate(model,dims);
    const points=(name,p,lid)=>BoxFold.build(id,layer,dims,p,lid).find(f=>f.name===name).points;
    const fixed=points(wall,1,0);
    const rim=Math.max(...fixed.map(p=>up*p[1]));
    const boundary=sign*fixed[0][2];
    for (let i=50;i<=200;i++) {
      const lip=points(tab,Math.min(i/100,1),Math.max(0,(i-100)/100));
      for (const [,y,z] of lip) {
        if (up*y<rim) assert.ok(sign*z<=boundary+1e-5,tab+' outside at '+i);
      }
    }
  });
}

test('188060 closes inside the bevel span and stops at contact for oversized flaps',()=>{
  const model=models.find(m=>m.id==='188060');
  for (const W of [20,40.6,60,70]) {
    const dims={...model.dims,W};
    const layer=engines.generate(model,dims);
    const faces=BoxFold.build(model.id,layer,dims,1,0);
    const box=faces.find(f=>f.name==='T').points[0][1];
    const tip=name=>faces.find(f=>f.name===name).points[0][1];
    assert.ok(Math.abs(tip('BT')-(W<=60?box:box/2))<1e-6);
    assert.ok(Math.abs(tip('TT')-(W<=60?0:box/2))<1e-6);
  }
});

// Use the same selection path as the editor. A captured stock profile may
// lock one or all dimensions, or use a different die from the reference.
const Materials=require('../dist/materials.js');
const stock=require('../dist/assets/materiales.json').materials;
const capabilities=require('../dist/assets/capacidades-materiales.json');
for (const source of models) {
  test(source.id+' clearance after changing stock and individual dimensions',()=>{
    const cap=capabilities[source.id];
    const model={...source,bounds:source.expandedBounds||source.bounds,materialCapability:cap};
    const base=model.initialDims||model.dims;
    let resized=0;
    for (const material of Materials.compatible(cap,stock)) {
      for (const thickness of Materials.thicknesses(cap,material)) {
        const physical={materialId:material.id,thickness};
        const {bounds}=Materials.modelFor(model,physical);
        const sizes=[base];
        for (const axis of Object.keys(base)) {
          const range=bounds?.[axis];
          if (!range || range[0]===range[1]) continue;
          const factor=model.id==='200010'||axis==='H' ? .9 : 1.1;
          sizes.push({...base,[axis]:base[axis]*factor});
          resized++;
        }
        for (const dims of sizes) {
          const layer=Materials.generate(model,dims,physical,stock);
          const label=JSON.stringify({id:model.id,physical,dims});
          assert.ok(Math.abs(layer.thickness-thickness)<1e-7,label);
          const margin=model.id==='366010' ? .15 : thickness;
          // Sample brief contacts at the same 1% resolution as the sliders.
          const steps=['150010','10002003','102010','102610','112310','15030101'].includes(model.id)?100:20;
          for (let i=1;i<=2*steps;i++) {
            const p=Math.min(i/steps,1), lid=Math.max(0,i/steps-1);
            const faces=BoxFold.build(model.id,layer,dims,p,lid);
            assert.equal(faces.length,layer.faces.length,label);
            assert.ok(faces.every(f=>f.points.length>=3 && f.points.every(v=>v.every(Number.isFinite))),label);
            assert.deepEqual(crossings(faces,margin+1e-6,model.id),[],label+' at '+p+'/'+lid);
          }
        }
      }
    }
    assert.ok(resized>0);
  });
}

test('12109002 seats the handle slots with different tray proportions',()=>{
  const source=models.find(m=>m.id==='12109002');
  const model={...source,bounds:source.expandedBounds};
  for (const dims of [{L:150,W:140,H:120},{L:260,W:140,H:120},{L:200,W:140,H:90}]) {
    const layer=engines.generate(model,dims);
    for (let i=85;i<=123;i++) {
      const faces=BoxFold.build(model.id,layer,dims,Math.min(i/100,1),Math.max(0,i/100-1));
      assert.deepEqual(crossings(faces,layer.thickness+1e-6,model.id),[],JSON.stringify(dims)+' at '+i);
    }
  }
});

test('12109002 stops before forcing overlapping handle radii or a short slot',()=>{
  const source=models.find(m=>m.id==='12109002');
  const model={...source,bounds:source.expandedBounds};
  for (const dims of [{L:50,W:140,H:120},{L:200,W:140,H:40}]) {
    const layer=engines.generate(model,dims);
    const {limit}=BoxFoldFoodFit(layer);
    assert.ok(limit<1);
    const closed=BoxFold.build(model.id,layer,dims,1,0);
    assert.deepEqual(closed,BoxFold.build(model.id,layer,dims,limit,0));
    assert.deepEqual(crossings(closed,layer.thickness+1e-6,model.id),[]);
  }
});

test('102010 guides the long tongue past the dust flaps without stretching it',()=>{
  const source=models.find(m=>m.id==='102010');
  const model={...source,bounds:source.expandedBounds};
  for (const dims of [{L:250,W:20,H:161.1},{L:200,W:60.6,H:161.1}]) {
    const layer=engines.generate(model,dims);
    const strips=faces=>{
      const p=faces.find(f=>f.name==='HT1').points;
      return p.slice(1,8).map((v,i)=>Math.hypot(...sub(v,p[i])));
    };
    const original=strips(BoxFold.build(model.id,layer,dims,0,0));
    for (let i=70;i<=170;i++) {
      const faces=BoxFold.build(model.id,layer,dims,Math.min(i/100,1),Math.max(0,i/100-1));
      assert.deepEqual(crossings(faces,layer.thickness+1e-6,model.id),[],JSON.stringify(dims)+' at '+i);
      strips(faces).forEach((value,k)=>assert.ok(Math.abs(value-original[k])<1e-6));
    }
  }
});
