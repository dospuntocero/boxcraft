(function(root) {
  'use strict';
  function build(id,layer,dims,progress) {
    const {phase,rig}=root.BoxFold;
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
