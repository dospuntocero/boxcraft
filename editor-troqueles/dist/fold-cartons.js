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
      const amount = root.BoxFold.phase(lid, 1 - end, 1 - start);
      fold(names, start, end, degrees * (1 - amount));
    }
    function opening(names, start, end, closed, opened) {
      const amount = root.BoxFold.phase(lid, 1 - end, 1 - start);
      fold(names, start, end, closed * (1 - amount) + opened * amount);
    }

    function tuck(hinge, tab, initial = 0, clearance = .5) {
      const sign = id === '102610' ? -1 : 1;
      const length = layer.faces.find(f => f.name === tab).h;
      const open = initial * root.BoxFold.phase(progress,.38,.55);
      angles[hinge.split('_')[1]+'_'+tab] = sign * root.BoxFold.tuckAngle(
        sign * angles[hinge], dims.W, length, open, clearance);
    }

    if (id === '110060') {
      fold('B_H B_F', 0, .34);
      fold('H_HL H_HR', .34, .55);
      fold('F_FL F_FR', .52, .70);
      fold('HL_HLB HR_HRB', .70, .84);
      // The small cover tab turns back slightly. The side ears splay toward
      // the centre as the lid opens, matching the upright reference.
      opening('HL_HLT HR_HRT', .40, .58, 90, 45);
      top('H_HT', .58, .76);
      tuck('H_HT', 'HT1', -20);
      return root.BoxFold.rig(layer, 'B', angles);
    }

    if (id === '112047') {
      const roof = layer.faces.find(f => f.name === 'HT');
      const slope = Math.asin(Math.min(1, dims.W / (2 * roof.h))) * 180 / Math.PI;
      fold('L_H F_L F_R H_HL', 0, .36);
      fold('L_LB R_RB', .30, .56);
      fold('H_HB F_FB', .57, .84);
      top('LT_LTL LT_LTR RT_RTL RT_RTR', .40, .58);
      top('H_HT F_FT', .60, .80, slope);
      top('HT_HT1 FT_FT1', .82, .98, -slope);
    } else if (id === '112310') {
      fold('H_FR FR_F F_FL H_HL', 0, .36);
      fold('FR_FRB FL_FLB', .30, .57);
      fold('H_HB F_FB', .57, .84);
      // Free the two slots before separating the handle halves.
      const latched = 1 - root.BoxFold.phase(lid, 0, .22);
      const cover = 1 - root.BoxFold.phase(lid, .22, 1);
      fold('H_HT1 F_FT1', .48, .79, 90 * cover);
      fold('HT1_HT2 FT1_FT2', .48, .79, -90 * cover);
      const slide = 1 - root.BoxFold.phase(lid,.05,.17);
      fold('FR_FRT FL_FLT', .84, .95, 29 * slide);
      fold('FT2_FT3', .74, .96, -100 * latched);
      const faces = root.BoxFold.rig(layer, 'H', angles, 'wall');
      const phase = root.BoxFold.phase;
      const flex = phase(progress,.79,.84) - phase(progress,.95,1) *
        (1 - phase(lid,0,.05) + phase(lid,.17,.22));
      faces.forEach((f,i)=>{
        if (f.name==='HT2'||f.name==='FT2') root.BoxFold.bendEars(f,layer.faces[i],flex);
      });
      return faces;
    } else if (id === '10002003') {
      fold('FR_H F_FR', 0, .34, -90);
      fold('F_FL H_HL', .03, .36);
      fold('FR_FRB FL_FLB', .30, .57);
      fold('F_FB2', .57, .84);
      tuck('F_FB2', 'FB1', 0, .6);
      // The two pierced layers stay together when the lid opens.
      fold('FT_FT1', .22, .58, 180);
      // FT2 lies flush against the front behind the hanger.
      top('FR_FRT FL_FLT', .40, .58);
      top('H_HT2', .60, .80);
      tuck('H_HT2', 'HT1', 0, 1);
    } else {
      fold('FL_H F_FL F_FR H_HL', 0, .36, -90);
      fold('FL_FLB FR_FRB', .31, .57);
      fold('F_FB', .57, .84, -90);
      tuck('F_FB', 'FB1');
      opening('FL_FLT FR_FRT', .40, .58, 90, 45);
      top('F_FT', .60, .80, -90);
      tuck('F_FT', 'FT1', 20);
    }
    const faces=root.BoxFold.rig(layer, 'H', angles, 'wall');
    if (id==='10002003'||id==='102610') {
      for (const [i,face] of faces.entries()) {
        const bottom=face.name==='FB1';
        if (!bottom && face.name!==(id==='10002003'?'HT1':'FT1')) continue;
        // Keep full extruded caps when the tongue fits without flexing.
        const length=layer.faces[i].h;
        if (id==='102610' && length*length<=4.5*dims.W) continue;
        const front=!bottom && id==='10002003';
        const wall=faces.find(f=>f.name===(front?'F':'H')).points;
        const ys=wall.map(p=>p[1]);
        const rim=bottom?Math.min(...ys):Math.max(...ys);
        const hinge=bottom?(id==='10002003'?'F_FB2':'F_FB'):(front?'H_HT2':'F_FT');
        root.BoxFold.guideTongue(face,length,rim,wall[0][2],Math.abs(angles[hinge])/90,bottom);
      }
    }
    return faces;
  };
})(globalThis);
