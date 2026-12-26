const test = require('node:test');
const assert = require('node:assert/strict');
const models = require('../dist/assets/modelos.json');
const profiles = require('../dist/assets/capacidades-materiales.json');
const engines = require('../dist/engines.js');
for (const file of ['geometry','cartons','special','food','sleeve']) require('../dist/fold-'+file+'.js');

// Measure the rendered planes, including the displacement of the mesh.
// A crossing test alone cannot detect coincident surfaces.
function rendered(face) {
  return face.points.map(p=>p.map((v,i)=>v+(face.renderOffset?.[i] ?? 0)));
}
function checkGap(faces, tab, panel, normal, thickness) {
  const origin = rendered(faces[panel])[0];
  const distance = p=>normal.reduce((sum,n,i)=>sum+n*(p[i]-origin[i]),0);
  for (const p of rendered(faces[panel])) assert.ok(Math.abs(distance(p))<1e-5,panel);
  for (const p of rendered(faces[tab])) {
    assert.ok(distance(p)>thickness, tab+' vs '+panel+' gap '+distance(p)+' stock '+thickness);
  }
}

for (const [id,panel] of Object.entries({
  '10001006':'FL','200010':'FL','102010':'FL','112047':'R','112310':'FL',
  '10002003':'FL','102610':'FR','funda':'P0','220041':'P0','188060':'TR','180370':'HL'
})) {
  test(id+' keeps the glue strip behind the printed wall',()=>{
    const model=models.find(m=>m.id===id);
    const dims=model.initialDims||model.dims;
    const original=engines.generate(model,dims);
    for (const {layer,thickness} of [ {layer:original,thickness:original.thickness},
      ...profiles[id].physicalProfiles.filter(p=>p.layer)]) {
      const stock={...layer,thickness};
      const size=layer===original?dims:model.dims;
      const build=(p,lid)=>Object.fromEntries(BoxFold.build(id,stock,size,p,lid).map(f=>[f.name,f]));
      for (const face of Object.values(build(0,0))) assert.ok(!face.renderOffset || face.renderOffset.every(x=>x===0));
      if (['FL','FR','R'].includes(panel)) {
        const close=['10001006','102010','200010'].includes(id) ? .44 : .36;
        for (const delta of [.01,.005,.001,.0001]) {
          const faces=build(close-delta,0);
          const wall=rendered(faces[panel]).sort((a,b)=>a[2]-b[2]);
          const [x,,z]=wall[0], [u,,w]=wall.at(-1);
          const length=Math.hypot(w-z,u-x);
          checkGap(faces,'HL',panel,[(w-z)/length,0,(x-u)/length],thickness);
        }
      }
      for (const lid of [0,.5,1]) {
        const faces=build(1,lid);
        if (panel==='P0') checkGap(faces,'P4',panel,[0,0,1],thickness);
        else if (id==='188060') {
          const [a,b]=faces.TR.points;
          const dx=a[0]-b[0], dy=a[1]-b[1], length=Math.hypot(dx,dy);
          checkGap(faces,'FL',panel,[dy/length,-dx/length,0],thickness);
        } else if (id==='180370') {
          for (const [side,sign] of [['L',1],['R',-1]]) {
            const points=faces['H'+side].points;
            const low=points.reduce((a,b)=>a[1]<b[1]?a:b);
            const high=points.reduce((a,b)=>a[1]>b[1]?a:b);
            const slope=(low[0]-high[0])/(high[1]-low[1]);
            const k=sign/Math.hypot(1,slope);
            checkGap(faces,'F'+side+'1','H'+side,[k,k*slope,0],thickness);
          }
        } else checkGap(faces,'HL',panel,[1,0,0],thickness);
      }
    }
  });
}

test('187000 keeps the curved tongue between both shells',()=>{
  const model=models.find(m=>m.id==='187000');
  const layer=engines.generate(model,model.dims);
  const faces=BoxFold.build(model.id,layer,model.dims,1,0);
  const front=faces.find(f=>f.name==='F').points.filter((_,i)=>i%2===0).reverse();
  for (const [,y,z] of faces.find(f=>f.name==='HL').points) {
    if (z<=front[0][2]+1e-6) continue;
    const i=front.findIndex(p=>p[2]>=z);
    const [,y0,z0]=front[i-1], [,y1,z1]=front[i];
    const skin=y0+(y1-y0)*(z-z0)/(z1-z0);
    assert.ok(y>skin && y< -skin);
  }
});
