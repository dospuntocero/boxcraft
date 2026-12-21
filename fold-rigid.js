(function (root) {
  'use strict';

  // Greyboard and its paper wrap are cut separately for both halves.
  const roots = ['FG_B1','FP_B','TG_T1','TP_T'];
  root.BoxFoldRigid = function (id, layer, dims, progress, lid) {
    const stage = (start, end) => {
      const t = root.BoxFold.phase(progress, start, end);
      return t*t*(3-2*t);
    };
    const align = stage(.03,.23);
    const board = stage(.22,.36);
    const wrap = stage(.36,.48);
    const corners = stage(.45,.54);
    const sides = stage(.53,.61);
    const cornerRim = stage(.54,.59);
    // Seat the corner tabs first, then wrap the sides before the long
    // returns sweep down the inside walls of each tray.
    const sideRim = stage(.59,.63);
    const longRim = stage(.62,.66);
    const longReturn = stage(.65,.69);
    const flip = stage(.70,.85);
    const stack = stage(.83,.94);
    const close = stage(.93,1);
    const paper = .15;
    const thickness = layer.thickness;
    const centers = new Map(layer.faces.filter(f => roots.includes(f.name))
      .map(f => [f.name.slice(0,2), [f.x+f.w/2, f.y+f.h/2]]));
    const angles = {};
    for (const {name} of layer.folds) {
      const [prefix, parent, child] = name.split('_');
      let amount = board;
      if (prefix[1] === 'P') {
        if (parent.length === 1) amount = /[LR]$/.test(child) ? sides : wrap;
        else if (parent.length === 2 && /[LR]$/.test(child)) amount = corners;
        else if (/^[BT][HF][LR]/.test(child)) amount = cornerRim;
        else if (/[LR]/.test(child)) amount = sideRim;
        else amount = child.endsWith('2') ? longReturn : longRim;
      }
      angles[name] = 90 * amount;
    }

    const topHeight = dims.H + 2*thickness + 2*paper;
    const clearance = Math.hypot(dims.W/2 + thickness*3, dims.H + thickness*2) + 10;
    const lift = stage(.66,.77) * (topHeight+clearance)
      - close * clearance + close * lid * (dims.H + 25);
    // Lift vertically until the rim clears the base, then move the lid back.
    const slide = root.BoxFold.phase(lid, (dims.H+thickness)/(dims.H+25), 1);
    const tilt = Math.PI * flip;
    const cos = Math.cos(tilt), sin = Math.sin(tilt);

    const faces = root.BoxFold.rig(layer, roots, angles).map(face => {
      const [prefix, part] = face.name.split('_');
      const top = prefix[0] === 'T', grey = prefix[1] === 'G';
      const [ox, oz] = centers.get(prefix);
      const [px, pz] = centers.get(prefix[0]+'P');
      const [bx, bz] = centers.get('FP');
      const cx = ox + align*(px-ox) + (top ? stack*(bx-px) : 0);
      const cz = oz + align*(pz-oz) + (top ? stack*(bz-pz) - close*slide*dims.W*.45 : 0);
      // Board panels meet at the inside edge. Paper wraps around their outside.
      const offset = grey ? thickness*.5*board : 0;
      const dy = grey ? align*(thickness+paper)/2 : 0;
      const points = face.points.map(([x,y,z]) => {
        const a = x-ox + (part.endsWith('L') ? -offset : part.endsWith('R') ? offset : 0);
        const b = z-oz + (part.endsWith('H') ? -offset : part.endsWith('F') ? offset : 0);
        return top ? [cx+a, lift+(y+dy)*cos-b*sin, cz+(y+dy)*sin+b*cos]
                   : [cx+a, y+dy, cz+b];
      });
      return {...face, points, thickness:grey ? thickness : paper, board:grey};
    });

    // Paper compresses at the inside corners as the last returns turn down.
    // Fit the free edge between the wrapped side walls. The two ends of
    // the scored hinge stay fixed, including the short bevels at the rim.
    for (const tray of ['FP_B','TP_T']) {
      const side = dir => faces.find(f=>f.name===tray+dir+'2').points[0][0];
      const left=side('L'), right=side('R');
      for (const end of ['F','H']) {
        const face=faces.find(f=>f.name===tray+end+'2');
        const order=end==='H' ? [0,1,2,3,4,5] : [0,5,4,3,2,1];
        const pts=order.map(i=>face.points[i]);
        for (const i of [1,2,3,4]) {
          const point=pts[i];
          const target=Math.max(left,Math.min(right,point[0]));
          point[0]+=(target-point[0])*longRim;
        }
        face.panels=[[0,1,2,3,4,5]];
        face.border=face.panels[0];
      }
    }
    return faces;
  };
})(globalThis);
