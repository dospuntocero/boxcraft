(function(root) {
  'use strict';
  function buildBag(layer,{W},progress) {
    const {phase,rig}=root.BoxFold;
    function ease(start,end) {
      const t=phase(progress,start,end);
      return t*t*(3-2*t);
    }
    // Wrap the sides, keeping the glue strip inside the last corner.
    // Start the two long flaps together, then seat the inner one first.
    const seamClosed=.49;
    const first=36*ease(.65,.78)+54*ease(.76,.89);
    const last=36*ease(.65,.78)+54*ease(.89,1);
    // For the 45° crease, sin(side) + cos(side)*cos(first) = 1.
    // Limit the rotation during overlap to leave clearance for the
    // outer flap (1.15 is a visual allowance for the flexible corners).
    const side=Math.min(90-2*Math.atan(Math.cos(first*Math.PI/180))*180/Math.PI,
      90-Math.atan(1.15*Math.cos(last*Math.PI/180))*180/Math.PI);
    // Guide the tab parallel to the front before the edges overlap.
    const guide=90*(1-ease(.27,seamClosed))*ease(.32,.41);
    const faces=rig(layer,'P0',{
      P3_P4:90*ease(0,.17)+guide, P0_P1:90*ease(.06,.32),
      P1_P2:90*ease(.16,.42), P2_P3:90*ease(.27,seamClosed),
      P0_B0:-first, P1_B1:-side, P2_B2:-last, P3_B3:-side, P4_B4:-first
    },'wall');
    const byName=Object.fromEntries(faces.map(f=>[f.name,f]));
    const points=name=>byName[name].points;
    const mix=(a,b,t)=>a.map((v,i)=>v+(b[i]-v)*t);
    // Press and reopen both gussets before squaring the base. Each half
    // stays W/2 wide, including the continuation below the bottom crease.
    const pinch=1.05*(ease(seamClosed,.55)-ease(.55,.65));
    const tuck=W/2*Math.sin(pinch), depthLoss=W*(1-Math.cos(pinch));
    for(const name of ['P2','B2']) {
      const face=byName[name];
      for(const p of [...face.points,...face.holes.flat()]) p[2]-=depthLoss;
    }
    for(const name of ['P1','B1','P3','B3']) {
      const face=byName[name], [a,b,c,d]=face.points;
      const right=name.endsWith('1');
      for(const p of right?[b,c]:[a,d]) p[2]-=depthLoss;
      for(const mid of [mix(a,b,.5),mix(d,c,.5)]) {
        mid[0]+=right?-tuck:tuck;
        face.points.push(mid);
      }
      face.panels=[[0,4,5,3],[4,1,2,5]];
      face.border=[0,4,1,2,5,3];
    }
    // Keep the continuous paper joined along the short flaps. The outer
    // corners flex while the two long flaps overlap.
    const bottom=layer.faces.find(f=>f.name==='B0').h;
    for(const [name,left,right] of [['B0','B3','B1'],['B2','B1','B3']]) {
      const face=byName[name], [a,b,c,d]=face.points;
      const fraction=bottom/Math.hypot(...a.map((v,i)=>b[i]-v));
      const l=mix(d,c,fraction), r=mix(c,d,fraction);
      // B0 and B3 start at opposite ends of the sheet. Only share
      // their corner once the glue strip has reached the leading edge.
      const corner=name==='B0' && progress<seamClosed ? d : points(left)[2];
      face.points=[a,b,points(right)[3],corner,l,r];
      face.panels=[[0,1,5,4],[1,2,5],[0,4,3]];
      face.border=[0,1,2,5,4,3];
    }
    // Continue the first diagonal through the narrow glued overlap.
    const tab=byName.B4;
    const [a,b,c,d]=tab.points;
    const width=Math.hypot(...a.map((v,i)=>b[i]-v));
    const diagonal=mix(d,c,bottom/width);
    const tip=mix(a,diagonal,width/bottom);
    const edge=points('B3')[2];
    tab.points=[a,b,tip,mix(edge,diagonal,width/bottom),edge];
    tab.panels=[[0,1,2],[0,2,3,4]];
    tab.border=[0,1,2,3,4];

    // The rig uses shared crease centerlines. Offset only the rendered
    // layers so the tab seats behind the print and the bottom stacks cleanly.
    const gap=(layer.thickness || .26)*1.1;
    const inset=gap*ease(.32,.41);
    const stack=gap*ease(.94,1);
    byName.P4.renderOffset=[inset/2,0,inset];
    tab.renderOffset=[inset/2,stack,inset];
    byName.B0.renderOffset=[0,stack/2,0];
    byName.B2.renderOffset=[0,-stack,0];
    return faces;
  }

  function build(id,layer,dims,progress) {
    const {phase,rig}=root.BoxFold;
    if(id==='220041') return buildBag(layer,dims,progress);
    const tab=layer.faces[4];
    const width=Math.min(tab.w,dims.L-layer.thickness);
    const inset=Math.atan2(layer.thickness,width)*180/Math.PI;
    const close=phase(progress,.62,1);
    // Turn the tab inward before the last wall swings over the first one.
    // Release that extra rotation as the wall reaches its final position.
    const guide=90*(1-close)*phase(progress,.6,.79);
    const faces=rig(layer,'P0',{
      P3_P4: (90+inset)*phase(progress,0,.32)+guide,
      P0_P1: 90*phase(progress,.15,.64),
      P1_P2: 90*phase(progress,.35,.82),
      P2_P3: 90*close
    },'wall');
    // The extra rotation clears the tip only. Seat the hinge behind P0 too.
    faces[4].renderOffset=[0,0,1.1*layer.thickness*phase(progress,.62,.8)];
    if (width>=tab.w) return faces;

    // A narrow sleeve leaves part of the adhesive flap beyond the first
    // panel. Bend just that strip inside the adjacent wall in the preview,
    // retaining its length and both chamfers. The die itself is unchanged.
    const flap=faces[4];
    const [a,b,c,d]=flap.points;
    const angle=Math.PI/2*phase(progress,.32,.58);
    const cos=Math.cos(angle),sin=Math.sin(angle);
    function wrap(start,end) {
      const hinge=start.map((v,i)=>v+(end[i]-v)*width/tab.w);
      const dx=end[0]-hinge[0],dz=end[2]-hinge[2];
      return [hinge,[hinge[0]+dx*cos-dz*sin,end[1],hinge[2]+dx*sin+dz*cos]];
    }
    const [top,tipTop]=wrap(a,b),[bottom,tipBottom]=wrap(d,c);
    flap.points=[a,top,tipTop,tipBottom,bottom,d];
    flap.panels=[[0,1,4,5],[1,2,3,4]];
    flap.border=[0,1,2,3,4,5];
    return faces;
  }
  root.BoxFoldSleeve=build;
  if(typeof module!=='undefined')module.exports=build;
})(globalThis);
