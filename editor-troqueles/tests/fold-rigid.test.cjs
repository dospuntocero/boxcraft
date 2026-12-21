const test = require('node:test');
const assert = require('node:assert/strict');
const engines = require('../dist/engines.js');
const model = require('../dist/assets/modelos.json').find(m=>m.id==='366010');
require('../dist/fold-geometry.js');
require('../dist/fold-rigid.js');

for (const thickness of [1.5, 1.75, 2, 2.25, 2.5]) {
  test('366010: board, paper and removable lid at '+thickness+' mm', () => {
    for (const dims of [{L:160,W:80,H:30}, {L:220,W:140,H:70}]) {
      const layer = engines.generate(model, dims, {thickness});
      const build = (p,lid) => BoxFold.build(model.id, layer, dims, p, lid);
      const flat = build(0,0), closed = build(1,0), open = build(1,1);
      assert.equal(flat.length,60);
      assert.equal(closed.filter(f=>f.board).length,10);
      assert.ok(closed.every(f=>f.thickness === (f.board ? thickness : .15)));
      assert.ok(flat.every(f=>f.points.every(p=>p[1]===0)));
      const base = faces => faces.filter(f=>f.name.startsWith('F'));
      const cover = faces => faces.filter(f=>f.name.startsWith('T'));
      assert.deepEqual(base(closed),base(open));
      const top = Math.max(...base(open).flatMap(f=>f.points.map(p=>p[1])));
      const low = faces => Math.min(...cover(faces).flatMap(f=>f.points.map(p=>p[1])));
      assert.ok(low(open) > top);
      assert.ok(low(closed) < thickness);
      const center = name => {
        const points = closed.find(f=>f.name===name).points;
        return [0,2].map(i=>{
          const xs = points.map(p=>p[i]);
          return (Math.min(...xs)+Math.max(...xs))/2;
        });
      };
      for (const name of ['FP_B','TG_T1','TP_T']) {
        assert.ok(center(name).every((v,i)=>Math.abs(v-center('FG_B1')[i])<.02));
      }
      const centerY = name => {
        const points = closed.find(f=>f.name===name).points;
        return points.reduce((sum,p)=>sum+p[1]/points.length,0);
      };
      // The base wrap sits against the underside of its board. The lid flips
      // over so its wrap faces upward, with the same stock clearance.
      const wrapOffset = (thickness + .15) / 2;
      assert.ok(Math.abs(centerY('FG_B1') - centerY('FP_B') - wrapOffset) < .02);
      assert.ok(Math.abs(centerY('TP_T') - centerY('TG_T1') - wrapOffset) < .02);
    }
  });
}

test('366010 paper returns fit between the inner walls of both trays',()=>{
  for (const thickness of [1.5,1.75,2,2.25,2.5]) {
    for (const dims of [{L:160,W:80,H:30},{L:220,W:140,H:70}]) {
      const layer=engines.generate(model,dims,{thickness});
      const faces=BoxFold.build(model.id,layer,dims,1,0);
      for (const tray of ['FP_B','TP_T']) {
        const points=side=>faces.find(f=>f.name===tray+side+'2').points;
        const left=points('L')[0][0],right=points('R')[0][0];
        for (const [side,indices] of [['H',[2,3]],['F',[3,4]]]) {
          const edge=indices.map(i=>points(side)[i][0]).sort((a,b)=>a-b);
          assert.ok(Math.abs(edge[0]-left)<1e-6 && Math.abs(edge[1]-right)<1e-6);
        }
      }
    }
  }
});
