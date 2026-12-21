const test = require('node:test');
const assert = require('node:assert/strict');
const models = require('../dist/assets/modelos.json');
const capabilities = require('../dist/assets/capacidades-materiales.json');
const engines = require('../dist/engines.js');
require('../dist/fold-geometry.js');
require('../dist/fold-sleeve.js');

const endpointTolerance = 1e-5;
const overlapTolerance = 0.05;

function commandSegments(commands, pathName) {
  const segments = [];
  let current = null;
  let start = null;
  function add(to) {
    if (current && Math.hypot(to[0]-current[0], to[1]-current[1]) > endpointTolerance) {
      segments.push({a:current, b:to, path:pathName});
    }
    current = to;
  }

  for (const command of commands || []) {
    if (command.mtd === 'M') {
      current = [command.x, command.y];
      start = current;
    } else if (command.mtd === 'L') {
      add([command.x, command.y]);
    } else if ((command.mtd === 'A' || command.mtd === 'Q') && current) {
      const sampled = BoxFold.pathPoints([
        {mtd:'M', x:current[0], y:current[1]}, command
      ]);
      for (const point of sampled.slice(1)) add(point);
    } else if (command.mtd === 'Z' && current && start) {
      add(start);
      current = start;
    }
  }
  return segments;
}

function pathSegments(path) {
  const tokens = path.match(/[MLAQZ]|[-+]?(?:\d*\.\d+|\d+\.?\d*)(?:[eE][-+]?\d+)?/g) || [];
  const commands = [];
  let i = 0;
  while (i < tokens.length) {
    const mtd = tokens[i++];
    const count = mtd === 'A' ? 7 : mtd === 'Q' ? 4 : mtd === 'Z' ? 0 : 2;
    if (!['M','L','A','Q','Z'].includes(mtd) || i + count > tokens.length) {
      throw new Error('Unsupported fold path ' + path);
    }
    const v = tokens.slice(i, i+count).map(Number);
    i += count;
    const command = {mtd};
    if (mtd === 'M' || mtd === 'L') Object.assign(command,{x:v[0],y:v[1]});
    else if (mtd === 'A') Object.assign(command,{rx:v[0],ry:v[1],ang:v[2],arc:v[3],dir:v[4],x:v[5],y:v[6]});
    else if (mtd === 'Q') Object.assign(command,{cx:v[0],cy:v[1],x:v[2],y:v[3]});
    commands.push(command);
  }
  return commands;
}

function foldSegments(layer) {
  return (layer.folds || []).flatMap((fold,index) => {
    if (fold.d) return commandSegments(pathSegments(fold.d), fold.name || 'fold '+index);
    if ([fold.x1,fold.y1,fold.x2,fold.y2].every(Number.isFinite)) {
      return [{a:[fold.x1,fold.y1],b:[fold.x2,fold.y2],path:fold.name || 'fold '+index}];
    }
    throw new Error('Unsupported crease '+JSON.stringify(fold));
  });
}

function cutSegments(layer) {
  return commandSegments(layer.cuts, 'cuts').concat(
    (layer.holes || []).flatMap((ring,i) => commandSegments(ring, 'hole '+i))
  );
}

// Only exact, positive-length collinear overlap is a shared cut/crease.
// Intersections at a crease endpoint remain allowed.
function overlapLength(fold, cut) {
  const dx=fold.b[0]-fold.a[0], dy=fold.b[1]-fold.a[1];
  const length=Math.hypot(dx,dy);
  if (length <= endpointTolerance) return 0;
  const ux=dx/length, uy=dy/length;
  const perpendicular=point=>Math.abs((point[0]-fold.a[0])*uy-(point[1]-fold.a[1])*ux);
  if (perpendicular(cut.a)>endpointTolerance || perpendicular(cut.b)>endpointTolerance) return 0;
  const projection=point=>(point[0]-fold.a[0])*ux+(point[1]-fold.a[1])*uy;
  const lo=Math.max(0,Math.min(projection(cut.a),projection(cut.b)));
  const hi=Math.min(length,Math.max(projection(cut.a),projection(cut.b)));
  return Math.max(0,hi-lo);
}

function findOverlaps(layer) {
  const cuts=cutSegments(layer);
  const folds=foldSegments(layer);
  const overlaps=[];
  for (const fold of folds) {
    for (const cut of cuts) {
      const length=overlapLength(fold,cut);
      if (length > overlapTolerance) overlaps.push({fold:fold.path,cut:cut.path,length});
    }
  }
  return overlaps;
}

for (const model of models.filter(model => model.id !== '188060')) {
  test(model.id + ': no cut segment overlaps a fold in any material profile', () => {
    const cap=capabilities[model.id];
    const profiles=[
      {label:'reference',layer:engines.generate(model,model.initialDims||model.dims)},
      ...cap.physicalProfiles.map((profile,index)=>({
        label:'profile '+(index+1)+' '+profile.thickness+'mm',
        layer:profile.layer
      }))
    ];
    for (const profile of profiles) {
      const overlaps=findOverlaps(profile.layer);
      assert.deepEqual(overlaps,[],model.id+' '+profile.label+' has a cut over fold: '+JSON.stringify(overlaps));
    }
  });
}
