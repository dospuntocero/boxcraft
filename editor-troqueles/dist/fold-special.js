(function (root) {
  'use strict';

  const EPSILON = 1e-9;

  function smoothPhase(value, start, end) {
    if (value <= start) return 0;
    if (value >= end) return 1;
    const t = (value - start) / (end - start);
    return t * t * (3 - 2 * t);
  }

  function horizontalBounds(points, y) {
    const intersections = [];
    for (let i = 0; i < points.length; i++) {
      const a = points[i], b = points[(i + 1) % points.length];
      const low = Math.min(a[1], b[1]), high = Math.max(a[1], b[1]);
      if (Math.abs(a[1] - b[1]) <= EPSILON) {
        if (Math.abs(y - a[1]) <= EPSILON) intersections.push(a[0], b[0]);
      } else if (y >= low - EPSILON && y <= high + EPSILON) {
        const t = Math.max(0, Math.min(1, (y - a[1]) / (b[1] - a[1])));
        intersections.push(a[0] + (b[0] - a[0]) * t);
      }
    }
    if (intersections.length < 2) {
      const nearest = points.reduce((best, point) =>
        Math.abs(point[1] - y) < Math.abs(best[1] - y) ? point : best, points[0]);
      return [nearest[0], nearest[0]];
    }
    return [Math.min(...intersections), Math.max(...intersections)];
  }

  // Use the same cross sections for body and end flaps so their curved
  // creases stay joined throughout the animation. The F panel turns around
  // the long seam. Only the right end is released by the opening control.
  const strips = new WeakMap();
  function pillowStrip(face) {
    if (strips.has(face)) return strips.get(face);
    const outline = root.BoxFold.pathPoints(face.dlist);
    const rows = 48;
    const sections = Array.from({length:rows+1}, (_,i) => {
      const y = face.y + face.h*i/rows;
      return [y, ...horizontalBounds(outline, y)];
    });
    const triangles = [];
    for (let i=0; i<2*rows; i+=2) triangles.push(i,i+2,i+3, i,i+3,i+1);
    const border = sections.map((_,i) => i*2).concat(sections.map((_,i) => (rows-i)*2+1));
    const strip = {sections, triangles, border};
    strips.set(face, strip);
    return strip;
  }

  function buildPillow(layer, dims, progress, lid) {
    const back = layer.faces.find(f => f.name === 'H');
    const seam = back.y + back.h;
    const radius = (back.h**2 + dims.H**2) / (4*dims.H);
    const bend = smoothPhase(progress, .12, .67);
    const turn = Math.PI * smoothPhase(progress, .05, .65);
    const glue = Math.PI * smoothPhase(progress, 0, .32);
    return layer.faces.map(face => {
      const {name} = face;
      const {sections, triangles, border} = pillowStrip(face);
      const front = name.startsWith('F');
      const angle = front ? turn : 0;
      const c = Math.cos(angle), s = Math.sin(angle);
      const right = name.endsWith('T');
      const fold = Math.PI/2 * (right ? 1-lid : 1) *
        (front ? smoothPhase(progress,.61,.84) : smoothPhase(progress,.76,1));
      const points = [];
      for (const [y,left,end] of sections) {
        if (name === 'HL') {
          const d = back.y-y;
          for (const x of [left,end]) points.push([x,-d*Math.sin(glue),back.y-d*Math.cos(glue)]);
          continue;
        }
        const across = y - (face.y + face.h/2);
        const rise = bend * Math.max(0, dims.H/2 - radius + Math.sqrt(Math.max(0,radius**2-across**2)));
        for (const x of [left,end]) {
          let height = rise, along = x;
          if (name.length > 1) {
            const hinge = right ? left : end;
            const d = x-hinge;
            along = hinge + d*Math.cos(fold);
            // Leave a small inset between the two overlapping layers.
            if (front) along -= Math.sign(d)*.25*Math.sin(fold)*Math.min(1, Math.abs(d));
            height -= Math.abs(d)*Math.sin(fold);
          }
          points.push([along, height*c - (y-seam)*s, seam + height*s + (y-seam)*c]);
        }
      }
      return {name, points, triangles, border, holes:[]};
    });
  }

  function hexAngles(layer, dims, progress, lid) {
    const body = smoothPhase(progress, 0, 0.67);
    const top = smoothPhase(progress, 0.5, 1) * (1 - lid);
    const bottom = smoothPhase(progress, 0.5, 1);
    const bevel = layer.faces.find(face => face.name === 'BR');
    const ratio = bevel && Number.isFinite(bevel.w) ? Number(dims.W) / (2 * bevel.w) : 0.5;
    const angle = Math.asin(Math.max(0, Math.min(1, ratio))) * 180 / Math.PI;
    const wide = 180 - 2 * angle;
    const angles = {};
    const fixed = {
      B_F: -angle,
      B_BR: angle,
      BR_TL: wide,
      TL_T: angle,
      T_TR: angle,
      F_FL: -wide
    };
    for (const fold of layer.folds || []) {
      const name = fold && fold.name;
      if (!name || name === 'x') continue;
      if (Object.hasOwn(fixed, name)) {
        angles[name] = fixed[name] * body;
        continue;
      }
      if (name === 'B_BT' || name === 'T_TT') angles[name] = 90 * top;
      else if (name === 'B_BB' || name === 'T_TB') angles[name] = 90 * bottom;
      else if (/_(?:BTL|TTL)$/.test(name)) angles[name] = -90 * top;
      else if (/_(?:BTR|TTR)$/.test(name)) angles[name] = 90 * top;
      else if (/_(?:BBL|TBL)$/.test(name)) angles[name] = -90 * bottom;
      else if (/_(?:BBR|TBR)$/.test(name)) angles[name] = 90 * bottom;
      else angles[name] = 0;
    }
    return angles;
  }

  root.BoxFoldSpecial = function (id, layer, dims, progress, lid) {
    if (id === '187000') return buildPillow(layer, dims, progress, lid);
    return root.BoxFold.rig(layer, 'B', hexAngles(layer, dims, progress, lid));
  };
})(globalThis);
