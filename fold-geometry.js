(function (root) {
  'use strict';

  const BODY_NAMES = ['H', 'FR', 'F', 'FL'];
  const FLAP_PARENTS = {
    HT: 'H', HT1: 'H', HT2: 'H', HB: 'H',
    FRT: 'FR', FRB: 'FR',
    FT: 'F', FB: 'F', FB1: 'F', FB2: 'F',
    FLT: 'FL', FLB: 'FL'
  };
  const NESTED_FLAPS = {
    HT1: { parent: 'HT2', side: 'top' },
    FB1: { parent: 'FB2', side: 'bottom' }
  };
  const SUPPORTED = new Set(['10001006', '200010', '102010']);
  const EPSILON = 1e-9;

  function add(a, b) {
    return [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
  }

  function rotateX(point, angle) {
    const c = Math.cos(angle), s = Math.sin(angle);
    return [point[0], point[1] * c - point[2] * s, point[1] * s + point[2] * c];
  }

  function rotateY(point, angle) {
    const c = Math.cos(angle), s = Math.sin(angle);
    return [point[0] * c + point[2] * s, point[1], -point[0] * s + point[2] * c];
  }

  function level(value, name, fallback) {
    if (value === undefined) value = fallback;
    const result = Number(value);
    if (!Number.isFinite(result) || result < 0 || result > 1) {
      throw new RangeError(name + ' debe estar entre 0 y 1.');
    }
    return result;
  }

  function arcPoints(start, command) {
    const end = [command.x, command.y];
    let rx = Math.abs(Number(command.rx)), ry = Math.abs(Number(command.ry));
    if (!(rx > EPSILON && ry > EPSILON)) return [end];

    const phi = (Number(command.ang) || 0) * Math.PI / 180;
    const cosPhi = Math.cos(phi), sinPhi = Math.sin(phi);
    const dx = (start[0] - end[0]) / 2;
    const dy = (start[1] - end[1]) / 2;
    const x1 = cosPhi * dx + sinPhi * dy;
    const y1 = -sinPhi * dx + cosPhi * dy;
    const lambda = (x1 * x1) / (rx * rx) + (y1 * y1) / (ry * ry);
    if (lambda > 1) {
      const scale = Math.sqrt(lambda);
      rx *= scale;
      ry *= scale;
    }

    const rx2 = rx * rx, ry2 = ry * ry;
    const x12 = x1 * x1, y12 = y1 * y1;
    const denominator = rx2 * y12 + ry2 * x12;
    if (denominator <= EPSILON) return [end];
    const numerator = Math.max(0, rx2 * ry2 - denominator);
    const large = Number(command.arc) ? 1 : 0;
    const sweep = Number(command.dir) ? 1 : 0;
    const sign = large === sweep ? -1 : 1;
    const factor = sign * Math.sqrt(numerator / denominator);
    const cx1 = factor * rx * y1 / ry;
    const cy1 = factor * -ry * x1 / rx;
    const cx = cosPhi * cx1 - sinPhi * cy1 + (start[0] + end[0]) / 2;
    const cy = sinPhi * cx1 + cosPhi * cy1 + (start[1] + end[1]) / 2;

    const ux = (x1 - cx1) / rx;
    const uy = (y1 - cy1) / ry;
    const vx = (-x1 - cx1) / rx;
    const vy = (-y1 - cy1) / ry;
    const angleBetween = (ax, ay, bx, by) => {
      const dot = ax * bx + ay * by;
      const length = Math.hypot(ax, ay) * Math.hypot(bx, by);
      const cross = ax * by - ay * bx;
      return Math.atan2(cross, dot / Math.max(length, EPSILON));
    };
    const startAngle = Math.atan2(uy, ux);
    let delta = angleBetween(ux, uy, vx, vy);
    if (!sweep && delta > 0) delta -= Math.PI * 2;
    if (sweep && delta < 0) delta += Math.PI * 2;

    const steps = Math.max(1, Math.min(24, Math.ceil(Math.abs(delta) / (Math.PI / 12))));
    const points = [];
    for (let i = 1; i <= steps; i++) {
      const angle = startAngle + delta * i / steps;
      const localX = rx * Math.cos(angle);
      const localY = ry * Math.sin(angle);
      points.push([
        cx + cosPhi * localX - sinPhi * localY,
        cy + sinPhi * localX + cosPhi * localY
      ]);
    }
    points[points.length - 1] = end;
    return points;
  }

  function pathPoints(path) {
    if (!Array.isArray(path)) return [];
    const points = [];
    let current = null;
    for (const command of path) {
      if (!command || typeof command !== 'object') continue;
      if (command.mtd === 'M') {
        current = [Number(command.x), Number(command.y)];
        if (!points.length) points.push(current);
      } else if (command.mtd === 'L' && Number.isFinite(command.x) && Number.isFinite(command.y)) {
        current = [Number(command.x), Number(command.y)];
        points.push(current);
      } else if (command.mtd === 'A' && current) {
        const segment = arcPoints(current, command);
        points.push(...segment);
        current = segment[segment.length - 1];
      } else if (command.mtd === 'Q' && current) {
        const start = current;
        const cx = Number(command.cx), cy = Number(command.cy);
        const end = [Number(command.x), Number(command.y)];
        for (let i = 1; i <= 8; i++) {
          const t = i / 8, u = 1 - t;
          points.push([
            u * u * start[0] + 2 * u * t * cx + t * t * end[0],
            u * u * start[1] + 2 * u * t * cy + t * t * end[1]
          ]);
        }
        current = end;
      }
    }
    return points;
  }

  function phase(value, start, end) {
    if (value <= start) return 0;
    if (value >= end) return 1;
    return (value - start) / (end - start);
  }

  function buildFrames(id, layer, progress) {
    const faces = layer.faces || [];
    const byName = new Map(faces.map(face => [face.name, face]));
    const main = BODY_NAMES.map(name => byName.get(name));
    if (main.some(face => !face || ![face.x, face.y, face.w, face.h].every(Number.isFinite))) {
      throw new Error('El troquel debe tener las caras H, FR, F y FL con dimensiones válidas.');
    }

    const bodyProgress = phase(progress, 0, 0.44);
    const angles = BODY_NAMES.map((_, index) => -index * bodyProgress * Math.PI / 2);
    const origins = [[0, 0, 0]];
    for (let i = 0; i < main.length - 1; i++) {
      origins.push(add(origins[i], rotateY([main[i].w, 0, 0], angles[i])));
    }

    const frameByName = new Map();
    const baseY = main[0].y + main[0].h;
    BODY_NAMES.forEach((name, index) => {
      frameByName.set(name, { face: main[index], angleY: angles[index], origin: origins[index], baseY });
    });
    return {
      byName, id, progress,
      main,
      folds: Array.isArray(layer.folds) ? layer.folds : [],
      frameByName,
      bodyProgress,
      smallProgress: phase(progress, 0.44, 0.72),
      largeProgress: phase(progress, 0.72, 1),
      lockProgress: phase(progress, 0.86, 1)
    };
  }

  function bodyPoint(frame, x, y) {
    const { face } = frame;
    const baseY = frame.baseY;
    const local = [x - face.x, baseY - y, 0];
    return add(frame.origin, rotateY(local, frame.angleY));
  }

  function flapSide(name) {
    if (/B/.test(name)) return 'bottom';
    return 'top';
  }

  function flapProgress(name, geometry) {
    // The interlocking bottom receives the slotted panel, then the two
    // side tabs and finally the tongue. Closing all four at once jams it.
    if (geometry.id === '102010') {
      if (name === 'HB') return phase(geometry.progress, .41, .62);
      if (name === 'FRB' || name === 'FLB') return phase(geometry.progress, .55, .75);
      if (name === 'FB') return phase(geometry.progress, .69, .90);
    }
    if (name === 'HT1' || name === 'FB1') return geometry.lockProgress;
    if (name === 'FRT' || name === 'FRB' || name === 'FLT' || name === 'FLB') return geometry.smallProgress;
    return geometry.largeProgress;
  }

  function topClosedFactor(name, lid) {
    let start = 0, end = 0.62;
    if (name === 'FRT' || name === 'FLT' || name === 'FRB' || name === 'FLB') {
      start = 0.36;
      end = 1;
    } else if (name === 'HT1') {
      end = 0.34;
    }
    return 1 - phase(lid, start, end);
  }

  function directFlapAngle(name, side, geometry, lid) {
    const amount = flapProgress(name, geometry);
    if (side === 'bottom') return -amount * Math.PI / 2;
    const closed = topClosedFactor(name, lid);
    // Tuck cartons retain a bend at the lip and the two dust flaps.
    let openAngle = 0;
    if (geometry.id !== '200010') {
      if (name === 'FRT' || name === 'FLT') openAngle = 34;
      else if (name === 'HT1') openAngle = 22;
      else if (name === 'HT2') openAngle = -12;
    }
    return amount * (90 * closed + openAngle * (1 - closed)) * Math.PI / 180;
  }

  function hingeY(geometry, bodyName, flapName, side) {
    const fold = geometry.folds.find(candidate =>
      candidate && (candidate.name === bodyName + '_' + flapName || candidate.name === flapName + '_' + bodyName)
    );
    if (fold && Number.isFinite(fold.y1) && Number.isFinite(fold.y2)) return (fold.y1 + fold.y2) / 2;
    const body = geometry.byName.get(bodyName);
    return side === 'top' ? body.y : body.y + body.h;
  }

  function nestedFlapFrame(name, geometry, lid) {
    const descriptor = NESTED_FLAPS[name];
    if (!descriptor) return null;
    const parent = geometry.byName.get(descriptor.parent);
    if (!parent) return null;
    const parentSide = flapSide(parent.name);
    const bodyName = FLAP_PARENTS[parent.name];
    const bodyFrame = geometry.frameByName.get(bodyName);
    if (!bodyFrame) return null;
    const parentAngle = directFlapAngle(parent.name, parentSide, geometry, lid);
    const childAngle = directFlapAngle(name, descriptor.side, geometry, lid);
    return {
      parent,
      side: descriptor.side,
      bodyFrame,
      totalAngle: parentAngle + childAngle
    };
  }

  function mapFacePoint(face, point, geometry, lid) {
    if (BODY_NAMES.includes(face.name)) return bodyPoint(geometry.frameByName.get(face.name), point.x, point.y);

    if (face.name === 'HL') {
      const h = geometry.byName.get('H');
      const frame = geometry.frameByName.get('H');
      const angle = geometry.bodyProgress * Math.PI / 2;
      return rotateY([point.x - h.x, frame.baseY - point.y, 0], angle);
    }

    const nested = nestedFlapFrame(face.name, geometry, lid);
    if (nested) {
      const seamY = hingeY(geometry, nested.parent.name, face.name, nested.side);
      const parentAnchor = mapFacePoint(nested.parent, { x: point.x, y: seamY }, geometry, lid);
      const distance = nested.side === 'top' ? seamY - point.y : point.y - seamY;
      const sign = nested.side === 'top' ? 1 : -1;
      const displacement = rotateY(
        rotateX([0, sign * distance, 0], nested.totalAngle),
        nested.bodyFrame.angleY
      );
      return add(parentAnchor, displacement);
    }

    const bodyName = FLAP_PARENTS[face.name];
    if (bodyName) {
      const bodyFrame = geometry.frameByName.get(bodyName);
      const side = flapSide(face.name);
      const seamY = hingeY(geometry, bodyName, face.name, side);
      const distance = side === 'top' ? seamY - point.y : point.y - seamY;
      const sign = side === 'top' ? 1 : -1;
      const angleX = directFlapAngle(face.name, side, geometry, lid);
      const anchor = bodyPoint(bodyFrame, point.x, seamY);
      const displacement = rotateY(rotateX([0, sign * distance, 0], angleX), bodyFrame.angleY);
      return add(anchor, displacement);
    }

    return [point.x - geometry.main[0].x, geometry.main[0].h - (point.y - geometry.main[0].y), 0];
  }

  function sourceFacePoints(face) {
    if (Array.isArray(face.dlist) && face.dlist.length) return pathPoints(face.dlist);
    return [
      [face.x, face.y],
      [face.x + face.w, face.y],
      [face.x + face.w, face.y + face.h],
      [face.x, face.y + face.h]
    ];
  }

  function sourceHoles(face) {
    if (!Array.isArray(face.holes)) return [];
    return face.holes.map(hole => {
      if (Array.isArray(hole) && hole.length && hole[0] && typeof hole[0].mtd === 'string') return pathPoints(hole);
      if (Array.isArray(hole)) return hole.map(point => [Number(point.x), Number(point.y)]);
      if (hole && Array.isArray(hole.dlist)) return pathPoints(hole.dlist);
      return [];
    }).filter(points => points.length >= 3);
  }

  // Each hinge is expressed in sheet coordinates. The chain from a panel to
  // its root applies the child's rotation first, then its parent's rotation.
  const nets = new WeakMap();
  function prepareNet(layer) {
    const panels = layer.faces.map(face => ({
      name:face.name, points:sourceFacePoints(face), holes:sourceHoles(face)
    }));
    const links = new Map(panels.map(panel => [panel.name, []]));
    for (const fold of layer.folds) {
      if (!fold.name || fold.name === 'x') continue; // continuation of a split crease
      const names = fold.name.split('_');
      const prefix = names.length === 3 ? names.shift() + '_' : '';
      const [from, to] = names.map(name => prefix + name);
      if (!links.has(from) || !links.has(to)) continue;
      links.get(from).push({to, fold, sign:1});
      links.get(to).push({to:from, fold, sign:-1});
    }
    const net = {panels, links};
    nets.set(layer, net);
    return net;
  }

  function hingeRotation({fold, sign}, degrees) {
    const {x1, y1, x2, y2} = fold;
    const length = Math.hypot(x2-x1, y2-y1);
    if (!(length > 0) || !Number.isFinite(degrees)) throw Error('Invalid hinge: ' + fold.name);
    const u = (x2-x1)/length, v = (y2-y1)/length;
    const angle = sign * degrees * Math.PI / 180;
    const c = Math.cos(angle), s = Math.sin(angle);
    return ([x,y,z]) => {
      const along = u*(x-x1) + v*(z-y1);
      const across = v*(x-x1) - u*(z-y1);
      const rotated = across*c - y*s;
      return [x1 + u*along + v*rotated, y*c + across*s, y1 + v*along - u*rotated];
    };
  }

  function rig(layer, rootName, angles, orientation = 'floor') {
    const {panels, links} = nets.get(layer) || prepareNet(layer);
    const queue = Array.isArray(rootName) ? [...rootName] : [rootName];
    const paths = new Map(queue.map(name => [name, []]));
    for (const name of queue) {
      for (const edge of links.get(name) || []) {
        if (paths.has(edge.to)) continue;
        const degrees = angles[edge.fold.name] ?? 0;
        const path = paths.get(name);
        paths.set(edge.to, degrees === 0 ? path : [hingeRotation(edge, degrees), ...path]);
        queue.push(edge.to);
      }
    }
    return panels.map(({name, points, holes}) => {
      const path = paths.get(name);
      if (!path) throw Error('Disconnected panel: ' + name);
      function transform([x,z]) {
        let p = [x,0,z];
        for (const rotate of path) p = rotate(p);
        return orientation === 'wall' ? [p[0],-p[2],p[1]] : p;
      }
      return {name, points:points.map(transform), holes:holes.map(ring => ring.map(transform))};
    });
  }

  const extensions = new Map([
    ['BoxFoldMailer150010', ['150010']],
    ['BoxFoldCartons', ['112047','112310','10002003','110060','102610']],
    ['BoxFoldFood', ['12109002','180320','15030101','180370']],
    ['BoxFoldSpecial', ['187000','188060']],
    ['BoxFoldRigid', ['366010']]
  ].flatMap(([module, ids]) => ids.map(id => [id,module])));

  function supports(id) {
    id = String(id);
    return SUPPORTED.has(id) || (extensions.has(id) && typeof root[extensions.get(id)] === 'function');
  }

  function build(id, layer, dims, progress, lid) {
    id = String(id);
    progress = level(progress, 'progress', 1);
    lid = level(lid, 'lid', 0);
    if (!supports(id)) throw new Error('Troquel 3D no disponible para ' + id + '.');
    if (!layer || !Array.isArray(layer.faces) || !dims || typeof dims !== 'object') {
      throw new TypeError('BoxFold.build necesita layer.faces y dims.');
    }
    if (id === '150010') return root.BoxFoldMailer150010(layer, dims, progress, lid);
    if (extensions.has(id)) return root[extensions.get(id)](id, layer, dims, progress, lid);
    const geometry = buildFrames(id, layer, progress);
    return layer.faces.map(face => {
      const points = sourceFacePoints(face).map(([x, y]) => mapFacePoint(face, { x, y }, geometry, lid));
      const holes = sourceHoles(face).map(hole => hole.map(([x, y]) => mapFacePoint(face, { x, y }, geometry, lid)));
      return { points, holes, name: String(face.name || '') };
    });
  }

  root.BoxFold = { build, pathPoints, phase, rig, supports };
})(globalThis);
