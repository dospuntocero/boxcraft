(function (root) {
  'use strict';

  // The dieline lies on XZ with H stationary. Each hinge rotates in the
  // original sheet coordinates before the transforms of its parent panels.
  function buildMailer(layer, dims, progress, lid) {
    function phase(start, end) {
      const t = Math.max(0, Math.min(1, (progress - start) / (end - start)));
      return t * t * (3 - 2 * t);
    }
    const walls = 90 * phase(0, .22);
    const tabs = 90 * phase(.17, .34);
    const sides = 90 * phase(.32, .48);
    const rim = 90 * phase(.45, .59);
    const inner = 90 * phase(.55, .69);
    // The inner lid wings tuck just inside the doubled walls.
    const wings = 92 * phase(.61, .76);
    const ears = 90 * phase(.73, .86);
    // Approach the rim with the skirt extended, then swing the ears into
    // the pockets between the side walls. Withdraw them before lifting.
    const inserted = phase(.94,1) * Math.max(0, 1 - lid/.23);
    const lift = Math.max(0, (lid-.23)/.77);
    const angles = {
      H_FB:walls, H_HB:-walls,
      FB_FBL:-tabs, FB_FBR:tabs, HB_HBL:-tabs, HB_HBR:tabs,
      H_L:-sides, H_R:sides,
      L_LL:-rim, R_RR:rim, LL_HL:-inner, RR_HR:inner,
      // Thin board folds back on itself without an intermediate rim.
      L_HL:-rim-inner, R_HR:rim+inner,
      F_FL:-wings, F_FR:wings, FT_FTL:-ears, FT_FTR:ears,
      FB_F:(90 - 110 * lift) * phase(.78, .94),
      F_FT:20 * (phase(.65,.77) - phase(.8,.9)) + 90 * inserted + 90 * phase(.94,1) * Math.min(1,Math.max(0,(lift-.3)/.4))
    };

    const hinges = new Map();
    for (const fold of layer.folds) {
      if (!Object.hasOwn(angles, fold.name)) continue; // split creases also have unnamed segments
      const [parent, child] = fold.name.split('_');
      const angle = angles[fold.name] * Math.PI / 180;
      const c = Math.cos(angle), s = Math.sin(angle);
      const horizontal = Math.abs(fold.x2 - fold.x1) > Math.abs(fold.y2 - fold.y1);
      const axis = horizontal ? fold.y1 : fold.x1;
      const rotate = horizontal
        ? ([x,y,z]) => [x, y*c - (z-axis)*s, axis + y*s + (z-axis)*c]
        : ([x,y,z]) => [axis + (x-axis)*c - y*s, (x-axis)*s + y*c, z];
      hinges.set(child, {parent, rotate});
    }

    return layer.faces.map(face => {
      const chain = [];
      for (let name = face.name; name !== 'H';) {
        const hinge = hinges.get(name);
        if (!hinge || chain.length >= hinges.size) throw new Error('150010: invalid fold for ' + name);
        chain.push(hinge.rotate);
        name = hinge.parent;
      }
      // Slots along the base are already cut into H's contour. Adding them
      // as interior rings would duplicate the shared boundary.
      const points = root.BoxFold.pathPoints(face.dlist).map(([x,z]) =>
        chain.reduce((point, rotate) => rotate(point), [x, 0, z]));
      const result={name:face.name, points, holes:[]};
      // The standard 1.5 mm rim already aligns the rigid return with its slots.
      // Other stocks need the two projecting tabs to slide along the floor.
      if (layer.thickness===1.5 || (face.name!=='HL' && face.name!=='HR')) return result;
      const left=face.name==='HL', sign=left?1:-1;
      const n=points.length-1, thin=n===14;
      const index=i=>left||!i?i:n-i;
      const at=i=>points[index(i)];
      const t=layer.thickness||.5;
      // The 17-panel die omits the rim. Allow for the tab underneath
      // the return, keeping both ends of the score fixed.
      if (thin) {
        const tab=layer.faces.find(f=>f.name==='HBL');
        const base=layer.faces.find(f=>f.name==='H');
        const inset=tab.x+tab.w-base.x;
        for(let i=1;i<=12;i++)at(i)[0]+=sign*(inset+t/2)*inner/90;
      }
      const border=Array.from({length:n},(_,i)=>i);
      const a=thin?3:2;
      const panels=thin?[[0,1,12,13],[1,2,3,6,7,10,11,12]]:[[0,1,2,5,6,9,10,11]];
      for(const j of [a,a+4]) {
        panels.push([j,j+1,j+2,j+3]);
        if(inner<45)continue;
        const [x,y]=at(j);
        const [tx,ty]=at(j+1);
        const length=Math.hypot(tx-x,ty-y);
        if(y>=2*length||length<=0)continue;
        const angle=Math.atan2(sign*(tx-x),y-ty);
        const floor=Math.acos(Math.min(1,Math.max(0,y)/length));
        const reach=Math.asin(Math.min(1,Math.abs(x-at(0)[0])/length));
        const bend=y>length ? angle*(y/length-1) : -Math.min(floor,reach);
        for(const k of [j+1,j+2]){
          at(k)[0]=x+sign*length*Math.sin(bend);
          at(k)[1]=y-length*Math.cos(bend);
        }
      }
      result.border=border;
      result.panels=panels.map(ids=>ids.map(index));
      return result;
    });
  }

  root.BoxFoldMailer150010 = buildMailer;
  if (typeof module !== 'undefined') module.exports = buildMailer;
})(globalThis);
