(function (root) {
  'use strict';

  // Signs follow the directed crease in the dieline. The top stages
  // reverse when opening, while the body and bottom stay assembled.
  root.BoxFoldCartons = function (id, layer, dims, progress, lid) {
    const angles = {};
    function fold(names, start, end, degrees = 90) {
      const value = degrees * root.BoxFold.phase(progress, start, end);
      for (const name of names.split(' ')) angles[name] = value;
    }
    function top(names, start, end, degrees = 90) {
      fold(names, start, end, degrees * (1 - lid));
    }
    function opening(names, start, end, closed, opened) {
      fold(names, start, end, closed * (1 - lid) + opened * lid);
    }

    if (id === '110060') {
      fold('B_H B_F', 0, .34);
      fold('H_HL H_HR', .05, .36);
      fold('F_FL F_FR', .12, .42);
      fold('HL_HLB HR_HRB', .38, .62);
      // The small cover tab turns back slightly. The side ears splay toward
      // the centre as the lid opens, matching the upright reference.
      opening('HL_HLT HR_HRT', .50, .74, 90, 45);
      top('H_HT', .58, .88);
      opening('HT_HT1', .70, .93, 90, -20);
      return root.BoxFold.rig(layer, 'B', angles);
    }

    if (id === '112047') {
      const roof = layer.faces.find(f => f.name === 'HT');
      const slope = Math.asin(Math.min(1, dims.W / (2 * roof.h))) * 180 / Math.PI;
      fold('L_H F_L F_R H_HL', 0, .36);
      fold('L_LB R_RB', .30, .56);
      fold('H_HB F_FB', .39, .66);
      top('LT_LTL LT_LTR RT_RTL RT_RTR', .50, .80);
      top('H_HT F_FT', .55, .90, slope);
      top('HT_HT1 FT_FT1', .64, .94, -slope);
    } else if (id === '112310') {
      fold('H_FR FR_F F_FL H_HL', 0, .36);
      fold('FR_FRB FL_FLB', .30, .57);
      fold('H_HB F_FB', .37, .66);
      // Free the two slots before separating the handle halves.
      const latched = 1 - root.BoxFold.phase(lid, 0, .22);
      const cover = 1 - root.BoxFold.phase(lid, .22, 1);
      fold('H_HT1 F_FT1', .48, .79, 90 * cover);
      fold('HT1_HT2 FT1_FT2', .48, .79, -90 * cover);
      fold('FR_FRT FL_FLT', .79, .97, 29 * latched);
      fold('FT2_FT3', .74, .96, -100 * latched);
    } else if (id === '10002003') {
      fold('FR_H F_FR', 0, .34, -90);
      fold('F_FL H_HL', .03, .36);
      fold('FR_FRB FL_FLB', .30, .57);
      fold('F_FB2', .39, .66);
      fold('FB2_FB1', .56, .72);
      // The two pierced layers stay together when the lid opens.
      fold('FT_FT1', .22, .58, 180);
      fold('FT1_FT2', .48, .64);
      top('FR_FRT FL_FLT', .48, .72);
      top('H_HT2', .55, .86);
      top('HT2_HT1', .67, .91);
    } else {
      fold('FL_H F_FL F_FR H_HL', 0, .36, -90);
      fold('FL_FLB FR_FRB', .31, .57);
      fold('F_FB', .39, .66, -90);
      fold('FB_FB1', .58, .74, -90);
      opening('FL_FLT FR_FRT', .49, .74, 90, 45);
      top('F_FT', .57, .79, -90);
      opening('FT_FT1', .72, .91, -90, -20);
    }
    return root.BoxFold.rig(layer, 'H', angles, 'wall');
  };
})(globalThis);
