(function(root){
  'use strict';
  const I18n=root.I18n||{t:key=>key,locale:'es-CL'};
  const names={get L(){return I18n.t("Longitud");},get W(){return I18n.t("Anchura");},get H(){return I18n.t("Altura");}};
  function anchors(model,layer){
    const face=name=>layer.faces.find(f=>f.name===name);
    const horizontal=(axis,p,t=.8)=>({axis,x1:p.x,y1:p.y+p.h*t,x2:p.x+p.w,y2:p.y+p.h*t});
    const vertical=(axis,p,t=.7)=>({axis,x1:p.x+p.w*t,y1:p.y,x2:p.x+p.w*t,y2:p.y+p.h});
    let result;
    if(model.id==='150010')result=[horizontal('L',face('H'),.84),vertical('W',face('H'),.77),vertical('H',face('FB'),.48)];
    else if(model.id==='12109002')result=[horizontal('L',face('F'),.82),vertical('W',face('F'),.76),vertical('H',face('FT'),.52)];
    else if(model.id==='180370'){
      const b=face('HB'),t=face('FT');
      result=[horizontal('L',b,.42),vertical('W',{...b,h:t.y+t.h-b.y},.25),vertical('H',face('F'),.78)];
    }else if(model.id==='180320')result=[horizontal('L',face('B'),.76),vertical('W',face('B'),.72)];
    else if(model.id==='187000'){
      const h=face('H');
      result=[horizontal('L',h,.8),vertical('W',h,.25)];
    }
    else if(['funda','220041'].includes(model.id))result=[horizontal('L',face('P0'),.8),horizontal('W',face('P1'),.25),vertical('H',face('P2'),.5)];
    else if(model.id==='188060')result=[horizontal('L',face('B'),.8),vertical('W',face('BT'),.5),vertical('H',face('F'),.72)];
    else result=[horizontal('L',face('H'),.8),horizontal('W',face('FR')||face('L'),.25),vertical('H',face('F'),.72)];
    return result.filter(a=>Object.hasOwn(model.dims,a.axis));
  }
  function overall(layer,unit,margin,interactive){
    const {totalX:w,totalY:h}=layer;
    const font=Math.max(w,h)/36;
    const stroke=interactive?'stroke-width="0.8" vector-effect="non-scaling-stroke"':'stroke-width=".2"';
    const format=new Intl.NumberFormat(I18n.locale,{maximumFractionDigits:unit==='in'?4:2});
    const mark=(axis,span,transform)=>{
      const arrow=Math.min(font*.5,span*.25),half=arrow*.3;
      const line=margin*.45,edge=line+font*.25;
      const label=format.format(span/(unit==='in'?25.4:1))+' '+unit;
      return `<g data-total="${axis}" transform="${transform}">
        <path d="M0 3.2V${edge} M${span} 3.2V${edge}" stroke="#9aa4b3" ${stroke}/>
        <path d="M0 ${line}H${span}" stroke="#647184" ${stroke}/>
        <path d="M0 ${line}l${arrow} ${-half}v${2*half}Z M${span} ${line}l${-arrow} ${-half}v${2*half}Z" fill="#647184"/>
        <text x="${span/2}" y="${line+font*.85}" fill="#526275" dominant-baseline="central">${label}</text>
      </g>`;
    };
    return `<g id="medidas-plano" fill="none" font-family="Arial,sans-serif" font-size="${font}" text-anchor="middle">`
      +mark('width',w,`translate(0 ${h})`)+mark('height',h,`translate(${w} ${h}) rotate(-90)`)+'</g>';
  }
  function markup(model,layer,dims,unit,interactive){
    const size=Math.max(layer.totalX,layer.totalY),font=size/31,stroke=interactive?'stroke-width="0.8" vector-effect="non-scaling-stroke"':'stroke-width=".2"';
    const fmt=v=>new Intl.NumberFormat(I18n.locale,{maximumFractionDigits:unit==='in'?4:2}).format(v);
    let out='<defs><marker id="dimension-arrow" viewBox="0 0 8 8" refX="8" refY="4" markerUnits="userSpaceOnUse" markerWidth="'+(font*.5)+'" markerHeight="'+(font*.5)+'" orient="auto-start-reverse"><path d="M0 1.5L8 4L0 6.5Z" fill="#0878ff"/></marker></defs><g id="cotas-caja" fill="none" stroke="#0878ff" >';
    for(const a of anchors(model,layer)){
      const value=dims[a.axis]/(unit==='in'?25.4:1),horizontal=Math.abs(a.y1-a.y2)<1e-7;
      const label=`${fmt(value)} ${unit}`;
      const cx=(a.x1+a.x2)/2+(horizontal?0:-font*1.15),cy=(a.y1+a.y2)/2+(horizontal?-font*1.15:0);
      const width=Math.max(font*3.4,font*(label.length*.58+1.2)),height=font*1.85,tick=font*.3;
      out+=`<g data-dimension="${a.axis}"><path ${stroke} d="M${a.x1} ${a.y1}L${a.x2} ${a.y2}" marker-start="url(#dimension-arrow)" marker-end="url(#dimension-arrow)"/><path ${stroke} d="${horizontal?`M${a.x1} ${a.y1-tick}v${tick*2}M${a.x2} ${a.y2-tick}v${tick*2}`:`M${a.x1-tick} ${a.y1}h${tick*2}M${a.x2-tick} ${a.y2}h${tick*2}`}"/>`;
      if(interactive&&model.bounds[a.axis]&&model.bounds[a.axis][0]!==model.bounds[a.axis][1]){
        const inputValue=Number(value.toFixed(unit==='in'?5:3));
        out+=`<foreignObject x="${cx-width/2}" y="${cy-height/2}" width="${width}" height="${height}" style="overflow:visible"><div xmlns="http://www.w3.org/1999/xhtml" class="dimension-control" style="font-size:${font}px"><input data-canvas-axis="${a.axis}" type="text" inputmode="decimal" autocomplete="off" spellcheck="false" aria-label="${names[a.axis]} ${I18n.t("sobre el plano en")} ${unit}" title="${I18n.t("Editar")} ${names[a.axis].toLowerCase()} ${I18n.t("· Enter para aplicar · Escape para cancelar")}" value="${inputValue}"/><span>${unit}</span></div></foreignObject>`;
      }else{
        out+=`<rect x="${cx-width/2}" y="${cy-height/2}" width="${width}" height="${height}" rx="${font*.2}" fill="#eef6ff" stroke="none"/><text x="${cx}" y="${cy}" fill="#0878ff" stroke="none" font-family="Arial,sans-serif" font-size="${font}" text-anchor="middle" dominant-baseline="central">${label}</text>`;
      }
      out+='</g>';
    }
    return out+'</g>';
  }
  root.TroquelDimensions={anchors,markup,overall};
  if(typeof module!=='undefined')module.exports=root.TroquelDimensions;
})(globalThis);
