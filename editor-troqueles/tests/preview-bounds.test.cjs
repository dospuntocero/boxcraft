const test=require('node:test');
const assert=require('node:assert/strict');
const E=global.TroquelEngines=require('../dist/engines.js');
const D=require('../dist/dimensions.js');
const M=require('../dist/materials.js');
const models=require('../dist/assets/modelos.json');
const caps=require('../dist/assets/capacidades-materiales.json');
const model=id=>models.find(m=>m.id===id);

test('Outer dimensions use cut extents, active units and fixed preview strokes',()=>{
  const layer={totalX:254,totalY:127};
  const view=D.overall(layer,'in',25,true);
  assert.match(view,/>10 in</);
  assert.match(view,/>5 in</);
  assert.equal(view.match(/non-scaling-stroke/g).length,4);
  assert.match(D.overall(layer,'mm',25,false),/>254 mm</);
  const m=model('102010');
  const svg=D.markup(m,m.layer,m.dims,'mm',true);
  assert.equal(svg.match(/non-scaling-stroke/g).length,6);
  assert.equal(svg.match(/data-canvas-axis/g).length,3);
});

test('10001006 keeps 13 mm of usable panel and 187000 limits depth',()=>{
  const m=model('10001006'),p=model('187000');
  const [W]=E.fieldBounds(m,m.dims,'W');
  assert.ok(Math.abs(E.generate(m,{...m.dims,W}).faces.find(f=>f.name==='FL').w-13)<1e-7);
  for(const [L,max] of [[118,39.33],[100,33.33]]){
    const d={...p.dims,L};
    assert.equal(E.fieldBounds(p,d,'H')[1],max);
    E.generate(p,{...d,H:max});
    assert.throws(()=>E.generate(p,{...d,H:max+.01}),/tercio/);
  }
});

test('150010 paperboard slots reject reversed edges without changing E flute',()=>{
  const m={...model('150010'),materialCapability:caps[150010]};
  const card=M.modelFor(m,{materialId:102,thickness:.42});
  const dims={L:100,W:100,H:40};
  for(const [W,h] of [[100,319.92],[51,221.92]]){
    const layer=E.generate(card,{...dims,W});
    assert.equal(layer.totalX,263);
    assert.ok(Math.abs(layer.totalY-h)<1e-6);
    assert.equal(layer.bleedCuts.length,89);
  }
  assert.equal(Math.ceil(E.fieldBounds(card,dims,'W')[0]),51);
  assert.throws(()=>E.generate(card,{...dims,W:50}),/solapas/);
  const onda=E.generate(m,{L:200,W:100,H:50});
  assert.deepEqual([onda.totalX,onda.totalY].map(v=>Number(v.toFixed(2))),[413,350]);
});
