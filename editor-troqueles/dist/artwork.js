// Local preview only. Keep the original raster for changes in aspect ratio.
function createArtwork(state, redraw, notify) {
  const area = $('.canvas-area'), input = $('#artFile'), fit = $('#artFit');
  const pick = $('#artPick'), remove = $('#artRemove'), name = $('#artName');
  let source, revision = 0, url, ratio;

  async function decode(file) {
    if (/\.png$/i.test(file.name)) return createImageBitmap(file);
    if (!/\.(pdf|ai)$/i.test(file.name)) throw Error();
    const pdf = await import('./vendor/pdfjs/build/pdf.min.mjs');
    const base = new URL('vendor/pdfjs/', document.baseURI).href;
    pdf.GlobalWorkerOptions.workerSrc = base + 'build/pdf.worker.min.mjs';
    const task = pdf.getDocument({
      data: await file.arrayBuffer(), wasmUrl: base + 'wasm/',
      standardFontDataUrl: base + 'standard_fonts/', isEvalSupported:false
    });
    try {
      const doc = await task.promise;
      const page = await doc.getPage(1);
      const {width,height} = page.getViewport({scale:1});
      const viewport = page.getViewport({scale:3072 / Math.max(width,height)});
      const canvas = document.createElement('canvas');
      canvas.width = Math.ceil(viewport.width);
      canvas.height = Math.ceil(viewport.height);
      await page.render({canvas,viewport}).promise;
      return canvas;
    } finally {
      await task.destroy();
    }
  }

  function clear() {
    source?.close?.();
    source = state.artwork = null;
    if (url) URL.revokeObjectURL(url);
    url = null;
    fit.hidden = remove.hidden = name.hidden = true;
    $('#artHint').hidden = false;
  }

  async function load(file) {
    if (!file || !state.layer) return;
    const ticket = ++revision;
    pick.disabled = true;
    try {
      const image = await decode(file);
      if (ticket !== revision) return image.close?.();
      clear();
      source = image;
      name.textContent = name.title = file.name;
      fit.hidden = remove.hidden = name.hidden = false;
      $('#artHint').hidden = true;
      redraw();
      if (/\.(pdf|ai)$/i.test(file.name)) notify(I18n.t('Vista previa de la primera página.'));
    } catch {
      if (ticket === revision) notify(I18n.t('Usa un PNG, PDF sin contraseña o AI guardado con compatibilidad PDF.'));
    } finally {
      if (ticket === revision) pick.disabled = false;
    }
  }

  pick.onclick = () => input.click();
  input.onchange = () => { load(input.files[0]); input.value = ''; };
  remove.onclick = () => { ++revision; pick.disabled = false; clear(); redraw(); };
  fit.onchange = () => { ratio = null; redraw(); };
  for (const event of ['dragenter','dragover','dragleave','drop']) {
    area.addEventListener(event, e => {
      if (!e.dataTransfer.types.includes('Files')) return;
      e.preventDefault();
      if (event === 'dragleave' && area.contains(e.relatedTarget)) return;
      area.classList.toggle('art-drop', event === 'dragenter' || event === 'dragover');
      if (event === 'drop') load(e.dataTransfer.files[0]);
    });
  }

  return function preview(layer) {
    if (!source) return '';
    const w = layer.totalX, h = layer.totalY;
    if (!state.artwork || ratio !== w/h) {
      ratio = w/h;
      const canvas = document.createElement('canvas');
      const scale = 3072 / Math.max(w,h);
      canvas.width = Math.max(1,Math.round(w*scale));
      canvas.height = Math.max(1,Math.round(h*scale));
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = 'white';
      ctx.fillRect(0,0,canvas.width,canvas.height);
      const sx = canvas.width/source.width, sy = canvas.height/source.height;
      const factor = fit.value === 'cover' ? Math.max(sx,sy) : Math.min(sx,sy);
      const width = fit.value === 'stretch' ? canvas.width : source.width*factor;
      const height = fit.value === 'stretch' ? canvas.height : source.height*factor;
      ctx.drawImage(source,(canvas.width-width)/2,(canvas.height-height)/2,width,height);
      state.artwork = canvas;
      if (url) URL.revokeObjectURL(url);
      url = null;
      canvas.toBlob(blob => {
        if (!blob || state.artwork !== canvas) return;
        url = URL.createObjectURL(blob);
        $('#artImage')?.setAttribute('href',url);
      });
    }
    const paths = layer.faces.map(face => '<path d="'+pathData(face.dlist)+'"/>').join('');
    const holes = (layer.holes||[]).map(hole => '<path fill="black" d="'+pathData(hole)+'"/>').join('');
    return '<defs><mask id="artMask" maskUnits="userSpaceOnUse" x="0" y="0" width="'+w+'" height="'+h+'"><g fill="white">'+paths+'</g>'+holes+'</mask></defs>'+
      '<image id="artImage" '+(url?'href="'+url+'"':'')+' width="'+w+'" height="'+h+'" preserveAspectRatio="none" mask="url(#artMask)" pointer-events="none"/>';
  };
}
