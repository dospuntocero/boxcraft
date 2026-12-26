const test=require('node:test');
const assert=require('node:assert/strict');
const models=require('../dist/assets/modelos.json');
const caps=require('../dist/assets/capacidades-materiales.json');
const E=require('../dist/engines.js');
require('../dist/fold-geometry.js');
require('../dist/fold-sleeve.js');
const model=models.find(m=>m.id==='220041');
const extents=faces=>[0,1,2].map(axis=>{const values=faces.flatMap(f=>f.points.map(p=>p[axis]));return Math.max(...values)-Math.min(...values)});
test('220041: dos asas iguales y fondo con fuelles en cada tamaño admitido',()=>{
  assert.equal(caps[model.id].originalMaterialId,108);
  for(const L of [150,220,300])for(const W of [40,80,100])for(const H of [120,280,450]){
    const layer=E.generate(model,{L,W,H});
    assert.equal(layer.totalX,2*(L+W)+20);assert.equal(layer.totalY,H+.75*W);
    assert.equal(layer.holes.length,2);assert.equal(layer.faces.length,10);
    for(const [i,ring] of layer.holes.entries()){
      const points=BoxFold.pathPoints(ring),left=i*(L+W);
      assert.ok(points.every(p=>p[0]>=left+20-1e-6&&p[0]<=left+L-20+1e-6&&p[1]>=15&&p[1]<H-W/2));
    }
    for(let i=0;i<layer.holes[0].length;i++){const a=layer.holes[0][i],b=layer.holes[1][i];assert.equal(a.mtd,b.mtd);if(a.x!==undefined){assert.ok(Math.abs(b.x-a.x-L-W)<1e-7);assert.equal(a.y,b.y);}}
  }
  assert.throws(()=>E.generate(model,{L:149,W:80,H:280}));
  assert.throws(()=>E.generate(model,{L:220,W:101,H:280}));
});
test('220041: el armado conserva las aberturas y la medida nominal de la bolsa abierta',()=>{
  const layer=E.generate(model,model.dims);
  assert.ok(BoxFold.supports('220041'));
  const flat=BoxFold.build('220041',layer,model.dims,0,0);
  const assembled=BoxFold.build('220041',layer,model.dims,1,0);
  assert.deepEqual(extents(flat).map(Math.round),[620,340,0]);
  assert.deepEqual(extents(assembled).map(Math.round),[220,280,80]);
  assert.equal(assembled.flatMap(f=>f.holes).length,2);
  assert.equal(BoxFold.build('220041',layer,model.dims,1,1).length,10);
  for(let p=0;p<=1;p+=.05){const pose=BoxFold.build('220041',layer,model.dims,p,0);assert.ok(pose.flatMap(f=>f.points).flat().every(Number.isFinite));}
});

test('220041: el papel sigue unido al comprimir los fuelles y cerrar el fondo',()=>{
  const distance=(a,b)=>Math.hypot(...a.map((v,i)=>v-b[i]));
  const joined=(a,b)=>assert.ok(distance(a,b)<1e-6);
  for(const dims of [model.dims,{L:150,W:100,H:120},{L:300,W:40,H:450}]){
    const layer=E.generate(model,dims);
    for(let i=0;i<=100;i++){
      const faces=BoxFold.build(model.id,layer,dims,i/100,0);
      const p=Object.fromEntries(faces.map(f=>[f.name,f.points]));
      for(let j=0;j<5;j++){
        const wall=p['P'+j], base=p['B'+j];
        joined(wall[3],base[0]);
        joined(wall[2],base[1]);
        if(j<4) joined(base[2],p['B'+(j+1)].at(j===3?-1:3));
        if(j===1||j===3){
          joined(wall[5],base[4]);
          for(const end of [0,1]) assert.ok(Math.abs(distance(wall[end],wall[4])-dims.W/2)<1e-6);
        }
      }
      // The leading edge is free until the glue seam reaches it.
      const depth=.75*dims.W;
      assert.ok(Math.abs(distance(p.B0[0],p.B0[3])-depth)<1e-6,
        'B0 left edge stretched at '+i+'%');
      if(i<49) joined(p.B0[3],[0,-dims.H-depth,0]);
      else {
        joined(p.P4[0],p.P0[0]);
        joined(p.B0[3],p.B3[2]);
      }
      if(i===55) assert.ok(p.P1[4][0]<dims.L-dims.W/3 && p.P3[4][0]>dims.W/3);
      if(i===89) {
        assert.ok(Math.abs(p.B0[4][1]+dims.H)<1e-6);
        assert.ok(p.B2[4][1]<-dims.H-1);
      }
      if(i===100) for(const f of faces.filter(f=>f.name.startsWith('B')))
        assert.ok(f.points.every(v=>Math.abs(v[1]+dims.H)<1e-6));
    }
  }
});

test('220041: la pestaña entra por detrás del frente sin competir con la gráfica',()=>{
  for(const dims of [model.dims,{L:150,W:40,H:120},{L:300,W:100,H:450}]){
    const layer=E.generate(model,dims);
    for(let i=0;i<=100;i++){
      const faces=BoxFold.build(model.id,layer,dims,i/100,0);
      const tab=faces.find(f=>f.name==='P4');
      const [dx,,dz]=tab.renderOffset;
      if(i===0) assert.deepEqual(tab.renderOffset,[0,0,0]);
      if(i>=42 && tab.points[1][0]+dx>=0){
        for(const point of tab.points) assert.ok(point[2]+dz>layer.thickness);
      }
      if(i===100){
        const levels=faces.filter(f=>f.name.startsWith('B')).map(f=>f.renderOffset?.[1]||0);
        assert.equal(new Set(levels).size,4);
      }
    }
  }
});
