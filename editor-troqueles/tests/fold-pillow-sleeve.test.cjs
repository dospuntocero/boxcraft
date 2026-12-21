const { test } = require('node:test');
const assert = require('node:assert/strict');

const engines = require('../dist/engines.js');
require('../dist/fold-geometry.js');
require('../dist/fold-special.js');
require('../dist/fold-sleeve.js');

function samePoint(a, b, tolerance = 1e-6) {
  return Math.hypot(...a.map((value, axis) => value - b[axis])) < tolerance;
}

test('187000: las hojas de los extremos mantienen contacto continuo con el cuerpo al cerrar', () => {
  const samples = [
    { L: 100, W: 31, H: 30 },
    { L: 100, W: 60, H: 10 },
    { L: 100, W: 152, H: 10 },
    { L: 100, W: 153, H: 10 },
    { L: 100, W: 228, H: 10 },
    { L: 60, W: 21, H: 20 }
  ];

  for (const dims of samples) {
    const layer = engines.pillow187000(dims);
    const closed = BoxFold.build('187000', layer, dims, 1, 0);
    const points = name => {
      const face = closed.find(candidate => candidate.name === name);
      assert.ok(face, `${name} falta para ${JSON.stringify(dims)}`);
      return face.points;
    };
    const front = points('F');
    const back = points('H');

    for (const [side, leaf] of [points('HB'), points('HT')].entries()) {
      assert.equal(leaf.length % 2, 0, `pares de puntos en ${JSON.stringify(dims)}`);
      for (let j = 0; j < leaf.length; j += 2) {
        const label = `${JSON.stringify(dims)} hoja ${side ? 'HT' : 'HB'} punto ${j / 2}`;
        assert.ok(samePoint(leaf[j + 1 - side], back[j + side]), `separación posterior en ${label}`);
        assert.ok(samePoint(leaf[j + side], front[front.length - 2 - j + side]), `separación frontal en ${label}`);
      }
    }
  }
});

test('funda: la pestaña guiada de 13 mm permanece dentro del panel en un costado de 10–13 mm', () => {
  for (const L of [10, 11, 12, 13, 14, 130]) {
    for (const W of [13, 80]) {
      const dims = { L, W, H: 80 };
      const layer = engines.sleeve(dims, 0.5);
      for (let step = 60; step <= 100; step++) {
        const tab = BoxFold.build('funda', layer, dims, step / 100, 0).find(face => face.name === 'P4');
        assert.ok(tab, `P4 falta para L=${L}, W=${W}, paso=${step}`);
        for (const [x, , z] of tab.points) {
          if (step === 100) assert.ok(x >= -1e-6 && x <= L + 1e-6 && z <= W + 1e-6, "La pestaña sobresale de la funda");
          if (x >= 0 && x <= L) {
            assert.ok(z >= -1e-6, `P4 cruza el panel para L=${L}, W=${W}, paso=${step}`);
          }
        }

        const edge = tab.points.slice(0, tab.points.length / 2);
        let span = 0;
        for (let i = 1; i < edge.length; i++) {
          span += Math.hypot(edge[i][0] - edge[i - 1][0], edge[i][2] - edge[i - 1][2]);
        }
        assert.ok(Math.abs(span - 13) < 1e-6, `longitud de pestaña para L=${L}, W=${W}, paso=${step}`);
      }
    }
  }
});
