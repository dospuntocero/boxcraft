(function (root) {
  'use strict';

  const phase = root.BoxFold.phase;

  function handleFit(layer) {
    const face = name => layer.faces.find(f=>f.name===name);
    const slot = face('FL1').dlist;
    const handle = face('FT2').dlist;
    const reach = slot[1].x - slot[2].x;
    const height = face('FL').w;
    // At short lengths the fixed corner radii would overlap. At low
    // heights the end of the slot can fall short of the rounded notch.
    const offset = handle[5].x - face('F').x + height*Math.sin(Math.PI/12);
    const radius = handle[6].rx;
    const distance = Math.hypot(offset+radius,height/3);
    const short = handle[3].x < handle[2].x || handle[5].y < handle[4].y;
    const limit = short ? .38 : distance > reach + radius + layer.thickness ? .86 : 1;
    return {limit,reach,height};
  }
  root.BoxFoldFoodFit = handleFit;

  function cakeBox(layer, progress, lid) {
    const {limit,reach,height} = handleFit(layer);
    progress = Math.min(progress,limit);
    const body = phase(progress, 0, 0.38);
    // Each corner has two 30° triangles between walls flared by 15°.
    // Keep their common crease in the diagonal symmetry plane while both
    // walls rise. The positive root tucks the gusset inside the tray.
    const rad = Math.PI / 180;
    const wall = 75 * body;
    const c = Math.cos(15 * rad), s = Math.sin(15 * rad);
    const x = Math.cos(wall * rad), y = Math.sin(wall * rad);
    const a = c + s * x, spread = c * x - s;
    const acos = v => Math.acos(Math.max(-1, Math.min(1, v)));
    const tuck = body ? (Math.atan2(y, a) + acos(Math.sqrt(3) * spread / Math.hypot(a, y))) / rad : 0;
    const diagonal = body ? -2 * acos(Math.SQRT2 * spread) / rad : 0;
    const opening = phase(lid, 0.22, 1);
    const sideOpening = phase(lid, .05, .17);
    const cover = phase(progress, 0.40, 0.71) * (1 - opening);
    const lock = phase(progress, 0.56, 0.86) * (1 - opening);
    const sideClosures = phase(progress, 0.91, .97) * (1 - sideOpening);
    // Aim the end of the slot at the bottom of the rounded handle notch.
    // The wall starts 15 degrees out of vertical and the notch rises H/3.
    const latch = 15 + acos(height/(3*reach)) / rad;
    const faces = root.BoxFold.rig(layer, 'F', {
      // Main tray walls rise from the bottom panel.
      F_FT: -wall,
      F_FB: -wall,
      F_FL: -wall,
      F_FR: -wall,
      // The diagonal corner pieces turn in to support the lid and corners.
      FT_FTL: tuck,
      FT_FTR: tuck,
      FB_FBL: tuck,
      FB_FBR: tuck,
      FTL_FLT: diagonal,
      FTR_FRT: diagonal,
      FBL_FLB: diagonal,
      FBR_FRB: diagonal,
      // FT1/FB1 form the two cover leaves. The end leaves tuck over them.
      FT_FT1: -105 * cover,
      FB_FB1: -105 * cover,
      FT1_FT2: 90 * lock,
      FB1_FB2: 90 * lock,
      // Fold the side latches only after the handle is assembled. The opening
      // control releases these small slots before lifting the main panels.
      FL_FL1: -latch * sideClosures,
      FR_FR1: -latch * sideClosures
    });
    const flex = phase(progress,.86,.91) - phase(progress,.97,1) *
      (1 - phase(lid,0,.05) + phase(lid,.17,.22));
    faces.forEach((f,i)=>{
      if (f.name==='FT2'||f.name==='FB2') root.BoxFold.bendEars(f,layer.faces[i],flex);
    });
    return faces;
  }

  function sandwich(layer, progress, lid) {
    const body = phase(progress, 0, 0.42);
    // Fold the bottom gusset first so the rear wall can rise clear of it.
    const bottomSide = phase(progress, 0, 0.12);
    const sides = phase(progress, 0.18, 0.58);
    const sideLocks = phase(progress, 0.58, 0.65);
    const lidProgress = phase(progress, 0.72, 0.88);
    const finalLocks = phase(progress, 0.88, 1);
    // Release the rear and bottom catches before lifting the lid.
    const unlockEnds = 1 - phase(lid, 0, .22);
    const unlockSides = 1 - phase(lid, .89, 1);
    const unlockLid = 1 - phase(lid, .22, .78);
    return root.BoxFold.rig(layer, 'B', {
      // B is the base. R makes the sloped rear wall and F is the window lid.
      R_B: 90 * body,
      R_H: 90 * body,
      R_F: 90 * lidProgress * unlockLid,
      B_BL: 90 * bottomSide,
      H_HL: 90 * finalLocks * unlockEnds,
      F_FT: 135 * sides,
      // Seat LB inside FB before wrapping the outside flap around it.
      F_FB: 135 * phase(progress, .65, .72) * (1 - phase(lid, .78, .89)),
      F_L: 90 * sides,
      L_LB: -90 * sideLocks * unlockSides,
      B_B0: -90 * finalLocks * unlockEnds,
      L_S0: -90 * sideLocks * unlockSides
    });
  }

  function cakeWindow(layer, dims, progress, lid) {
    const endBody = phase(progress, 0, .25);
    const rearTabs = phase(progress, .25, .36);
    const frontTabs = phase(progress, .36, .47);
    const sideBody = phase(progress, .47, .60);
    const returns = phase(progress, .60, .76);
    const lidTabs = phase(progress, .76, .84);
    const top = phase(progress, .84, 1) * (1 - lid);
    const faces = root.BoxFold.rig(layer, 'B', {
      B_H: 90 * endBody,
      B_F: 90 * endBody,
      B_L: 90 * sideBody,
      B_R: 90 * sideBody,
      H_HL: 90 * rearTabs,
      H_HR: 90 * rearTabs,
      F_FL: 90 * frontTabs,
      F_FR: 90 * frontTabs,
      L_L1: 180 * returns,
      R_R1: -180 * returns,
      H_T: 90 * top - 12 * (phase(progress,.27,.45) - phase(progress,.84,.91)),
      T_TL: 90 * lidTabs,
      T_TR: 90 * lidTabs,
      T_T1: root.BoxFold.tuckAngle(90*top, dims.W, dims.H, 90*lidTabs, .2)
    });
    // The two short locks on each return ride along the floor until
    // their tips reach the matching slots. Bend just the projections.
    for (const face of faces) {
      if (face.name !== 'L1' && face.name !== 'R1') continue;
      const left = face.name === 'L1';
      const index = i => left || !i ? i : 14-i;
      const at = i => face.points[index(i)];
      const triangles = [0,1,12, 0,12,13, 1,2,3, 1,3,6, 1,6,7, 1,7,10, 1,10,11, 1,11,12];
      for (const i of [3,7]) {
        triangles.push(i,i+1,i+2, i,i+2,i+3);
        if (returns < .5) continue;
        const [x,y] = at(i);
        const [tx,ty] = at(i+1);
        const length = Math.hypot(tx-x,ty-y);
        if (y >= length*2 || !length) continue;
        const floor = Math.acos(Math.min(1,y/length));
        const slot = Math.asin(Math.min(1,Math.abs(x-at(0)[0])/length));
        const approach = Math.atan2(-Math.abs(tx-x),y-ty);
        const tilt = y>length ? approach * (y/length-1) : Math.min(floor,slot);
        for (const j of [i+1,i+2]) {
          at(j)[0] = x + (left ? -1 : 1)*length*Math.sin(tilt);
          at(j)[1] = y-length*Math.cos(tilt);
        }
      }
      // The return must clear the inner face of the end walls during its
      // final half-turn. Keep the hinge fixed and move the free edge by the
      // crease allowance plus the selected board thickness.
      const thickness = Number(layer.thickness);
      if (Number.isFinite(thickness) && thickness > 0 && thickness < .5) {
        const clearance = (.5 + thickness) * phase(returns,.5,1);
        for (let i=1;i<=12;i++) at(i)[0] += (left ? 1 : -1) * clearance;
      }
      face.triangles = triangles.map(index);
      face.border = Array.from({length:14},(_,i)=>i);
    }
    return faces;
  }

  function fries(layer, progress) {
    const body = phase(progress, 0, 0.5);
    const seams = phase(progress, 0.18, 0.7);
    const tabs = phase(progress, 0.62, 0.96);
    const faces = root.BoxFold.rig(layer, 'HB', {
      // HB and FT make the bottom panel. H and F form the opposing walls.
      // This open sleeve has no hinged lid.
      HB_H: 90 * body,
      HB_FT: 0,
      FT_F: 90 * body,
      H_HL: 90 * seams,
      H_HR: 90 * seams,
      F_FL: 90 * seams,
      F_FR: 90 * seams,
      // Near-flat tabs meet the neighboring side edges.
      FL_FL1: 1.5 * tabs,
      FR_FR1: 1.5 * tabs
    });
    // Both adhesive strips start flush at the middle of the tapered sides.
    const inset = 1.1 * (layer.thickness ?? .35) * phase(progress, .35, .55);
    faces.find(f => f.name === 'FL1').renderOffset = [inset,0,0];
    faces.find(f => f.name === 'FR1').renderOffset = [-inset,0,0];
    return faces;
  }

  root.BoxFoldFood = function (id, layer, dims, progress, lid) {
    if (id === '12109002') return cakeBox(layer, progress, lid);
    if (id === '180320') return sandwich(layer, progress, lid);
    if (id === '15030101') return cakeWindow(layer, dims, progress, lid);
    return fries(layer, progress);
  };
})(globalThis);
