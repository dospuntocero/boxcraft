(function (root) {
  'use strict';

  const phase = root.BoxFold.phase;

  function cakeBox(layer, progress, lid) {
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
    const sideOpening = phase(lid, 0, 0.22);
    const cover = phase(progress, 0.42, 0.82) * (1 - opening);
    const lock = phase(progress, 0.64, 0.94) * (1 - opening);
    const sideClosures = phase(progress, 0.94, 1) * (1 - sideOpening);
    return root.BoxFold.rig(layer, 'F', {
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
      FL_FL1: -50 * sideClosures,
      FR_FR1: -50 * sideClosures
    });
  }

  function sandwich(layer, progress, lid) {
    const body = phase(progress, 0, 0.42);
    const sides = phase(progress, 0.18, 0.58);
    const lidProgress = phase(progress, 0.42, 0.82);
    const closeLid = lidProgress * (1 - lid);
    const locks = phase(progress, 0.64, 0.94);
    return root.BoxFold.rig(layer, 'B', {
      // B is the base. R makes the sloped rear wall and F is the window lid.
      R_B: 90 * body,
      R_H: 90 * body,
      R_F: 90 * closeLid,
      B_BL: 90 * body,
      H_HL: 90 * sides,
      F_FT: 135 * sides,
      F_FB: 135 * sides,
      F_L: 90 * sides,
      L_LB: -90 * locks,
      B_B0: -90 * locks,
      L_S0: -90 * locks
    });
  }

  function cakeWindow(layer, progress, lid) {
    const body = phase(progress, 0, 0.42);
    const side = phase(progress, 0.2, 0.62);
    const top = phase(progress, 0.44, 0.82) * (1 - lid);
    const tabs = phase(progress, 0.68, 0.96);
    return root.BoxFold.rig(layer, 'B', {
      // B is the base. H and F rise as opposing walls, then T closes over them.
      B_H: 90 * body,
      B_F: 90 * body,
      B_L: 90 * body,
      B_R: 90 * body,
      H_HL: 90 * side,
      H_HR: 90 * side,
      F_FL: 90 * side,
      F_FR: 90 * side,
      // The narrow return panels fold around the ends of the side walls.
      L_L1: 179.8 * tabs,
      R_R1: -179.8 * tabs,
      H_T: 90 * top,
      T_TL: 90 * tabs,
      T_TR: 90 * tabs,
      T_T1: 90 * tabs
    });
  }

  function fries(layer, progress) {
    const body = phase(progress, 0, 0.5);
    const seams = phase(progress, 0.18, 0.7);
    const tabs = phase(progress, 0.62, 0.96);
    return root.BoxFold.rig(layer, 'HB', {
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
  }

  root.BoxFoldFood = function (id, layer, dims, progress, lid) {
    if (id === '12109002') return cakeBox(layer, progress, lid);
    if (id === '180320') return sandwich(layer, progress, lid);
    if (id === '15030101') return cakeWindow(layer, progress, lid);
    return fries(layer, progress);
  };
})(globalThis);
