'use strict';
const $=s=>document.querySelector(s),$$=s=>[...document.querySelectorAll(s)];
const icons={cube:'<path d="m12 3 9 5v9l-9 5-9-5V8zM3 8l9 5 9-5M12 13v9M7.5 5.5l9 5"/>',ruler:'<path d="m4 17 13-13 4 4L8 21zM14 7l3 3M11 10l2 2M8 13l3 3M5 16l2 2"/>',download:'<path d="M12 3v12m-4-4 4 4 4-4M4 16v4h16v-4"/>',search:'<circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 4.5 4.5"/>',chevron:'<path d="m7 10 5 5 5-5"/>',check:'<path d="m5 12 4 4L19 6"/>',layers:'<path d="m12 3 9 5-9 5-9-5zM3 12l9 5 9-5M3 16l9 5 9-5"/>',arrow:'<path d="M4 12h16m-6-6 6 6-6 6"/>',minus:'<path d="M5 12h14"/>',plus:'<path d="M5 12h14M12 5v14"/>',fit:'<path d="M9 4H4v5m11-5h5v5M4 15v5h5m11-5v5h-5"/>',hand:'<path d="M8 11V6a1.5 1.5 0 0 1 3 0v5-7a1.5 1.5 0 0 1 3 0v7-5a1.5 1.5 0 0 1 3 0v6-3a1.5 1.5 0 0 1 3 0v7c0 4-3 6-6 6h-1c-2 0-3-1-4-2l-5-6a1.5 1.5 0 0 1 2-2l2 2"/>',lock:'<rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/>',reset:'<path d="M4 10a8 8 0 1 1 1 8M4 4v6h6"/>'};
function icon(name){return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${icons[name]||''}</svg>`;}
function hydrateIcons(scope=document){scope.querySelectorAll('[data-icon]').forEach(el=>el.innerHTML=icon(el.dataset.icon));}
hydrateIcons();
const state={models:[],materials:[],sizeMode:'manufacturing',physical:null,selected:null,layer:null,dims:{},unit:'mm',filter:'all',tab:'models',expanded:true,zoom:1,pan:{x:0,y:0},drag:null,settings:{bleed:true,cuts:true,folds:true,faces:false,dimensions:true}};
const format=(v,dec=2)=>new Intl.NumberFormat(I18n.locale,{maximumFractionDigits:dec}).format(v);
const f=v=>Number(v.toFixed(7)).toString();
function pathData(commands){return commands.map(c=>{if(c.mtd==='M'||c.mtd==='L')return `${c.mtd}${f(c.x)} ${f(c.y)}`;if(c.mtd==='A')return `A${f(c.rx)} ${f(c.ry)} ${f(c.ang)} ${Math.round(c.arc)} ${Math.round(c.dir)} ${f(c.x)} ${f(c.y)}`;if(c.mtd==='Q')return `Q${f(c.cx)} ${f(c.cy)} ${f(c.x)} ${f(c.y)}`;if(c.mtd==='Z')return 'Z';throw Error(I18n.t("Comando de trazado no admitido: ")+c.mtd);}).join(' ');}
function displayedDims(){return TroquelMaterials.display(state.selected.materialCapability,state.dims,state.sizeMode,state.physical);}
function displayOffset(axis){return displayedDims()[axis]-state.dims[axis];}
function syncRange(input){
  const factor=state.unit==='in'?25.4:1,value=input.valueAsNumber,min=Number(input.min),max=Number(input.max);
  if(Number.isFinite(value)&&max>min)input.style.setProperty('--fill',Math.min(100,Math.max(0,(value-min)/(max-min)*100)).toFixed(2)+'%');
  if(!Number.isFinite(value))return;
  const shown=format(value/factor,state.unit==='in'?4:2),readout=input.closest('.field-slider')?.querySelector('.field-value');
  if(readout)readout.innerHTML=`${shown} <em>${state.unit}</em>`;
  input.setAttribute('aria-valuetext',`${shown} ${state.unit}`);
}
function fieldBounds(model,dims,axis){const b=TroquelEngines.fieldBounds(TroquelMaterials.modelFor(model,state.physical),dims,axis);if(!b)return null;const delta=displayOffset(axis);return [b[0]+delta,b[1]==null?null:b[1]+delta];}
function generatePhysical(model,dims,physical=state.physical){
  // Keep the captured short widths available to regression tests, but require a usable glue panel in the editor.
  if(model.id==='10001006'){
    const selected=TroquelMaterials.modelFor(model,physical);
    if(selected.engine==='compiled'&&dims.W<TroquelEngines.fieldBounds(selected,dims,'W')[0]-1e-7)
      throw Error(I18n.t("No hay espacio para las solapas laterales."));
  }
  return TroquelMaterials.generate(model,dims,physical,state.materials);}
function xmlText(value){return String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[c]));}
function availableThicknesses(material){
  const cap=state.selected.materialCapability,visible=displayedDims();
  return TroquelMaterials.thicknesses(cap,material).filter(thickness=>{
    const physical={materialId:material.id,thickness};
    try{const dims=TroquelMaterials.manufacture(cap,visible,state.sizeMode,physical);generatePhysical(state.selected,dims,physical);return true;}catch{return false;}
  });
}
function renderPhysical(){
  const m=state.selected,cap=m.materialCapability,factor=state.unit==='in'?25.4:1;
  const available=state.materials.filter(material=>availableThicknesses(material).length),groups=[...new Set(available.map(x=>x.group))];
  $('#materialSelector').hidden=available.length<=1;
  $('#materialSelect').innerHTML=groups.map(group=>`<optgroup label="${xmlText(group)}">${available.filter(x=>x.group===group).map(x=>`<option value="${x.id}" ${x.id===state.physical.materialId?'selected':''}>${xmlText(x.name)}</option>`).join('')}</optgroup>`).join('');
  $('#materialHelp').textContent=I18n.t("Materiales compatibles con geometría verificada para esta caja.");
  const material=state.materials.find(x=>x.id===state.physical.materialId),values=availableThicknesses(material),fixed=values.length===1;
  $('#selectedMaterialName').textContent=material.name;
  $('#thicknessInput').innerHTML=values.map(t=>`<option value="${t}" ${Math.abs(t-state.physical.thickness)<1e-8?'selected':''}>${format(t/factor,6)}</option>`).join('');
  $('#thicknessInput').disabled=fixed;$('#thicknessUnit').textContent=state.unit;$('#thicknessInput').setAttribute('aria-label',`${I18n.t("Espesor en")} ${state.unit}`);
  $('#thicknessMinus').disabled=fixed||state.physical.thickness<=values[0];$('#thicknessPlus').disabled=fixed||state.physical.thickness>=values.at(-1);$('#thicknessStatus').textContent=fixed?I18n.t("Fijo"):I18n.t("Verificado");
  $('#thicknessHelp').textContent=I18n.t("Solo se muestran espesores con geometría verificada para este material y esta caja.");
  $$('[data-size-mode]').forEach(b=>{b.disabled=b.dataset.sizeMode!=='manufacturing'&&(cap.onlyManufacturing||!TroquelMaterials.profile(cap,state.physical)?.offsets?.[b.dataset.sizeMode]);const active=b.dataset.sizeMode===state.sizeMode;b.classList.toggle('active',active);b.setAttribute('aria-pressed',active);});
  $('#sizeModeHelp').textContent=cap.onlyManufacturing?I18n.t("Esta estructura solo admite dimensiones de manufactura."):I18n.t("Cambiar de modo conserva la misma caja. Los valores se convierten al modo elegido.");
}
function commitPhysical(proposed){
  try{const visible=displayedDims(),manufacturing=TroquelMaterials.manufacture(state.selected.materialCapability,visible,state.sizeMode,proposed);const layer=generatePhysical(state.selected,manufacturing,proposed);state.physical=proposed;state.dims=manufacturing;state.layer=layer;setError();renderFields();renderCanvas();}catch(error){renderFields();setError(error.message);}
}
function svgMarkup(layer,settings,preview=false){
  const width=layer.totalX,height=layer.totalY,margin=3.2+Math.max(width,height)*.085;
  const bleedMargin=settings.bleed?3.2:0;
  const multi=!!layer.multiPiece;
  const guide=settings.dimensions&&!multi,view=guide?`${-margin} ${-margin} ${width+margin*2} ${height+margin*2}`:`${-bleedMargin} ${-bleedMargin} ${width+bleedMargin*2} ${height+bleedMargin*2}`;
  let content=settings.faces&&layer.faces.every(f=>f.dlist)?`<g id="caras">${layer.faces.map((face,i)=>`<path fill="hsl(${(i*39+140)%360} 46% 88%)" d="${pathData(face.dlist)}"/>`).join('')}</g>`:'';
  if(preview)content+=artworkPreview(layer);
  if(settings.bleed){const bleedLayer=layer.bleedCuts?.length?{...layer,cuts:layer.bleedCuts,faces:layer.bleedFaces||layer.faces,bleedFromCuts:true}:layer;const bleedPath=layer.bleedPath||(layer.officialBleeds&&layer.bleeds?.length?pathData(layer.bleeds):TroquelBleed.contours(bleedLayer));content+=`<path id="sangrado" data-offset-mm="${layer.bleedPath||!layer.officialBleeds?'3':'oficial'}" d="${bleedPath}" fill="none" stroke="#51aa20" stroke-width="${preview?Math.max(width,height)/650:.2}"/>`;}
  if(settings.cuts){content+=`<path id="corte" d="${pathData(layer.cuts)}" fill="none" stroke="#3159da" stroke-width="${preview?Math.max(width,height)/500:.2}"/>`;content+=`<g id="aberturas" fill="${settings.faces?'#ffffff':'none'}" stroke="#3159da" stroke-width="${preview?Math.max(width,height)/500:.2}">${(layer.holes||[]).map(h=>`<path d="${pathData(h)}"/>`).join('')}</g>`;}
  else if(settings.faces)content+=`<g fill="white">${(layer.holes||[]).map(h=>`<path d="${pathData(h)}"/>`).join('')}</g>`;
  if(settings.folds)content+=`<g id="pliegues" fill="none" stroke="#ec6374" stroke-width="${preview?Math.max(width,height)/750:.2}" stroke-dasharray="${preview?Math.max(width,height)/160:2} ${preview?Math.max(width,height)/220:1}">${layer.folds.map(l=>l.d?`<path d="${l.d}"/>`:`<line x1="${f(l.x1)}" y1="${f(l.y1)}" x2="${f(l.x2)}" y2="${f(l.y2)}"/>`).join('')}</g>`;
  if(multi&&layer.pieceLabels?.length){const labelFont=preview?Math.max(width,height)/95:3.2;content+=`<g id="piezas" font-family="Arial,Helvetica,sans-serif" font-size="${labelFont}" fill="#46505e" paint-order="stroke" stroke="#ffffff" stroke-width="${labelFont*.55}" stroke-linejoin="round">${layer.pieceLabels.map(p=>`<text x="${f(p.x)}" y="${f(p.y)}">${xmlText(p.name)}</text>`).join('')}</g>`;}
  if(guide)content+=TroquelDimensions.overall(layer,state.unit,margin,preview);
  if(guide)content+=TroquelDimensions.markup(TroquelMaterials.modelFor(state.selected,state.physical),layer,displayedDims(),state.unit,preview);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${view}" width="${guide?width+margin*2:width+bleedMargin*2}mm" height="${guide?height+margin*2:height+bleedMargin*2}mm" role="${preview&&guide?'group':'img'}" aria-label="${I18n.t("Troquel")} ${state.selected?.id||''}${I18n.t(", corte y pliegues")}"><title>${I18n.t("Troquel")} ${state.selected?.id||''} · ${TroquelMaterials.modes[state.sizeMode]} · ${xmlText(state.materials.find(m=>m.id===state.physical.materialId).name)} · ${I18n.t("Espesor")} ${state.physical.thickness} mm · ${settings.bleed?I18n.t("Sangrado 3 mm"):I18n.t("Sin sangrado")}</title>${content}</svg>`;
}
function setTab(tab){state.tab=tab;$('#modelsView').hidden=tab!=='models';$('#basicView').hidden=tab!=='basic';$$('[data-tab]').forEach(b=>{const active=b.dataset.tab===tab;b.classList.toggle('active',active);b.setAttribute('aria-selected',active);});if(tab==='basic')renderFields();$(tab==='basic'?'#basicView':'#modelsView').scrollTop=0;}
function modelStatus(model){
  const axes=Object.keys(model.dims),complete=axes.every(axis=>model.bounds[axis]&&Number.isFinite(model.bounds[axis][0]));
  if(model.validation&&model.validation.status==='verified')return I18n.t("Verificado");
  if(model.experimental)return I18n.t("Experimental");
  if(complete&&!model.editabilityIssue&&(!model.minimumDims||axes.every(axis=>Number.isFinite(model.minimumDims[axis])))&&(model.materialWidthMm||model.materialSheetMm))return '';
  if(model.engine==='height')return I18n.t("Solo altura");
  return model.engine?I18n.t("Editable"):I18n.t("Medidas fijas");
}
// The generated catalog may contain printed samples or a technical plan.
const plainPreviews = new Set(['188060','366010','110060','102610']);
function modelPreview(model) {
  if (plainPreviews.has(model.id)) return `assets/model-previews/${model.id}.svg?v=2`;
  return model.previewImage || `assets/${model.id}-caja.svg`;
}
function renderCatalog(){
  const q=$('#search').value.trim().toLocaleLowerCase(I18n.locale),category=$('#category').value;
  const models=state.models.filter(m=>(!q||`${m.id} ${m.name}`.toLocaleLowerCase(I18n.locale).includes(q))&&(!category||m.category===category)&&(state.filter!=='editable'||m.engine));
  $('#libraryCount').textContent=I18n.t("{count} modelos en tu biblioteca",{count:state.models.length});
  $('#modelCount').textContent=models.length;$('#editableCount').textContent=state.models.filter(m=>m.engine).length;$('#emptyState').hidden=models.length>0;
  $('#modelGrid').innerHTML=models.map(m=>`<button class="model-card ${m.id===state.selected?.id?'selected':''}" data-id="${m.id}" aria-label="${I18n.t("Seleccionar")} ${m.name}${I18n.t(", modelo")} ${m.id}" aria-pressed="${m.id===state.selected?.id}"><span class="thumbnail"><img src="${modelPreview(m)}" alt="${m.name}${I18n.t(", imagen del modelo")}" loading="lazy"><span class="selected-check">${icon('check')}</span></span><span class="model-card-name">${m.name}</span><span class="model-card-code">${modelStatus(m)?'<i class="editable-dot"></i>':''}${m.id}${modelStatus(m)?' · '+modelStatus(m):''}</span></button>`).join('');
  $$('#modelGrid button').forEach(b=>b.addEventListener('click',()=>selectModel(b.dataset.id)));
}
function selectModel(id){
  const m=state.models.find(m=>m.id===id);if(!m)return;m.bounds=state.expanded&&m.expandedBounds?m.expandedBounds:(m.referenceBounds||m.verifiedBounds||m.bounds);state.selected=m;state.sizeMode='manufacturing';state.physical={materialId:m.materialCapability.originalMaterialId,thickness:m.materialCapability.originalThickness};state.dims={...(m.initialDims||m.dims)};state.layer=generatePhysical(m,state.dims);state.zoom=1;state.pan={x:0,y:0};setError();
  try{localStorage.setItem('taller.selected',id);}catch{}
  $('#documentName').textContent=`${m.name} · ${m.id}`;$('#canvasModelName').textContent=m.name;$('#infoName').textContent=m.name;$('#infoCode').textContent=m.id;$('#basicModelCode').textContent=`${I18n.t("MODELO")} ${m.id}`;$('#basicModelName').textContent=m.name;
  $('#miniPreview').src=modelPreview(m);$('#miniPreview').alt=`${m.name}${I18n.t(", imagen del modelo")}`;
  $('#faceCount').textContent=state.layer.faces.length;$('#foldCount').textContent=state.layer.folds.length;$('#holeCount').textContent=(state.layer.holes||[]).length;
  $('#editMeasures').innerHTML=`${m.engine?I18n.t("Editar medidas"):I18n.t("Ver medidas originales")} ${icon('arrow')}`;
  const topDownload=$('#download');if(topDownload)topDownload.disabled=false;renderCatalog();renderFields();renderCanvas();updateTransform();
}
function renderFields(){
  if(!state.selected)return;renderPhysical();const m=state.selected,unit=state.unit,factor=unit==='in'?25.4:1;
  $('.range-mode').hidden=!TroquelMaterials.profile(m.materialCapability,state.physical)?.original||!m.engine||!!m.materialWidthMm||!!m.materialSheetMm;
  $('#dimensionFields').innerHTML=Object.entries(displayedDims()).map(([axis,value])=>{
    const profileModel=TroquelMaterials.modelFor(m,state.physical),rawBounds=profileModel.bounds[axis];
    const editable=!!rawBounds&&(rawBounds[1]==null||rawBounds[0]!==rawBounds[1]);
    const closed=!!rawBounds&&rawBounds[1]!=null&&rawBounds[0]!==rawBounds[1];
    const bounds=fieldBounds(m,state.dims,axis),name={L:I18n.t("Longitud"),W:I18n.t("Anchura"),H:I18n.t("Altura")}[axis];
    const rangeText=editable
      ?`${format(bounds[0]/factor,unit==='in'?4:2)}${bounds[1]==null?` ${I18n.t("mínimo")}`:'–'+format(bounds[1]/factor,unit==='in'?4:2)} ${unit}`
      :m.minimumDims?.[axis]!=null?`${I18n.t("Mínimo")} ${format((m.minimumDims[axis]+displayOffset(axis))/factor)} ${unit} ${I18n.t("· Medida fija")}`:I18n.t("Medida original");
    if(closed&&bounds&&bounds[1]!=null&&bounds[0]<bounds[1]){
      const shown=format(value/factor,unit==='in'?4:2),pct=Math.min(100,Math.max(0,(value-bounds[0])/(bounds[1]-bounds[0])*100));
      return `<label class="field-slider"><span class="field-head"><span class="field-label">${name}</span><span class="field-value">${shown} <em>${unit}</em></span></span><input type="range" data-axis="${axis}" min="${bounds[0]}" max="${bounds[1]}" step="any" value="${value}" style="--fill:${pct.toFixed(2)}%" aria-label="${name} ${I18n.t("en")} ${unit}" aria-valuetext="${shown} ${unit}"><span class="field-range">${rangeText}</span></label>`;
    }
    return `<label><span class="field-label">${name}</span><span class="field-input ${editable?'':'readonly'}"><input type="number" inputmode="decimal" data-axis="${axis}" aria-label="${name} ${I18n.t("en")} ${unit}" value="${Number((value/factor).toFixed(unit==='in'?5:3))}" ${editable?`min="${bounds[0]/factor}" ${bounds[1]!=null?`max="${bounds[1]/factor}"`:""} step="any"`:'readonly aria-readonly="true"'}><span>${unit}</span></span><span class="field-range">${rangeText}</span></label>`;
  }).join('');
  if(m.engine==='bag220041'||m.engine==='sleeve'||m.engine==='pillow187000'||m.engine==='affine'||m.engine==='features'||m.engine==='derived'||m.engine==='panels')$('#modelNotice').innerHTML=`<strong>${I18n.t("Medidas editables")}</strong>${I18n.t("Cambia los valores dentro del rango indicado. El plano se recalcula automáticamente.")}`;
  else if(m.engine==='height')$('#modelNotice').innerHTML=`<strong>${I18n.t("Altura experimental")}</strong>${I18n.t("Longitud y anchura permanecen fijas; sus mínimos están registrados como referencia. Puedes editar la altura dentro del pliego.")}`;
  else $('#modelNotice').innerHTML=`<strong>${I18n.t("Medidas originales")}</strong>${I18n.t("Este modelo conserva su geometría capturada. El cambio de dimensiones todavía no está disponible.")}<a role="button" tabindex="0" id="showEditable">${I18n.t("Ver modelos editables →")}</a>`;
  if(m.id==='102010')$('#modelNotice').textContent=I18n.t("Fondo encajable experimental. Comprueba el cierre con una muestra física.");
  if(m.id==='150010'&&TroquelMaterials.modelFor(m,state.physical).engine==='compiled')$('#modelNotice').textContent=I18n.t("Perfil experimental de cartulina de 0,42 mm. Comprueba el encaje antes de fabricar.");
  const editLink=$('#showEditable');if(editLink){const go=()=>{state.filter='editable';$$('[data-filter]').forEach(b=>b.classList.toggle('active',b.dataset.filter==='editable'));$('#search').value='';$('#category').value='';renderCatalog();setTab('models');};editLink.addEventListener('click',go);editLink.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();go();}});}
  $$('#dimensionFields input:not([readonly])').forEach(input=>{input.addEventListener('input',commitInputs);input.addEventListener('change',commitInputs);});updateMeta();
}
function setError(message=''){ $('#inputError').textContent=message;$('#canvasInputError').textContent=message;$('#canvasInputError').hidden=!message;$('#inputError').hidden=!message;const topDownload=$('#download'),secondaryDownload=$('#downloadSecondary');if(topDownload)topDownload.disabled=!!message||!state.layer;if(secondaryDownload)secondaryDownload.disabled=!!message||!state.layer; }
function commitInputs(){
  const proposed={...state.dims},factor=state.unit==='in'?25.4:1;let invalid=false;
  $$('#dimensionFields input:not([readonly])').forEach(input=>{if(input.value===''||!Number.isFinite(input.valueAsNumber)){invalid=true;return;}let value=input.type==='range'?input.valueAsNumber:input.valueAsNumber*factor;const [low,high]=fieldBounds(state.selected,state.dims,input.dataset.axis);if(input.type==='range'){value=Math.min(high??Infinity,Math.max(low,Math.round(value*2)/2));input.value=value;syncRange(input);}else{if(Math.abs(value-low)<.0002)value=low;if(high!=null&&Math.abs(value-high)<.0002)value=high;}proposed[input.dataset.axis]=value-displayOffset(input.dataset.axis);});
  if(invalid){setError(I18n.t("Introduce un número en cada medida editable."));return;}
  try{const layer=generatePhysical(state.selected,proposed);state.dims=proposed;state.layer=layer;setError();refreshLimits();renderPhysical();renderCanvas();}catch(error){setError(error.message);}
}
function refreshLimits(){
  if(!['187000','102010','150010'].includes(state.selected.id))return;
  for(const input of $$('#dimensionFields input:not([readonly])')){
    const [min,max]=fieldBounds(state.selected,state.dims,input.dataset.axis);
    const factor=input.type==='range'||state.unit==='mm'?1:25.4;
    input.min=min/factor;
    if(max!=null)input.max=max/factor;
    const unit=state.unit,scale=unit==='in'?25.4:1,precision=unit==='in'?4:2;
    input.closest('label').querySelector('.field-range').textContent=format(min/scale,precision)+'–'+format(max/scale,precision)+' '+unit;
  }
}
function sameSheet(a,b){const x=[...a].sort((p,q)=>p-q),y=[...b].sort((p,q)=>p-q);return x.every((v,i)=>Math.abs(v-y[i])<=Math.max(1,y[i]*0.02));}
function updateMeta(){if(!state.layer)return;$('.export-note').textContent=(state.settings.bleed?I18n.t("Sangrado: 3 mm"):I18n.t("Sin sangrado"))+` ${I18n.t("· Revisar antes de fabricar")}`;const model=state.selected,digitalSheet=[13*25.4,19.2*25.4],digitalYield=TroquelEngines.sheetYield(state.layer.totalX,state.layer.totalY,digitalSheet),cmSheet=[700,1000],cmYield=TroquelEngines.sheetYield(state.layer.totalX,state.layer.totalY,cmSheet),isFefco=/FEFCO/i.test(model.name),showSheetBlock=!!model.materialSheetMm&&!sameSheet(model.materialSheetMm,digitalSheet),showCmBlock=!isFefco&&(!model.materialSheetMm||!sameSheet(model.materialSheetMm,cmSheet));$('#materialWidth').innerHTML='';$('#modelNotice').hidden=!modelStatus(model);$('#materialWidth').hidden=!model.materialWidthMm&&!showSheetBlock;if(model.materialWidthMm||model.materialSheetMm){if(showSheetBlock){const fit=TroquelEngines.sheetFit(state.layer.totalX,state.layer.totalY,model.materialSheetMm),yieldBleed=Number.isFinite(model.sheetBleed)?model.sheetBleed:3,yieldInfo=TroquelEngines.sheetYield(state.layer.totalX,state.layer.totalY,model.materialSheetMm,yieldBleed);$('#materialWidth').innerHTML=`<strong>${I18n.t("Pliego máximo:")} ${model.materialSheetMm.map(v=>format(v)).join(' × ')} mm</strong><span>${I18n.t("Plano:")} ${format(state.layer.totalX)} × ${format(state.layer.totalY)} mm</span><small>${fit==='rotated'?I18n.t("Cabe girando el troquel 90°"):I18n.t("Cabe en la orientación actual")}</small><strong class="sheet-yield">${yieldInfo.count} ${yieldInfo.count===1?I18n.t("caja"):I18n.t("cajas")} ${I18n.t("por pliego")}</strong><span>${yieldInfo.count?`${yieldInfo.columns} ${yieldInfo.columns===1?I18n.t("columna"):I18n.t("columnas")} × ${yieldInfo.rows} ${yieldInfo.rows===1?I18n.t("fila"):I18n.t("filas")}${yieldInfo.rotated?` ${I18n.t("· Giradas 90°")}`:''}`:I18n.t("El troquel con sangrado no cabe en el pliego.")}</span><small>${yieldBleed===0?I18n.t("Cuadrícula sin sangría: los planos comparten borde; sin separación de máquina."):I18n.t("Cuadrícula con sangrado de 3 mm por lado. Sin entrelazado ni márgenes de máquina.")}</small>`;}else if(model.materialWidthMm)$('#materialWidth').innerHTML=`<strong>${I18n.t("Ancho del material:")} ${format(model.materialWidthMm)} mm</strong><span>${I18n.t("Plano:")} ${format(state.layer.totalX)} ${I18n.t("mm · Disponible:")} ${format(Math.max(0,model.materialWidthMm-state.layer.totalX))} mm</span><small>${I18n.t("Sin límite de largo de material configurado.")}</small><small>${I18n.t("Cajas por pliego: falta definir el largo del material.")}</small>`;for(const input of $$('#dimensionFields input')){const b=fieldBounds(model,state.dims,input.dataset.axis);if(!b)continue;const factor=state.unit==='in'?25.4:1;if(input.type==='range'){input.min=b[0];if(b[1]!=null)input.max=b[1];else input.removeAttribute('max');syncRange(input);}else if(b[1]!=null)input.max=b[1]/factor;else input.removeAttribute('max');input.closest('label').querySelector('.field-range').textContent=b[1]===b[0]?I18n.t('Medida fija'):b[1]==null?`${I18n.t("Desde")} ${format(b[0]/factor)} ${state.unit}`:`${format(b[0]/factor)}–${format(b[1]/factor)} ${state.unit}`;}}if(showCmBlock&&cmYield.count>0){$('#materialWidth').hidden=false;$('#materialWidth').insertAdjacentHTML('beforeend',`<div class="digital-sheet-yield"><strong>${I18n.t("Pliego: 70 × 100 cm")}</strong><span>${format(cmSheet[0])} × ${format(cmSheet[1])} mm</span><strong>${cmYield.count} ${cmYield.count===1?I18n.t("caja"):I18n.t("cajas")} ${I18n.t("por pliego")}</strong><span>${cmYield.columns} ${cmYield.columns===1?I18n.t("columna"):I18n.t("columnas")} × ${cmYield.rows} ${cmYield.rows===1?I18n.t("fila"):I18n.t("filas")}${cmYield.rotated?` ${I18n.t("· Giradas 90°")}`:''}</span><small>${I18n.t("Cuadrícula con sangrado de 3 mm por lado. Sin entrelazado ni márgenes de máquina.")}</small></div>`);}if(digitalYield.count>0){$('#materialWidth').hidden=false;$('#materialWidth').insertAdjacentHTML('beforeend',`<div class="digital-sheet-yield"><strong>${I18n.t("Hoja: 13 × 19,2 in")}</strong><span>${format(digitalSheet[0])} × ${format(digitalSheet[1])} mm</span><strong>${digitalYield.count} ${digitalYield.count===1?I18n.t("caja"):I18n.t("cajas")} ${I18n.t("por hoja")}</strong><span>${digitalYield.count?`${digitalYield.columns} ${digitalYield.columns===1?I18n.t("columna"):I18n.t("columnas")} × ${digitalYield.rows} ${digitalYield.rows===1?I18n.t("fila"):I18n.t("filas")}${digitalYield.rotated?` ${I18n.t("· Giradas 90°")}`:''}`:I18n.t("El troquel con sangrado no cabe en esta hoja.")}</span><small>${I18n.t("Cuadrícula con sangrado de 3 mm por lado. Sin entrelazado ni márgenes de máquina.")}</small></div>`);}const outside=Object.entries(state.dims).some(([axis,value])=>{const b=state.selected.verifiedBounds?.[axis];return b&&(value<b[0]-1e-8||value>b[1]+1e-8);});if(state.selected.experimental)$('#modelNotice').innerHTML=`<strong>${I18n.t("Paramétrico experimental")}</strong>${I18n.t("El plano adapta paneles, solapas y aberturas a tus medidas. Comprueba el armado con una muestra antes de fabricar.")}`;else if(outside)$('#modelNotice').innerHTML=`<strong>${I18n.t("Fuera del rango verificado")}</strong>${I18n.t("Las medidas actuales están fuera del rango verificado. Comprueba solapas y encajes con una muestra antes de fabricar.")}`;else if(state.selected.validation&&state.selected.validation.status==='verified')$('#modelNotice').innerHTML=`<strong>${I18n.t("Geometría verificada")}</strong>${I18n.t("El plano coincide con las capturas de referencia en el rango verificado. Revisa el armado físico antes de fabricar.")}`;else if(state.expanded&&state.selected.engine)$('#modelNotice').innerHTML=`<strong>${model.materialSheetMm||model.materialWidthMm?I18n.t("Medidas comprobadas"):I18n.t("Rango ampliado activado")}</strong>${I18n.t("Las medidas actuales están dentro del rango comprobado.")}`;const factor=state.unit==='in'?25.4:1;$('#summaryModeLabel').textContent=TroquelMaterials.modes[state.sizeMode];$('#dimensionSummary').textContent=Object.values(displayedDims()).map(v=>format(v/factor,state.unit==='in'?4:2)).join(' × ')+` ${state.unit}`;$('#boxDimensions').innerHTML=Object.entries(displayedDims()).map(([axis,v])=>`<span><small>${{L:I18n.t("Longitud"),W:I18n.t("Anchura"),H:I18n.t("Altura")}[axis]}</small><strong>${format(v/factor,state.unit==='in'?4:2)} <em>${state.unit}</em></strong></span>`).join('');const selectedProfile=TroquelMaterials.profile(model.materialCapability,state.physical);if(!selectedProfile.original){$('#modelNotice').hidden=false;$('#modelNotice').innerHTML=`<strong>${I18n.t('Medidas comprobadas')}</strong>${I18n.t(model.engine?'Este material y espesor está disponible únicamente en las medidas comprobadas. Vuelve al material original para editar otras medidas.':'Este modelo está disponible únicamente en las medidas comprobadas.')}`;}$('#faceCount').textContent=state.layer.faces.length;$('#foldCount').textContent=state.layer.folds.length;$('#holeCount').textContent=(state.layer.holes||[]).length;$('#boxDimensions').hidden=!state.settings.dimensions;const multiPiece=!!state.layer.multiPiece;$('#toggleDimensions').disabled=multiPiece;$('#toggleDimensions').setAttribute('aria-pressed',state.settings.dimensions&&!multiPiece);$('#showDimensions').disabled=multiPiece;$('#showDimensions').closest('label').style.opacity=multiPiece?'.55':'';}
const artworkPreview = createArtwork(state, renderCanvas, showToast);
const folding = createFoldControls(state, showToast);
function renderCanvas(){if(!state.layer)return;$('#loading').hidden=true;state.renderingCanvas=true;try{$('#artboard').innerHTML=svgMarkup(state.layer,state.settings,true);}finally{state.renderingCanvas=false;}updateMeta();folding.sync();}
function updateTransform(){const p=state.pan;$('#artboard').style.transform=`translate(${p.x}px,${p.y}px) scale(${state.zoom})`;if(!folding.active)$('#zoomLabel').textContent=Math.round(state.zoom*100)+'%';}
function zoomBy(factor){if(folding.active)return folding.zoom(factor);state.zoom=Math.min(4,Math.max(.3,state.zoom*factor));updateTransform();}
function download(){if(!state.layer||!$('#inputError').hidden)return;const content=svgMarkup(state.layer,state.settings,false);const blob=new Blob([content],{type:'image/svg+xml;charset=utf-8'}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;const thickness=Number(state.physical?.thickness??state.selected.thickness??2),thicknessTag=Math.abs(thickness-2)>1e-9?`-T${Number(thickness.toFixed(3))}`:'';a.download=`troquel-${state.selected.id}-${Object.values(state.dims).map(v=>Number(v.toFixed(3))).join('x')}${thicknessTag}mm.svg`;a.click();setTimeout(()=>URL.revokeObjectURL(url),1500);showToast(I18n.t("SVG descargado · Medidas en milímetros"));}
let toastTimer;function showToast(message){$('#toast').textContent=message;$('#toast').hidden=false;clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('#toast').hidden=true,2800);}
$$('[data-tab]').forEach(b=>b.addEventListener('click',()=>setTab(b.dataset.tab)));$('#editMeasures').addEventListener('click',()=>setTab('basic'));
$('#search').addEventListener('input',renderCatalog);$('#category').addEventListener('change',renderCatalog);$$('[data-filter]').forEach(b=>b.addEventListener('click',()=>{state.filter=b.dataset.filter;$$('[data-filter]').forEach(c=>c.classList.toggle('active',c===b));renderCatalog();}));
$('#clearSearch').addEventListener('click',()=>{$('#search').value='';$('#category').value='';state.filter='all';$$('[data-filter]').forEach(b=>b.classList.toggle('active',b.dataset.filter==='all'));renderCatalog();});
$$('[data-unit]').forEach(b=>b.addEventListener('click',()=>{state.unit=b.dataset.unit;$$('[data-unit]').forEach(c=>{c.classList.toggle('active',c===b);c.setAttribute('aria-pressed',c===b);});setError();renderFields();renderCanvas();}));
$('#dimensionForm').addEventListener('submit',e=>{e.preventDefault();commitInputs();});
$('#dimensionFields').addEventListener('keydown',e=>{const input=e.target.closest('input[type=range]');if(!input)return;const dir=e.key==='ArrowRight'||e.key==='ArrowUp'?1:e.key==='ArrowLeft'||e.key==='ArrowDown'?-1:0;if(!dir)return;e.preventDefault();const min=Number(input.min),max=Number(input.max),step=e.shiftKey?5:.5;input.value=Math.min(max,Math.max(min,input.valueAsNumber+dir*step));input.dispatchEvent(new Event('input',{bubbles:true}));});$('#reset').addEventListener('click',()=>{const m=state.selected;try{const proposed={...(m.initialDims||m.dims)},layer=generatePhysical(m,proposed);state.dims=proposed;state.layer=layer;setError();renderFields();renderCanvas();showToast(I18n.t("Medidas iniciales restablecidas"));}catch(error){setError(error.message);}});
for(const [id,key] of [['showBleed','bleed'],['showCuts','cuts'],['showFolds','folds'],['showDimensions','dimensions']])$('#'+id).addEventListener('change',e=>{state.settings[key]=e.target.checked;renderCanvas();});
const topDownload=$('#download'),secondaryDownload=$('#downloadSecondary');if(topDownload)topDownload.addEventListener('click',download);if(secondaryDownload)secondaryDownload.addEventListener('click',download);$('#zoomIn').addEventListener('click',()=>zoomBy(1.2));$('#zoomOut').addEventListener('click',()=>zoomBy(1/1.2));$('#fit').addEventListener('click',()=>{if(folding.active)return folding.fit();state.zoom=1;state.pan={x:0,y:0};updateTransform();});
const viewport=$('#viewport');viewport.addEventListener('wheel',e=>{if(e.target.closest('.dimension-control'))return;e.preventDefault();zoomBy(e.deltaY<0?1.08:1/1.08);},{passive:false});viewport.addEventListener('pointerdown',e=>{if(e.button!==0||e.target.closest('.dimension-control'))return;state.drag={x:e.clientX,y:e.clientY,pan:{...state.pan}};viewport.setPointerCapture(e.pointerId);viewport.classList.add('dragging');});viewport.addEventListener('pointermove',e=>{if(!state.drag)return;state.pan={x:state.drag.pan.x+e.clientX-state.drag.x,y:state.drag.pan.y+e.clientY-state.drag.y};updateTransform();});function stopDrag(){state.drag=null;viewport.classList.remove('dragging');}viewport.addEventListener('pointerup',stopDrag);viewport.addEventListener('pointercancel',stopDrag);
Promise.all(['modelos','materiales','capacidades-materiales'].map(name=>fetch(`assets/${name}.json?v=61`).then(r=>{if(!r.ok)throw Error(I18n.t("No se pudo cargar la biblioteca de materiales."));return r.json();}))).then(([models,catalog,capabilities])=>{state.materials=catalog.materials.map(m=>I18n.fields(m,['name','group']));state.models=models.map(m=>capabilities[m.id]?I18n.fields({...m,materialCapability:I18n.fields(capabilities[m.id],['blockedReason'])},['name']):null).filter(Boolean);let selected='150010';try{selected=localStorage.getItem('taller.selected')||selected;}catch{}selectModel(state.models.some(m=>m.id===selected)?selected:'150010');}).catch(error=>{$('#loading').textContent=error.message;$('#documentName').textContent=I18n.t("Biblioteca no disponible");});
$$('[data-size-mode]').forEach(b=>b.addEventListener('click',()=>{if(b.disabled)return;state.sizeMode=b.dataset.sizeMode;setError();renderFields();renderCanvas();}));
$('#materialSelect').addEventListener('change',e=>{const material=state.materials.find(m=>m.id===Number(e.target.value));commitPhysical({materialId:material.id,thickness:availableThicknesses(material).reduce((best,t)=>Math.abs(t-material.thickness)<Math.abs(best-material.thickness)?t:best)});});
$('#thicknessInput').addEventListener('change',e=>commitPhysical({...state.physical,thickness:Number(e.target.value)}));
for(const [id,delta] of [['thicknessMinus',-1],['thicknessPlus',1]])$('#'+id).addEventListener('click',()=>{const material=state.materials.find(m=>m.id===state.physical.materialId),values=availableThicknesses(material),index=values.findIndex(t=>Math.abs(t-state.physical.thickness)<1e-8),thickness=values[index+delta];if(thickness!=null)commitPhysical({...state.physical,thickness});});


$('#toggleDimensions').addEventListener('click',()=>{state.settings.dimensions=!state.settings.dimensions;$('#showDimensions').checked=state.settings.dimensions;renderCanvas();});
$('#toggleLayers').addEventListener('click',()=>{const open=$('#layerPanel').classList.toggle('floating');$('#toggleLayers').setAttribute('aria-expanded',open);});
document.addEventListener('keydown',e=>{if(e.key==='Escape'){$('#layerPanel').classList.remove('floating');$('#toggleLayers').setAttribute('aria-expanded','false');}});

$('#expandedRange').addEventListener('change',e=>{state.expanded=e.target.checked;const m=state.selected;m.bounds=state.expanded?m.expandedBounds:(m.referenceBounds||m.verifiedBounds);for(const [axis,b] of Object.entries(m.bounds))state.dims[axis]=Math.max(b[0],Math.min(b[1]??Infinity,state.dims[axis]));state.layer=generatePhysical(m,state.dims);setError();renderFields();renderCanvas();});

// Inline dimensions use the same generator, bounds and millimetre state as the sidebar.
function commitCanvasDimension(input){
  if(!input.isConnected||state.renderingCanvas||state.committingCanvas)return;if(input.value===input.defaultValue)return;state.committingCanvas=true;
  const raw=input.value.trim().replace(',','.'),value=Number(raw)*(state.unit==='in'?25.4:1);
  const axis=input.dataset.canvasAxis,bounds=fieldBounds(state.selected,state.dims,axis);let adjusted=value;for(const edge of bounds)if(edge!=null&&Math.abs(adjusted-edge)<.0002)adjusted=edge;const proposed={...state.dims,[axis]:adjusted-displayOffset(axis)};
  try{
    if(!raw||!Number.isFinite(value))throw Error(I18n.t("Introduce una medida válida."));
    const layer=generatePhysical(state.selected,proposed);
    state.dims=proposed;state.layer=layer;setError();renderFields();renderCanvas();
  }catch(error){input.setAttribute('aria-invalid','true');input.title=error.message;setError(error.message);}finally{state.committingCanvas=false;}
}
$('#artboard').addEventListener('focusin',e=>{if(e.target.matches('[data-canvas-axis]'))e.target.select();});
$('#artboard').addEventListener('focusout',e=>{if(e.target.matches('[data-canvas-axis]'))commitCanvasDimension(e.target);});
$('#artboard').addEventListener('keydown',e=>{
  const input=e.target;if(!input.matches('[data-canvas-axis]'))return;
  if(e.key==='Enter'){e.preventDefault();commitCanvasDimension(input);}
  if(e.key==='Escape'){e.preventDefault();setError();renderFields();renderCanvas();}
});

// Re-render translated values without changing dimensions, material, zoom or selection.
document.addEventListener('languagechange',()=>{
  if(!state.selected)return;
  const m=state.selected;
  $('#documentName').textContent=`${m.name} · ${m.id}`;
  for(const id of ['canvasModelName','infoName','basicModelName'])$('#'+id).textContent=m.name;
  $('#basicModelCode').textContent=`${I18n.t('MODELO')} ${m.id}`;
  $('#miniPreview').alt=`${m.name}${I18n.t(', imagen del modelo')}`;
  $('#editMeasures').innerHTML=`${I18n.t(m.engine?'Editar medidas':'Ver medidas originales')} ${icon('arrow')}`;
  setError();$('#toast').hidden=true;renderCatalog();renderFields();renderCanvas();
});
