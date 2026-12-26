(function (root) {
  'use strict';

  const EPSILON = 1e-9;

  function smoothPhase(value, start, end) {
    if (value <= start) return 0;
    if (value >= end) return 1;
    const t = (value - start) / (end - start);
    return t * t * (3 - 2 * t);
  }

  // Use the actual circular score for both the body and its two leaves.
  // A shallow arc can otherwise flatten to a single chord and erase an end.
  const strips = new WeakMap();
  function pillowStrip(face, back, radius, depth) {
    if (strips.has(face)) return strips.get(face);
    const {name} = face;
    const right = name.endsWith('T');
    const notch = (name === 'FT' || name === 'FB')
      ? face.dlist.find(p => p.mtd === 'A' && p.rx < radius - .001) : null;
    const rows = Math.max(48, 2*Math.ceil(back.h/4));
    const sections = Array.from({length:rows+1}, (_,i) => {
      const y = face.y + face.h*i/rows;
      const across = name === 'HL' ? back.y-y-back.h/2 : y-face.y-back.h/2;
      const rise = Math.max(0, depth/2 - radius + Math.sqrt(Math.max(0,radius**2-across**2)));
      const left = back.x + rise, end = back.x + back.w - rise;
      if (name === 'H' || name === 'F' || name === 'HL') return [y, left, end, rise];
      let width = 2*rise;
      if (notch && Math.abs(across) <= notch.rx) {
        const cut = Math.sqrt(Math.max(0,notch.rx**2-across**2));
        width = Math.max(0, (right ? notch.x-end : left-notch.x) - cut);
      }
      return right ? [y, end, end+width, rise] : [y, left-width, left, rise];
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
    const glue = Math.PI * smoothPhase(progress, .28, .50);
    // Withdraw the outer flap first. The notched inner leaf can then
    // unfold without passing back through the outer one.
    const outerOpen = smoothPhase(lid, 0, .55);
    const innerOpen = smoothPhase(lid, .45, 1);
    return layer.faces.map(face => {
      const {name} = face;
      const {sections, triangles, border} = pillowStrip(face, back, radius, dims.H);
      const front = name.startsWith('F');
      const angle = front ? turn : 0;
      const c = Math.cos(angle), s = Math.sin(angle);
      const right = name.endsWith('T');
      const fold = Math.PI/2 * (right ? 1 - (front ? innerOpen : outerOpen) : 1) *
        (front ? smoothPhase(progress,.74,.87) : smoothPhase(progress,.87,1));
      const points = [];
      for (const [y,left,end,arcHeight] of sections) {
        if (name === 'HL') {
          const d = back.y-y;
          // Follow the curved front panel at the glued seam. A flat tongue
          // would float inside the box and cut through the two end flaps.
          // Seat the tongue before F closes. Its inside is toward +Y.
          const contact = smoothPhase(progress, .42, .50);
          const inset = Math.min(arcHeight, Math.min(1,d) * layer.thickness);
          const height = -d*Math.sin(glue) - contact * bend * (arcHeight - inset);
          for (const x of [left,end]) points.push([x,height,back.y-d*Math.cos(glue)]);
          continue;
        }
        const rise = bend * arcHeight;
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

  // The eight diagonals marked "x" close loops between the side panels and
  // the end flaps. They cannot rotate independently in a tree of hinges.
  function buildHex(layer, dims, progress, lid) {
    const run = layer.faces.find(f => f.name === 'BR').w;
    const half = dims.W / 2;
    const body = smoothPhase(progress, 0, .56);
    const angle = Math.asin(Math.min(1, half / run)) * body;
    const side = angle * 180 / Math.PI;
    const spine = 180 * body - 2 * side;
    // Above the span of the two bevels a flat closure is impossible.
    // Stop when both tips meet at midspan instead of piercing the walls.
    const limit = half > run + EPSILON ? Math.asin(run / dims.W) * 180 / Math.PI : 90;
    const end = limit * smoothPhase(progress, .56, .78);
    // The outer leaf follows the inner leaf on each end. Its gussets
    // flex while the body closes, then straighten as it settles on top.
    const outerAngle = limit * smoothPhase(progress, .78, 1);
    const top = end * (1 - smoothPhase(lid, .5, 1));
    const cover = outerAngle * (1 - smoothPhase(lid, 0, .5));
    const faces = root.BoxFold.rig(layer, 'B', {
      B_F:-side, B_BR:side, BR_TL:spine, TL_T:side, T_TR:side, F_FL:-spine,
      B_BT:top, T_TT:cover, B_BB:end, T_TB:outerAngle,
      BT_BTL:side, BT_BTR:-side, TT_TTL:side, TT_TTR:-side,
      BB_BBL:side, BB_BBR:-side, TB_TBL:side, TB_TBR:-side
    });

    // FL lies under TR on the upper left bevel. Follow the bevel normal
    // as the width changes, including a vertical side at the span limit.
    const inset = 1.1 * (layer.thickness ?? .5) * smoothPhase(progress,.3,.48);
    const bevel = Math.asin(Math.min(1, half / run));
    faces.find(f => f.name === 'FL').renderOffset =
      [inset*Math.sin(bevel), -inset*Math.cos(bevel), 0];

    // Flex the eight gussets as the flaps move independently. Keep both
    // hinges attached and preserve the original contour indices.
    const byName = new Map(faces.map(f => [f.name, f]));
    const diagonal = Math.hypot(run, half);
    const split = diagonal / (diagonal + 2*half);
    for (const [name, wall, corner, origin, tip, outer] of [
      ['BTL','F',0,2,0,1], ['BTR','BR',1,2,1,0],
      ['TTL','TL',0,1,2,0], ['TTR','TR',1,3,2,0],
      ['BBL','F',3,1,0,2], ['BBR','BR',2,0,1,2],
      ['TBL','TL',3,0,2,1], ['TBR','TR',2,0,1,3]
    ]) {
      const flap = byName.get(name);
      const points = flap.points;
      const O = points[origin], Q = points[outer];
      const panel = byName.get(wall);
      const P = panel.points[corner];
      const trimmed = name === 'TTR' || name === 'TBR';
      const fraction = trimmed ? layer.faces.find(f => f.name === 'TR').w / run : 1;
      const u = P.map((x,i) => (x-O[i])/fraction);
      const v = Q.map((x,i) => x-O[i]);
      const direction = name.endsWith('L') ? 1 : -1;
      const middle = bowedEdge(u, v, diagonal, half, split, name[1] === 'B' ? -direction : direction);
      const mid = points.length;
      points.push(O.map((x,i) => x + middle[i]));
      points[tip] = P;
      if (tip === 0) points[3] = P;
      if (trimmed) {
        const cut = name === 'TTR' ? 1 : 2;
        const trim = (1-fraction)/split;
        points[cut] = O.map((x,i) => x + (1-trim)*u[i] + trim*middle[i]);
        flap.triangles = [origin,outer,mid, origin,mid,cut, origin,cut,tip];
        flap.border = [origin,outer,mid,cut,tip];
      } else {
        flap.triangles = [origin,outer,mid, origin,mid,tip];
        flap.border = [origin,outer,mid,tip];
      }
    }
    return faces;
  }

  // Split the free edge at the angle bisector. Both halves retain their
  // original edge lengths even when the two hinges are nearly parallel.
  function bowedEdge(u, v, diagonal, half, split, sign) {
    const unitU = u.map(x => x/diagonal);
    const unitV = v.map(x => x/(2*half));
    const axis = unitU.map((x,i) => x + unitV[i]);
    const length = Math.hypot(...axis);
    const rest = Math.sqrt(2 + 2*half/diagonal);
    const radius = split * 2 * half * rest;
    const cosine = Math.min(1, rest/length);
    const cross = unitU.map((x,i) => {
      const j = (i+1)%3, k = (i+2)%3;
      return unitU[j]*unitV[k] - unitU[k]*unitV[j];
    });
    // With a vertical bevel the hinges pass through alignment. Keep
    // bending to the same side instead of flipping at the singularity.
    if (Math.abs(unitU[0]) < EPSILON && Math.abs(unitV[0]) < EPSILON) {
      cross[0] = Math.sign(unitU[1]) || 1;
      cross[1] = cross[2] = 0;
    }
    const lift = sign * Math.sqrt(1-cosine*cosine) / Math.hypot(...cross);
    return axis.map((x,i) => radius * (cosine*x/length + lift*cross[i]));
  }

  root.BoxFoldSpecial = function (id, layer, dims, progress, lid) {
    if (id === '187000') return buildPillow(layer, dims, progress, lid);
    return buildHex(layer, dims, progress, lid);
  };
})(globalThis);
