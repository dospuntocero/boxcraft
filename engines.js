(function(root){
  'use strict';
  const I18n=root.I18n||{t:key=>key,locale:'es-CL'};
  const clone=x=>JSON.parse(JSON.stringify(x));
  function assign(object,path,value){const parts=path.slice(1).split('/');let target=object;for(const key of parts.slice(0,-1))target=target[key];target[parts.at(-1)]=value;}
  function featureVector(rule,dims){
    const values=[dims.L,dims.W,dims.H,8,Math.floor(Math.min(dims.L/2,dims.W*.65)+1e-9),Math.max(7,Math.floor(dims.W*.15+1e-9))];
    return [1,...values.map((v,i)=>(v-rule.base[i])/rule.scale[i])];
  }
  function sheetFit(width,height,sheet){
    const [w,h]=sheet,tolerance=1e-7;
    if(width<=w+tolerance&&height<=h+tolerance)return 'direct';
    if(width<=h+tolerance&&height<=w+tolerance)return 'rotated';
    return null;
  }
  // Conservative rectangular grid: every blank reserves its 3 mm bleed on each side.
  function sheetYield(width,height,sheet,bleed=3){
    if(![width,height,...sheet,bleed].every(Number.isFinite)||width<=0||height<=0||sheet.some(v=>v<=0)||bleed<0)throw Error(I18n.t("Medidas de pliego inválidas."));
    const blankWidth=width+2*bleed,blankHeight=height+2*bleed;
    const grid=(w,h,rotated)=>{const columns=Math.floor((sheet[0]+1e-7)/w),rows=Math.floor((sheet[1]+1e-7)/h);return {count:columns*rows,columns,rows,rotated,blankWidth:w,blankHeight:h,bleed};};
    const direct=grid(blankWidth,blankHeight,false),rotated=grid(blankHeight,blankWidth,true);
    return rotated.count>direct.count?rotated:direct;
  }
  const cardMailer=model=>model.id==='150010'&&model.engine==='compiled';
  function extents(model,dims){
    if(longBase(model,dims)){
      const {totalX,totalY}=longLockSize(model,dims);
      return [totalX,totalY];
    }
    if(model.engine==='bag220041')return [2*dims.L+2*dims.W+20,dims.H+.75*dims.W];
    if(model.engine==='sleeve')return [2*dims.L+2*dims.W+13,dims.H];
    if(model.engine==='pillow187000')return [dims.L+dims.H,(dims.W>=100?18:15)+2*dims.W];
    if(model.engine==='compiled'){const layer=buildCompiled(model,dims);return [layer.totalX,layer.totalY];}
    if(model.engine==='panel188060')return [135.5+2*dims.L,2*dims.W+dims.H];
    if(model.engine==='affine')return ['totalX','totalY'].map(key=>{const r=model.rule.rules['/'+key],axes=['L','W','H'];return r.base+r.slopes_LWH.reduce((sum,s,i)=>sum+s*(dims[axes[i]]-model.rule.base[i]),0);});
    if(model.engine==='derived')return ['totalX','totalY'].map(key=>{const r=model.rule.rules['/'+key];return r[0]+model.rule.axes.reduce((sum,axis,i)=>sum+r[i+1]*(dims[axis]-model.rule.base[i]),0);});
    if(model.engine==='features'){const vector=featureVector(model.rule,dims);return ['totalX','totalY'].map(key=>model.rule.rules['/'+key].reduce((sum,c,i)=>sum+c*vector[i],0));}
    if(model.engine==='height')return ['totalX','totalY'].map(key=>model.layer[key]+(model.rule.slopes['/'+key]||0)*(dims.H-model.rule.baseH));
    if(model.engine==='panels'&&model.rule.recipe==='10001006')return [12.5+2*dims.L+2*dims.W,dims.H+2*dims.W+21];
    return null;
  }
  // Open-ended sleeve. The 13 mm seam follows the Trellis reference layout.
  function buildSleeve(dims, thickness=.5){
    const {L,W,H}=dims, glue=13, chamfer=Math.min(H/4,6);
    if(![L,W,H,thickness].every(Number.isFinite)||L<10||W<glue||H<10||thickness<=0||thickness>=L)
      throw Error(I18n.t("La funda requiere al menos 10 mm de largo y alto, 13 mm de ancho y un espesor positivo menor que el largo."));
    const sizes=[L,W,L,W,glue], faces=[], folds=[];
    let x=0;
    for(let i=0;i<sizes.length;i++){
      const w=sizes[i], name='P'+i;
      if(i)folds.push({name:'P'+(i-1)+'_'+name,x1:x,y1:0,x2:x,y2:H});
      const dlist=i===4
        ?[{mtd:'M',x,y:0},{mtd:'L',x:x+w,y:chamfer},{mtd:'L',x:x+w,y:H-chamfer},{mtd:'L',x,y:H},{mtd:'Z'}]
        :[{mtd:'M',x,y:0},{mtd:'L',x:x+w,y:0},{mtd:'L',x:x+w,y:H},{mtd:'L',x,y:H},{mtd:'Z'}];
      faces.push({name,x,y:0,w,h:H,dlist,holes:null});
      x+=w;
    }
    const seamX=x-glue;
    const cuts=[{mtd:'M',x:0,y:0},{mtd:'L',x:seamX,y:0},{mtd:'L',x,y:chamfer},{mtd:'L',x,y:H-chamfer},{mtd:'L',x:seamX,y:H},{mtd:'L',x:0,y:H},{mtd:'Z'}];
    return {faces,folds,cuts,holes:[],thickness,totalX:x,totalY:H,bleedline:0};
  }
  // 220041 · bolsa kraft de una pieza con fuelles y dos asas troqueladas.
  // Diseño local inspirado en la estructura visible; no es una réplica de Pacdora.
  function buildBag220041({L,W,H}){
    const thickness=.26, glue=20, bottom=.75*W, width=2*(L+W)+glue;
    const sizes=[L,W,L,W,glue], faces=[], folds=[], holes=[];
    const M=(x,y)=>({mtd:'M',x,y}), P=(x,y)=>({mtd:'L',x,y}), Z={mtd:'Z'};
    const rectangle=(x,y,w,h)=>[M(x,y),P(x+w,y),P(x+w,y+h),P(x,y+h),Z];
    const crease=(name,x1,y1,x2,y2)=>folds.push({name,x1,y1,x2,y2});
    // El asa tiene arco y base plana; márgenes de papel a ambos lados.
    // Las dos aberturas son idénticas y se centran en los paneles largos.
    const rx=Math.min(40,(L-40)/2), top=Math.min(25,H/6), ry=Math.min(20,rx/2);
    const handle=c=>[M(c-rx,top+ry),{mtd:'A',rx,ry,ang:0,arc:0,dir:1,x:c+rx,y:top+ry},P(c+rx*.92,top+ry+15),P(c-rx*.92,top+ry+15),Z];
    let x=0;
    for(let i=0;i<sizes.length;i++){
      const w=sizes[i],name='P'+i,base='B'+i;
      const ring=i===0||i===2?[handle(x+w/2)]:[];
      holes.push(...ring);
      faces.push({name,x,y:0,w,h:H,dlist:rectangle(x,0,w,H),holes:ring});
      faces.push({name:base,x,y:H,w,h:bottom,dlist:rectangle(x,H,w,bottom),holes:[]});
      if(i){crease('P'+(i-1)+'_'+name,x,0,x,H);crease('x',x,H,x,H+bottom);}
      crease(name+'_'+base,x,H,x+w,H);
      if(i===1||i===3){
        const mid=x+w/2;
        crease('x',mid,0,mid,H+bottom);
        crease('x',x,H,mid,H-w/2);
        crease('x',mid,H-w/2,x+w,H);
        crease('x',x,H-w/2,x+w,H-w/2);
      }else if(i===0||i===2){
        crease('x',x,H,x+bottom,H+bottom);
        crease('x',x+w,H,x+w-bottom,H+bottom);
        crease('x',x,H-W/2,x+w,H-W/2);
      }
      x+=w;
    }
    return {faces,folds,cuts:rectangle(0,0,width,H+bottom),holes,thickness,totalX:width,totalY:H+bottom,bleedFromCuts:true};
  }
  // 187000 · pillow box. Local reconstruction derived from the rendered blue cut.
  // Coordinates in mm. The top flap height steps at W=100 (15 -> 18 mm) and the
  // lock notch radius follows the blank width (6..7.5 mm in 0.5 mm steps).
  function buildPillow187000(dims){
    const L=Number(dims.L),W=Number(dims.W),H=Number(dims.H);
    if(!(L>0&&W>0&&H>0))throw Error(I18n.t("Introduce dimensiones positivas y válidas."));
    if(H>=W)throw Error(I18n.t("La altura debe ser menor que la anchura en esta caja almohada."));
    if(3*H>L+1e-7)throw Error(I18n.t("La altura no puede superar un tercio de la longitud."));
    const x0=H/2,xl=x0,xr=x0+L;
    const y0=W>=100?18:15;
    const R=(W*W+H*H)/(4*H),a=R-H/2;
    const rt=Math.max(6,Math.min(7.5,Math.round(((L+H)/25)*2)/2));
    const d=R-Math.sqrt(Math.max(0,R*R-rt*rt));
    const dy=W/2-y0;
    const i=-a+Math.sqrt(Math.max(0,R*R-dy*dy));
    const xtl=x0+i,xtr=xr-i;
    const xsR=xr+H/2-d,xsL=xl-H/2+d;
    const ys=y0+1.5*W;
    const M=(x,y)=>({mtd:'M',x,y});
    const P=(x,y)=>({mtd:'L',x,y});
    const A=(rx,x,y,dir)=>({mtd:'A',rx,ry:rx,ang:0,arc:0,dir,x,y});
    const Z=()=>({mtd:'Z'});
    const cuts=[M(xtl,0),P(xtr,0),A(R,xr,y0,0),A(R,xr,y0+W,1),A(R,xsR,ys-rt,1),A(rt,xsR,ys+rt,0),A(R,xr,y0+2*W,1),P(xl,y0+2*W),A(R,xsL,ys+rt,1),A(rt,xsL,ys-rt,0),A(R,xl,y0+W,1),A(R,xl,y0,1),A(R,xtl,0,0),Z()];
    const face=(name,dlist,x,y,w,h)=>({name,dlist,x,y,w,h,holes:null});
    const faces=[
      face('H',[M(xr,y0),A(R,xr,y0+W,0),P(xl,y0+W),A(R,xl,y0,0),Z()],xl,y0,L,W),
      face('F',[M(xr,y0+W),A(R,xr,y0+2*W,0),P(xl,y0+2*W),A(R,xl,y0+W,0),Z()],xl,y0+W,L,W),
      face('HL',[M(xr,y0),P(xl,y0),A(R,xtl,0,0),P(xtr,0),A(R,xr,y0,0),Z()],xl,0,L,y0),
      face('HT',[M(xr,y0),A(R,xr,y0+W,1),A(R,xr,y0,1),Z()],xr,y0,H/2,W),
      face('HB',[M(xl,y0),A(R,xl,y0+W,1),A(R,xl,y0,1),Z()],xl-H/2,y0,H/2,W),
      face('FT',[M(xr,y0+W),A(R,xsR,ys-rt,1),A(rt,xsR,ys+rt,0),A(R,xr,y0+2*W,1),A(R,xr,y0+W,1),Z()],xr,y0+W,H/2,W),
      face('FB',[M(xl,y0+W),A(R,xl,y0+2*W,1),A(R,xsL,ys+rt,1),A(rt,xsL,ys-rt,0),A(R,xl,y0+W,1),Z()],xl-H/2,y0+W,H/2,W)
    ];
    const arc='A'+R+' '+R+' 0 0 0';
    const folds=[
      {d:`M${xl} ${y0}L${xr} ${y0}`},
      {d:`M${xl} ${y0+W}L${xr} ${y0+W}`},
      {d:`M${xr} ${y0}${arc} ${xr} ${y0+W}`},
      {d:`M${xr} ${y0+W}${arc} ${xr} ${y0+2*W}`},
      {d:`M${xl} ${y0+W}${arc} ${xl} ${y0}`},
      {d:`M${xl} ${y0+2*W}${arc} ${xl} ${y0+W}`}
    ];
    return {
      faces,folds,holes:[],cuts,bleeds:[],bleedFromCuts:true,
      totalX:L+H,totalY:y0+2*W,
      knifeSize:{L,W,H,D:0,id:0,ed:0,like:null},
      size:{L,W,H,D:0,id:0,ed:0,like:null},
      outSize:{L,W,H,D:0,id:0,ed:0,like:null},
      science:{id:103,name:'350g white paperboard(0.5mm)'},bleedline:0,thickness:0.5
    };
  }
  // 188060 · hexagonal box. Panel-wise warp: X follows the six panel widths,
  // Y follows top flap (W), body (H), bottom flap (W). Radii stay fixed.
  function buildPanel188060(model,dims){
    const L=Number(dims.L),W=Number(dims.W),H=Number(dims.H);
    if(!(L>0&&W>0&&H>0))throw Error(I18n.t("Introduce dimensiones positivas y válidas."));
    const bL=100.6,bW=40.6,bH=181.6;
    const xb=[0,16,46,46+bL,76+bL,106+bL,106+2*bL,135.5+2*bL];
    const xn=[0,16,46,46+L,76+L,106+L,106+2*L,135.5+2*L];
    const yb=[0,bW,bW+bH,2*bW+bH],yn=[0,W,W+H,2*W+H];
    const map=(v,b,n)=>{for(let i=0;i<b.length-1;i++){if(v<=b[i+1]+1e-9)return n[i]+(v-b[i])*(n[i+1]-n[i])/(b[i+1]-b[i]);}return n[n.length-1]+(v-b[b.length-1]);};
    const layer=clone(model.layer);
    const point=p=>{if(typeof p.x==='number')p.x=map(p.x,xb,xn);if(typeof p.y==='number')p.y=map(p.y,yb,yn);};
    for(const f of layer.faces||[]){
      const x=f.x,y=f.y,w=f.w,h=f.h;
      f.x=map(x,xb,xn);f.y=map(y,yb,yn);f.w=map(x+w,xb,xn)-f.x;f.h=map(y+h,yb,yn)-f.y;
      for(const p of f.dlist||[])point(p);
      for(const hole of f.holes||[])for(const p of hole)point(p);
    }
    for(const c of layer.cuts||[])point(c);
    for(const f of layer.folds||[]){
      if(typeof f.x1==='number')f.x1=map(f.x1,xb,xn);
      if(typeof f.x2==='number')f.x2=map(f.x2,xb,xn);
      if(typeof f.y1==='number')f.y1=map(f.y1,yb,yn);
      if(typeof f.y2==='number')f.y2=map(f.y2,yb,yn);
      point(f);
    }
    layer.totalX=135.5+2*L;layer.totalY=2*W+H;
    if(layer.knifeSize)layer.knifeSize={...layer.knifeSize,L,W,H};
    return layer;
  }

  // 366010 · rigid two-piece box. The Pacdora server returns four layers and
  // changes the outer wrap depth at L>=200: outer = clamp(floor(H/2), 15, 20).
  // Within each regime the geometry is affine in L/W/H (and in outer for B);
  // the coefficients below are fitted from controlled server captures.
  function buildRigid366010Pieces(model,dims,physical){
    const rule=model.rule;
    if(!rule||!rule.regimes||!rule.pieces)throw Error(I18n.t("El modelo no tiene reglas paramétricas."));
    const L=Number(dims.L),W=Number(dims.W),H=Number(dims.H);
    const T=physical&&Number.isFinite(physical.thickness)?Number(physical.thickness):(rule.baseThickness||2);
    if(![L,W,H,T].every(Number.isFinite))throw Error(I18n.t("Introduce dimensiones válidas."));
    let regime=null;
    for(const candidate of rule.regimes){
      const [low,high]=candidate.L;
      if(L>=low-1e-9&&L<=high+1e-9){regime=candidate;break;}
    }
    if(!regime)throw Error(I18n.t("La longitud está fuera del rango paramétrico verificado."));
    const templates=regime.templatesByThickness&&regime.templatesByThickness[String(T)];
    if(!templates)throw Error(I18n.t("El espesor está fuera del rango paramétrico verificado."));
    const ref=regime.ref;
    const outer=regime.id==='B'?Math.min(20,Math.max(15,Math.floor(H/2))):15;
    return rule.pieces.map(piece=>{
      const layer=clone(templates[piece.id]);
      const slopes=regime.slopes[piece.id]||{};
      for(const [path,s] of Object.entries(slopes)){
        const parts=path.slice(1).split('/');
        let target=layer;
        for(let i=0;i<parts.length-1;i++)target=target[parts[i]];
        const key=parts[parts.length-1];
        target[key]+=s[0]*(L-ref.L)+s[1]*(W-ref.W)+s[2]*(H-ref.H)+(s[3]?s[3]*(outer-20):0);
      }
      layer.thickness=piece.paper?0.15:T;
      return {id:piece.id,prefix:piece.prefix,name:piece.name,row:piece.row,col:piece.col,paper:!!piece.paper,layer};
    });
  }
  function translateRigidLayer(layer,dx,dy){
    for(const face of layer.faces||[]){
      face.x+=dx;face.y+=dy;
      for(const p of face.dlist||[]){if(typeof p.x==='number')p.x+=dx;if(typeof p.y==='number')p.y+=dy;}
      for(const hole of face.holes||[])for(const p of hole){if(typeof p.x==='number')p.x+=dx;if(typeof p.y==='number')p.y+=dy;}
    }
    for(const c of layer.cuts||[]){if(typeof c.x==='number')c.x+=dx;if(typeof c.y==='number')c.y+=dy;}
    for(const c of layer.bleeds||[]){if(typeof c.x==='number')c.x+=dx;if(typeof c.y==='number')c.y+=dy;}
    for(const f of layer.folds||[]){
      if(typeof f.x1==='number')f.x1+=dx;
      if(typeof f.x2==='number')f.x2+=dx;
      if(typeof f.y1==='number')f.y1+=dy;
      if(typeof f.y2==='number')f.y2+=dy;
    }
    return layer;
  }
  function buildRigid366010(model,dims,physical,withPieces=false){
    const pieces=buildRigid366010Pieces(model,dims,physical);
    const T=physical&&Number.isFinite(physical.thickness)?Number(physical.thickness):(model.rule.baseThickness||2);
    const gap=25,widths=[0,0],heights=[0,0];
    for(const p of pieces){
      widths[p.col]=Math.max(widths[p.col],p.layer.totalX);
      heights[p.row]=Math.max(heights[p.row],p.layer.totalY);
    }
    const origins=pieces.map(p=>({
      x:p.col===0?0:widths[0]+gap,
      y:p.row===0?0:heights[0]+gap,
    }));
    const totalX=widths[0]+gap+widths[1],totalY=heights[0]+gap+heights[1];
    const composite={
      faces:[],cuts:[],folds:[],holes:[],bleeds:[],bleedCuts:[],bleedFaces:[],
      pieceLabels:[],multiPiece:true,officialBleeds:false,bleedFromCuts:true,
      totalX,totalY,thickness:T,bleedline:3,
    };
    pieces.forEach((p,index)=>{
      const origin=origins[index];
      translateRigidLayer(p.layer,origin.x,origin.y);
      composite.faces.push(...p.layer.faces);
      composite.cuts.push(...p.layer.cuts);
      composite.folds.push(...p.layer.folds);
      composite.holes.push(...p.layer.holes);
      composite.bleeds.push(...p.layer.bleeds);
      if(p.paper){composite.bleedCuts.push(...p.layer.cuts);composite.bleedFaces.push(...p.layer.faces);}
      composite.pieceLabels.push({id:p.id,name:p.name,x:origin.x+2,y:origin.y+5});
    });
    const L=Number(dims.L),W=Number(dims.W),H=Number(dims.H);
    composite.knifeSize={L,W,H,D:0,id:0,ed:0,like:null};
    composite.size={L,W,H,D:T,id:0,ed:0,like:null};
    composite.outSize={L:L+9.95,W:W+9.95,H:H+4.45,D:0,id:0,ed:0,like:null};
    composite.science=model.layer&&model.layer.science;
    if(withPieces)composite.pieces=pieces.map(p=>({id:p.id,prefix:p.prefix,name:p.name,paper:p.paper,layer:p.layer}));
    return composite;
  }
  // Compiled rules: features derived from L/W/H (linear, rounded, clamped,
  // or simple nonlinear arcs) plus per-path affine coefficients and optional
  // topology regimes. This keeps server-exposed intermediate parameters exact.
  function matchesCondition(cond,dims,features){
    for(const [key,rule] of Object.entries(cond||{})){
      const value=key in dims?dims[key]:features[key];
      if(!Number.isFinite(value))return false;
      if(rule.min!=null&&value<rule.min-1e-9)return false;
      if(rule.max!=null&&value>rule.max+1e-9)return false;
      if(rule.lt!=null&&!(value<rule.lt))return false;
      if(rule.lte!=null&&!(value<=rule.lte))return false;
      if(rule.gt!=null&&!(value>rule.gt))return false;
      if(rule.gte!=null&&!(value>=rule.gte))return false;
    }
    return true;
  }
  function evalExpr(expr,dims,features){
    if(expr==null)return 0;
    if(typeof expr==='number')return expr;
    if(expr.expr&&!expr.op)return evalExpr(expr.expr,dims,features);
    if(expr.op==='piecewise'){
      for(const item of expr.cases||[])if(matchesCondition(item.when,dims,features))return evalExpr(item.value,dims,features);
      return 0;
    }
    if(expr.op){
      const args=(expr.args||[]).map(a=>evalExpr(a,dims,features));
      if(expr.op==='sqrt')return Math.sqrt(Math.max(0,args[0]));
      if(expr.op==='hypot')return Math.hypot(...args);
      if(expr.op==='atan2')return Math.atan2(args[0],args[1]);
      if(expr.op==='min')return Math.min(...args);
      if(expr.op==='max')return Math.max(...args);
      throw Error(I18n.t("Operación de regla no soportada."));
    }
    let value=expr.const||0;
    for(const [key,coef] of Object.entries(expr)){
      if(key==='const')continue;
      const v=key in dims?dims[key]:(features?.[key]||0);
      value+=coef*v;
    }
    return value;
  }
  function evalFeature(spec,dims,features){
    if(spec.op==='piecewise'||spec.op==='min'||spec.op==='max')return evalExpr(spec,dims,features);
    let value=evalExpr(spec.expr,dims,features);
    const step=spec.step||1;
    if(spec.op==='round')value=Math.round(value/step)*step;
    else if(spec.op==='floor')value=Math.floor(value/step)*step;
    else if(spec.op==='ceil')value=Math.ceil(value/step)*step;
    else if(spec.op==='clamp')value=Math.min(spec.max??Infinity,Math.max(spec.min??-Infinity,value));
    else if(spec.op!=='none'&&spec.op)throw Error(I18n.t("Operación de parámetro no soportada."));
    return value;
  }
  function compiledFeatures(model,dims){
    const features={};
    for(const [name,spec] of Object.entries(model.rule.tables||{})){
      const raw=(dims[spec.key]-spec.from)/spec.step;
      const index=Math.max(0,Math.min(spec.values.length-1,Math.round(raw)));
      features[name]=spec.values[index];
    }
    for(const [name,spec] of Object.entries(model.rule.tables2d||{})){
      const [k1,k2]=spec.keys;
      const i=Math.max(0,Math.min(spec.size[0]-1,Math.round((dims[k1]-spec.from[0])/spec.step[0])));
      const j=Math.max(0,Math.min(spec.size[1]-1,Math.round((dims[k2]-spec.from[1])/spec.step[1])));
      features[name]=spec.values[i*spec.size[1]+j];
    }
    for(const [name,spec] of Object.entries(model.rule.features||{}))features[name]=evalFeature(spec,dims,features);
    return features;
  }
  function selectCompiledRegime(model,dims,features){
    const regimes=model.rule.regimes||[];
    for(const regime of regimes)if(matchesCondition(regime.when,dims,features))return regime;
    return regimes.find(regime=>!regime.when)||null;
  }
  function buildCompiled(model,dims){
    const rule=model.rule;
    if(!rule)throw Error(I18n.t("El modelo no tiene reglas paramétricas."));
    const features=compiledFeatures(model,dims);
    const regime=selectCompiledRegime(model,dims,features)||{template:model.layer,rules:rule.rules};
    const layer=clone(regime.template||model.layer);
    for(const [path,coeffs] of Object.entries(regime.rules||rule.rules||{})){
      let value=coeffs.const||0;
      for(const [key,coef] of Object.entries(coeffs)){
        if(key==='const')continue;
        const v=key in dims?dims[key]:features[key];
        if(!Number.isFinite(v))throw Error(I18n.t("Estas medidas no producen una geometría válida."));
        value+=coef*v;
      }
      assign(layer,path,value);
    }
    return layer;
  }
  // The affine sample covers the short base only. Other stock profiles are fixed captures.
  const snapLock = model => model.id==='102010' && model.engine==='affine';
  const longBase = (model,dims) => snapLock(model) && dims.L>=2*dims.W;
  function longLockSize(model,{L,W,H}){
    const glue=model.layer.faces.find(f=>f.name==='HL').w;
    const tuck=L>=200?25:L>130?20:L>=100?15:L>=60?13:10;
    const tongue=Math.min(22,Math.floor(W/5)+4);
    const depth=W/2+tongue;
    const bottom=tuck+W-.75+H;
    return {glue,tuck,tongue,depth,bottom,totalX:glue+2*(L+W)-.5,totalY:bottom+depth};
  }

  function buildLongLock(model,dims){
    const {L,W,H}=dims;
    const {glue:g,tuck:c,tongue:k,depth,bottom:b,totalX:x4,totalY:end}=longLockSize(model,dims);
    const double=5*L>=11*W-1e-7;
    const x1=g+L,x2=x1+W,x3=x2+L,top=b-H,y=top+.5;
    const line=(x,y)=>({mtd:'L',x,y});
    const move=(x,y)=>({mtd:'M',x,y});
    const arc=(x,y,r,dir=1)=>({mtd:'A',x,y,rx:r,ry:r,ang:0,arc:0,dir});
    const close=p=>({mtd:'Z',x:p.x,y:p.y});
    const start=p=>move(p.x,p.y);
    const face=(name,x,y,w,h,path)=>({name,x,y,w,h,dlist:[start(path[0]),...path.slice(1),close(path[0])],holes:null});
    const fold=(name,a,b)=>({name,x1:a.x,y1:a.y,x2:b.x,y2:b.y});
    const rad=Math.PI/180;
    const corner=Math.round(c/2),lip=Math.min(8,Math.floor(L/4));
    const lid=[move(g,y),line(g,c-.75),line(g+.5,c-.75),line(g+.5,corner),
      arc(g+.5+corner,0,corner),line(x1-.5-corner,0),arc(x1-.5,corner,corner),
      line(x1-.5,c-.75),line(x1,c-.75),line(x1,top)];
    const slots=[move(g+.5,c-.75),line(g+lip-.5,c-.75),arc(g+lip,c-.25,.5),line(g+lip,c+.5),
      move(x1-.5,c-.75),line(x1-lip+.5,c-.75),arc(x1-lip,c-.25,.5,0),line(x1-lip,c+.5)];

    // Mirrored dust flaps. Keep the inclined sides tangent to the rounded ends.
    const dust=Math.round((Math.ceil(W)+c)/2),dr=Math.min(Math.round(dust/4),W/6);
    const rise=Math.min(6,W/6),tip=y-dust,ay=tip+dr*(1-Math.sin(13*rad));
    const ax=3.3+(y-rise-3-ay)*Math.tan(13*rad),offset=ax+dr*Math.cos(13*rad);
    if(offset>=W-5 || ay>=y-rise-3 || W<g+.5)throw Error(I18n.t("No hay espacio para las solapas laterales."));
    const right=[arc(x1+1.0653311931,y,.65,0),arc(x1+1.1857233774,y-.1318961248,.65,0),
      line(x1+3.5,y-3.5),line(x1+4.5,tip),line(x2-offset,tip),arc(x2-ax,ay,dr),
      line(x2-3.3,y-rise-3),line(x2-.3,y-rise),line(x2-.3,y)];
    const left=[line(x3+.3,y),line(x3+.3,y-rise),line(x3+3.3,y-rise-3),line(x3+ax,ay),
      arc(x3+offset,tip,dr),line(x4-4.5,tip),line(x4-3.5,y-3.5),line(x4,y)];

    // M is the receiving span. Divide it into two equal sockets and a
    // central bridge. Each mating tab is 0.5 mm narrower than its socket.
    const margin=Math.floor(W-.5)/2,span=L-2*margin;
    const socket=double?Math.round(span/3):span;
    const r=Math.min(Math.round(k/4),(socket-.5)/3,margin/3);
    const neck=end-k,shoulder=b+margin;
    const sideY=end-r*(1+Math.sin(15*rad));
    const run=(sideY-shoulder)*Math.tan(15*rad);
    const inset=run-r*Math.cos(15*rad);
    const edge=x3+W/2;
    const outer=[line(x4,b),line(edge,shoulder),line(edge+run,sideY),
      arc(edge+inset,end,r),line(x3+.5,end),line(x3+.5,b+.3),arc(x3+.4,b,.5,0),arc(x3,b-.2,.5,0)];
    const inner=[arc(x2-.5,b+.3,.5,0),line(x2-.5,end),line(x2-W/2-inset,end),
      arc(x2-W/2-run,sideY,r),line(x2-W/2,shoulder),line(x1+.407,b)];
    const tab=(a,z)=>[line(a,neck),line(a,end-r),arc(a-r,end,r),line(z+r,end),arc(z,end-r,r),line(z,neck)];
    const notch=(a,z)=>[line(a+r,end),arc(a,end-r,r),line(a,neck),line(z,neck),line(z,end-r),arc(z-r,end,r)];
    const frontR=x3-margin-.25,frontL=x2+margin+.25;
    const backR=x1-margin,backL=g+margin;
    const tabs=double?[...tab(frontR,frontR-socket+.5),...tab(frontL+socket-.5,frontL)]:tab(frontR,frontL);
    const sockets=double?[...notch(backR,backR-socket),...notch(backL+socket,backL)]:notch(backR,backL);
    const front=[arc(x3-.356,b-.051,.5,0),line(x3-.406,b),...tabs,line(x2+.406,b),
      line(x2+.406,b),line(x2+.356,b-.051),arc(x2-.4,b,.5,0)];
    const back=[line(x1+.407,b),line(x1+.354,b-.053),arc(x1-.4,b,.5,0),
      arc(x1-.5,b+.3,.5,0),line(x1-.5,end),...sockets,line(g+.5,end),line(g+.5,b+.3),arc(g+.4,b,.5,0),arc(g,b-.2,.5,0)];
    const bevel=g*Math.tan(15*rad);
    const glue=[line(0,b-.2-bevel),line(0,y+bevel),line(g,y)];
    const cuts=[...lid,...right,...left,...outer,...front,...inner,
      ...back,...glue,close(lid[0]),...slots];
    // The outer flap ends in two arcs. The adjacent walls share their
    // endpoints, but approach them along straight edges.
    const toPoint=p=>line(p.x,p.y);
    const base=point=>line(point,top);
    const faces=[
      face('H',g,top,L,H,[base(g),base(x1),line(x1,b-.2),arc(x1-.4,b,.5),line(g+.4,b),arc(g,b-.2,.5),line(g,y)]),
      face('FR',x1,top,W,H,[base(x1),right[0],right.at(-1),line(x2,y),line(x2,b-.2),line(x2-.4,b),inner.at(-1)]),
      face('F',x2,y,L,H,[line(x2,y),line(x3,y),toPoint(outer.at(-1)),front[0],front[1],front.at(-4),line(x2,b-.2)]),
      face('FL',x3,y,W-.5,H,[line(x3,y),left.at(-1),outer[0],toPoint(outer.at(-2)),outer.at(-1)]),
      face('HT2',g,c,L,W-.75,[base(g),lid[1],lid[2],slots[1],slots[2],line(g+lip,c),line(x1-lip,c),line(x1-lip,c-.25),arc(x1-lip+.5,c-.75,.5),lid[7],lid[8],lid[9]]),
      face('HT1',g,0,L,c,[...lid.slice(2,8),slots[5],slots[6],line(x1-lip,c),line(g+lip,c),line(g+lip,c-.25),arc(g+lip-.5,c-.75,.5,0)]),
      face('FRT',x1,tip,W,dust,right),face('FLT',x3,tip,W-.5,dust,left),
      face('HL',0,y,g,b-y,[line(g,b-.2),...glue]),
      face('FRB',x1,b,W,depth,[front.at(-1),...inner]),
      face('FLB',x3,b,W-.5,depth,outer.slice(0,-1)),
      face('HB',g,b,L,depth,back.slice(2,-1)),face('FB',x2,b,L,depth,[tabs.at(-1),front.at(-4),front[1],...tabs])
    ];
    const folds=[fold('H_HT2',base(g),base(x1)),fold('FR_H',base(x1),line(x1,b-.2)),
      fold('H_HB',back[2],back.at(-2)),fold('H_HL',line(g,b-.2),lid[0]),fold('FR_FRT',right[0],right.at(-1)),
      fold('F_FR',line(x2,y),line(x2,b-.2)),fold('FR_FRB',front.at(-1),inner.at(-1)),
      fold('F_FL',line(x3,y),outer.at(-1)),fold('F_FB',front[1],front.at(-4)),fold('FL_FLT',left[0],left.at(-1)),
      fold('FL_FLB',outer[0],outer.at(-2)),fold('HT2_HT1',line(g+lip,c),line(x1-lip,c))];
    return {faces,cuts,folds,holes:[],thickness:.5,totalX:x4,totalY:end,lockTabs:double?2:1};
  }
  // The 0.42 mm mailer has parametric cuts and creases but static painted
  // contours. Reuse the corresponding die vertices, including the slot cuts.
  function resizeCardFaces(layer){
    const c=layer.cuts;
    const end=(name,n)=>{
      const fold=layer.folds.find(f=>f.name===name);
      return {x:fold['x'+n],y:fold['y'+n]};
    };
    const back=end('HB_HBL',2),left=end('H_L',1);
    const contours={
      F:[82,8,15,75,82,82],
      FL:[75,76,77,78,79,80,81,82,75,75],
      FR:[15,8,9,10,11,12,13,14,15,15],
      FT:[0,1,2,3,6,7,8,82,83,84,0,0],
      FTL:[84,85,86,87,84,84], FTR:[6,3,4,5,6,6],
      FB:[66,68,73,74,75,15,16,17,22,23,66,66],
      FBL:[68,69,70,71,72,73,68,68], FBR:[22,17,18,19,20,21,22,22],
      HB:[39,40,45,back,50,51,39,39],
      HBL:[back,46,47,48,49,50,back,back], HBR:[45,40,41,42,43,44,45,45],
      HL:[52,53,54,55,56,57,58,59,60,61,62,63,64,65,52,52],
      HR:[37,24,25,26,27,28,29,30,31,32,33,34,35,36,37,37],
      H:[66,23,89,90,91,92,97,98,99,100,38,left,104,103,102,101,96,95,94,93,66,66],
      L:[left,52,65,66,93,94,95,96,101,102,103,104,left,left],
      R:[38,100,99,98,97,92,91,90,89,23,24,37,38,38]
    };
    for(const face of layer.faces){
      face.dlist=contours[face.name].map((index,i)=>{
        const p=typeof index==='number'?c[index]:index;
        const command=face.dlist[i];
        if(command.mtd==='A')return {...p};
        return {mtd:command.mtd,x:p.x,y:p.y};
      });
    }
  }
  // 180320 has two coordinate frames. The window spans W perpendicular to
  // the hypotenuse. Stretching the sheet along X/Y skews that hinge.
  function resizeSandwich(layer,dims){
    const dl=dims.L-120,dw=dims.W-75,q=dw*Math.SQRT1_2;
    if(!dl&&!dw)return;
    const top=[dw,q],base=[dw,q+dl],tip=[dw+dl,q+dl];
    const far=[dw+q,0],right=[dw+q+dl,0],corner=[dw+q+dl,dl];
    const foot=[dw,q+dl+dw],lower=[dw+dl,q+dl+dw];
    const tongue=[dw+dl/2,foot[1]],catchTab=[dw+q+dl/2,0];
    const leftSlot=[0,q+dl/2],rightSlot=[right[0],dl/2];
    // Contour runs of the reference die, then the four split slots and nick.
    // Keep tongue lengths, slit sizes, corner radii and seam offsets fixed.
    const runs=[[0,base],[2,[0,base[1]]],[4,[0,q]],[7,top],[10,far],
      [18,catchTab],[20,right],[24,corner],[26,tip],[27,lower],[35,tongue],
      [38,foot],[44,base],[48,tongue],[52,catchTab],[56,leftSlot],[60,rightSlot],[62,top]];
    const key=(x,y)=>Math.round(x*1e5)+','+Math.round(y*1e5);
    const shifts=new Map();
    layer.cuts.forEach(({x,y},i)=>shifts.set(key(x,y),runs.find(([end])=>i<=end)[1]));
    // The creases stop halfway across each notch, between cut vertices.
    for(const [i,delta] of [[0,leftSlot],[9,rightSlot]]){
      const a=layer.folds[i],b=layer.folds[i+1];
      shifts.set(key(a.x2,a.y2),delta);
      shifts.set(key(b.x1,b.y1),delta);
    }
    function move(point,suffix=''){
      const x='x'+suffix,y='y'+suffix;
      const [dx,dy]=shifts.get(key(point[x],point[y]));
      point[x]+=dx;point[y]+=dy;
    }
    function windowPath(path){
      for(const p of path){
        const along=p.x+p.y>295?dl:0,across=p.x-p.y>65?q:0;
        p.x+=dw+along+across;p.y+=q+along-across;
      }
    }
    for(const p of layer.cuts)move(p);
    for(const fold of layer.folds){move(fold,1);move(fold,2);}
    layer.holes.forEach(windowPath);
    for(const face of layer.faces){
      for(const p of face.dlist)move(p);
      face.holes?.forEach(windowPath);
      const xs=face.dlist.map(p=>p.x),ys=face.dlist.map(p=>p.y);
      face.x=Math.min(...xs);face.y=Math.min(...ys);
      face.w=Math.max(...xs)-face.x;face.h=Math.max(...ys)-face.y;
    }
    layer.totalX+=corner[0];layer.totalY+=foot[1];
  }
  function generate(model,dims,physical){
    if(physical&&model.materialCapability){
      const cap=model.materialCapability;
      if(!Number.isFinite(physical.thickness)||(root.TroquelMaterials? !root.TroquelMaterials.profile(cap,physical) : physical.materialId!==cap.originalMaterialId||Math.abs(physical.thickness-cap.originalThickness)>1e-8))throw Error(cap.blockedReason);
    }
    for(const [axis,value] of Object.entries(dims)){
      if(!Number.isFinite(value))throw Error(I18n.t("Introduce una medida válida."));
      if(model.bounds[axis]){const [min,max]=model.bounds[axis];if(value<min-1e-8||(max!=null&&value>max+1e-8))throw Error(`${{L:I18n.t("Longitud"),W:I18n.t("Anchura"),H:I18n.t("Altura")}[axis]}: ${max==null?`${I18n.t("mínimo")} `+min:min+'–'+max} mm.`);}
      else if(Math.abs(value-model.dims[axis])>1e-8)throw Error(I18n.t("Esta medida se conserva en su valor original."));
    }
    const longLock=longBase(model,dims);
    let layer=longLock?buildLongLock(model,dims):model.engine==='bag220041'?buildBag220041(dims):model.engine==='sleeve'?buildSleeve(dims,physical?.thickness??model.thickness??.5):model.engine==='pillow187000'?buildPillow187000(dims):model.engine==='panel188060'?buildPanel188060(model,dims):model.engine==='rigid366010'?buildRigid366010(model,dims,physical):model.engine==='compiled'?buildCompiled(model,dims):clone(model.layer);
    const rule=model.rule;
    if(model.engine==='derived')for(const [path,r] of Object.entries(rule.rules))assign(layer,path,r[0]+rule.axes.reduce((sum,axis,i)=>sum+r[i+1]*(dims[axis]-rule.base[i]),0));
    if(model.engine==='panels'&&rule.recipe==='180320')resizeSandwich(layer,dims);
    else if(model.engine==='panels'){
      // Piecewise panel coordinates keep the glue strip and terminal tongues fixed.
      // This is a local reconstruction, not the original server's formula.
      const L=dims.L,W=dims.W,H=dims.H;
      const xOld=[0,13,53,93,133,172.5];
      const xNew=[0,13,13+L,13+L+W,13+2*L+W,12.5+2*L+2*W];
      const yOld=[0,11,50.25,180.25,220,231];
      const yNew=[0,11,W+10.25,H+W+10.25,H+2*W+10,H+2*W+21];
      function map(v,from,to){let i=0;while(i<from.length-2&&v>from[i+1])i++;return to[i]+(v-from[i])*(to[i+1]-to[i])/(from[i+1]-from[i]);}
      const mx=v=>map(v,xOld,xNew),my=v=>map(v,yOld,yNew);
      function transform(o){if(!o||typeof o!=='object')return;if(Array.isArray(o)){o.forEach(transform);return;}
        const x=o.x,y=o.y,w=o.w,h=o.h;
        for(const key of ['x','x1','x2'])if(typeof o[key]==='number')o[key]=mx(o[key]);
        for(const key of ['y','y1','y2'])if(typeof o[key]==='number')o[key]=my(o[key]);
        if(typeof x==='number'&&typeof w==='number')o.w=mx(x+w)-mx(x);
        if(typeof y==='number'&&typeof h==='number')o.h=my(y+h)-my(y);
        Object.values(o).forEach(transform);
      }
      transform(layer);layer.totalX=mx(model.layer.totalX);layer.totalY=my(model.layer.totalY);
    }
    if(!longLock&&model.engine==='affine')for(const [path,r] of Object.entries(rule.rules))assign(layer,path,r.base+r.slopes_LWH.reduce((sum,s,i)=>sum+s*(dims['LWH'[i]]-rule.base[i]),0));
    if(model.engine==='features'){
      const vector=featureVector(rule,dims);
      for(const [path,coeffs] of Object.entries(rule.rules))assign(layer,path,coeffs.reduce((sum,c,i)=>sum+c*vector[i],0));
    }
    if(model.engine==='height')for(const [path,slope] of Object.entries(rule.slopes)){
      const parts=path.slice(1).split('/');let t=layer;for(const key of parts.slice(0,-1))t=t[key];t[parts.at(-1)]+=slope*(dims.H-rule.baseH);
    }
    // Only compare like topologies, up to the first closed contour.
    if(cardMailer(model)||(snapLock(model)&&!longLock)){
      for(let i=1;i<layer.cuts.length&&layer.cuts[i].mtd!=='Z';i++){
        const c=layer.cuts[i],prev=layer.cuts[i-1],a=model.layer.cuts[i-1],b=model.layer.cuts[i];
        if(c.mtd==='L'&&(c.x-prev.x)*(b.x-a.x)+(c.y-prev.y)*(b.y-a.y)<-1e-5)
          throw Error(I18n.t("No hay espacio para las solapas laterales."));
      }
    }
    if(cardMailer(model)){
      if(Object.keys(model.dims).every(k=>dims[k]===model.dims[k]))layer=clone(model.layer);
      else resizeCardFaces(layer);
      if([27,29,31,33,35].some(i=>layer.cuts[i].y-layer.cuts[i-1].y<.001)||
         layer.faces.some(f=>f.w<=0||f.h<=0)||
         layer.cuts.some(c=>c.mtd!=='Z'&&(c.x<-.001||c.y<-.001||c.x>layer.totalX+.001||c.y>layer.totalY+.001)))
        throw Error(I18n.t("No hay espacio para las solapas laterales."));
      layer.bleedCuts=layer.cuts.slice(0,layer.cuts.findIndex(c=>c.mtd==='Z')+1);
    }
    if(snapLock(model)){
      if(layer.faces.some(f=>f.w<=0||f.h<=0)||dims.W<model.layer.faces.find(f=>f.name==='HL').w+.5)
        throw Error(I18n.t("No hay espacio para las solapas laterales."));
      if(longLock)layer.bleedCuts=layer.cuts.slice(0,layer.cuts.findIndex(c=>c.mtd==='Z')+1);
    }
    if(!Number.isFinite(layer.totalX)||!Number.isFinite(layer.totalY)||layer.totalX<=0||layer.totalY<=0)throw Error(I18n.t("Estas medidas no producen un plano válido."));
    if(model.materialWidthMm&&layer.totalX>model.materialWidthMm+1e-7)throw Error(`${I18n.t("El ancho del plano (")}${Number(layer.totalX.toFixed(3))} ${I18n.t("mm) supera el material de")} ${model.materialWidthMm} ${I18n.t("mm. Reduce longitud o anchura.")}`);
    if(model.materialSheetMm&&!sheetFit(layer.totalX,layer.totalY,model.materialSheetMm))throw Error(`${I18n.t("El plano de")} ${Number(layer.totalX.toFixed(2))} × ${Number(layer.totalY.toFixed(2))} ${I18n.t("mm no cabe en el pliego de")} ${model.materialSheetMm.join(' × ')} ${I18n.t("mm, tampoco girado. Reduce las medidas.")}`);
    function inspect(value){if(typeof value==='number'&&!Number.isFinite(value))throw Error(I18n.t("Estas medidas no producen una geometría válida."));if(value&&typeof value==='object'){for(const [key,v] of Object.entries(value)){if((key==='rx'||key==='ry')&&v<0)throw Error(I18n.t("Estas medidas producen un radio negativo."));inspect(v);}}}inspect(layer);
    // Captured material profiles may omit stock thickness from the layer.
    if(model.materialCapability&&physical)layer.thickness??=physical.thickness;
    return layer;
  }
  function fieldBounds(model,dims,axis){
    if(!model.bounds[axis])return null;
    const bounds=[...model.bounds[axis]];
    if(model.engine==='pillow187000'){
      if(axis==='L')bounds[0]=Math.max(bounds[0],3*dims.H);
      if(axis==='W')bounds[0]=Math.max(bounds[0],dims.H+.01);
    }
    if(axis==='W'&&(snapLock(model)||model.id==='10001006'&&model.engine==='compiled'))
      bounds[0]=Math.max(bounds[0],model.layer.faces.find(f=>f.name==='HL').w+.5);
    // FEFCO 200010: the 1200 mm width is the hard material constraint.
    if(model.id==='200010'&&model.materialWidthMm&&(axis==='L'||axis==='W')){
      const rule=model.rule,total=rule.rules['/totalX'],i='LWH'.indexOf(axis),axes=['L','W','H'];
      const remainder=total.base+total.slopes_LWH.reduce((sum,s,j)=>sum+(j===i?0:s*(dims[axes[j]]-rule.base[j])),0);
      return [bounds[0],rule.base[i]+(model.materialWidthMm-remainder)/total.slopes_LWH[i]];
    }
    if(model.materialSheetMm&&extents(model,dims)){
      let cap=bounds[1]==null?Math.max(...model.materialSheetMm):Math.min(bounds[1],Math.max(...model.materialSheetMm));
      if(model.engine==='pillow187000'&&axis==='H')cap=Math.min(cap,Math.min(dims.W-0.01,Math.floor(dims.L*100/3)/100));
      if((snapLock(model)&&axis!=='H')||cardMailer(model)){
        // Probe from the current valid size, since neither extreme is necessarily drawable.
        const accepts=v=>{try{generate(model,{...dims,[axis]:v});return true;}catch{return false;}};
        const edge=limit=>{
          if(accepts(limit))return limit;
          let good=dims[axis],bad=limit;
          for(let i=0;i<20;i++){
            const mid=(good+bad)/2;
            if(accepts(mid))good=mid;else bad=mid;
          }
          return good;
        };
        return [Math.min(dims[axis],Math.ceil(edge(bounds[0])*100)/100),Math.max(dims[axis],Math.floor(edge(cap)*100)/100)];
      }
      const capDims={...dims,[axis]:cap};
      const [capX,capY]=extents(model,capDims);
      if(sheetFit(capX,capY,model.materialSheetMm))return [bounds[0],cap];
      let low=bounds[0],high=cap;
      for(let i=0;i<40;i++){
        const mid=(low+high)/2;
        const [x,y]=extents(model,{...dims,[axis]:mid});
        if(sheetFit(x,y,model.materialSheetMm))low=mid;else high=mid;
      }
      return [bounds[0],Math.floor(low*100)/100];
    }
    return bounds;
  }
  root.TroquelEngines={generate,fieldBounds,sheetFit,sheetYield,pillow187000:buildPillow187000,sleeve:buildSleeve,bag220041:buildBag220041,panel188060:buildPanel188060,rigid366010:buildRigid366010,rigid366010Pieces:buildRigid366010Pieces,compiled:buildCompiled};
  if(typeof module!=='undefined')module.exports=root.TroquelEngines;
})(globalThis);
