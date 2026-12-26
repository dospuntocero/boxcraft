function createFoldControls(state, notify) {
  const get = id => document.getElementById(id);
  const area = document.querySelector('.canvas-area');
  const canvas = get('foldScene');
  const play = get('foldPlay');
  const progress = get('foldProgress');
  const lid = get('lidProgress');
  const supports = BoxFold.supports;
  let active = false, model, viewer, loading, frame, start, drag;
  let zoom = 1, yaw, pitch;

  function draw() {
    if (!active || !viewer) return;
    try {
      viewer.draw(state, +progress.value / 100, +lid.value / 100, yaw, pitch, zoom);
    } catch (error) {
      fail(error, true);
    }
  }
  function fail(error, geometry = false) {
    console.error(error);
    setMode(false);
    notify(geometry ? I18n.t('Vista 3D no disponible para estas medidas.') : I18n.t('No se pudo mostrar la vista 3D. Revisa que WebGL 2 esté disponible.'));
  }
  function setZoom(next) {
    zoom = Math.max(.3, Math.min(4, next));
    get('zoomLabel').textContent = Math.round(100 * zoom) + '%';
    draw();
  }
  // Camera azimuth, elevation and initial opening match the catalog poses.
  const views = {
    '220041': [.51,.28,0], '200010': [.37,.16,31], '102010': [.32,.22,100], '150010': [.42,.26,100],
    '112047': [.56,.28,0], '12109002': [.47,.31,0], '112310': [.32,.24,0],
    '10001006': [.51,.22,100], '10002003': [.22,.16,0],
    '180370': [.52,.26,0], '180320': [2.16,.47,0], '15030101': [.42,.29,62],
    '187000': [.18,1.12,0], '188060': [2.25,.72,0], '366010': [.53,.45,91],
    '110060': [.33,.24,100], '102610': [Math.PI+.45,.26,100]
  };
  function resetCamera() {
    [yaw,pitch] = views[model] || [.62,.47];
    zoom = 1;
  }
  function fit() {
    resetCamera();
    setZoom(1);
  }
  function stop() {
    cancelAnimationFrame(frame);
    frame = null;
    play.setAttribute('aria-pressed', 'false');
    play.setAttribute('aria-label', I18n.t('Reproducir armado'));
  }
  function update() {
    for (const input of [progress, lid]) input.nextElementSibling.value = input.value + '%';
    draw();
  }
  function advance(time) {
    start ??= time - progress.value * 35;
    progress.value = Math.min(100, (time - start) / 35);
    update();
    if (active && +progress.value < 100) frame = requestAnimationFrame(advance);
    else stop();
  }
  play.onclick = () => {
    if (frame) return stop();
    if (+progress.value === 100) {
      progress.value = 0;
      lid.value = 0;
    }
    start = null;
    play.setAttribute('aria-pressed', 'true');
    play.setAttribute('aria-label', I18n.t('Pausar armado'));
    frame = requestAnimationFrame(advance);
  };
  progress.oninput = () => { stop(); lid.value = 0; update(); };
  lid.oninput = () => { stop(); progress.value = 100; update(); };

  async function setMode(next) {
    stop();
    active = next && supports(model);
    area.classList.toggle('is-folded', active);
    get('flatView').setAttribute('aria-pressed', String(!active));
    get('foldView').setAttribute('aria-pressed', String(active));
    get('viewport').hidden = active;
    get('foldStage').hidden = !active;
    get('foldBar').hidden = !active;
    document.querySelector('.rail-bottom span:last-child').textContent = active ? '3D' : '2D';
    get('layerPanel').classList.remove('floating');
    get('toggleLayers').setAttribute('aria-expanded', 'false');
    if (!active) {
      get('zoomLabel').textContent = Math.round(state.zoom * 100) + '%';
      return;
    }
    if (!viewer) {
      try {
        loading ??= import('./fold-view.js?v=20261226-2').then(module => module.createViewer(canvas));
        viewer = await loading;
        get('foldLoading').hidden = true;
      } catch (error) {
        loading = null;
        if (active) fail(error);
        return;
      }
    }
    if (active) setZoom(zoom);
  }
  get('flatView').onclick = () => setMode(false);
  get('foldView').onclick = () => setMode(true);
  function checkFit() {
    const warning = get('foldFit');
    const {dims,layer,selected} = state;
    let note = '';
    if (model === '220041') {
      note = I18n.t('Vista 3D ilustrativa. El plegado del fondo requiere una muestra física.');
    } else if (model === '188060' && dims.W > 2 * layer.faces.find(f=>f.name==='BR').w + 1e-9) {
      note = I18n.t('Las solapas no cierran en plano. Reduce la anchura a 60 mm o menos.');
    } else if (model === '12109002' && BoxFoldFoodFit(layer).limit < 1) {
      note = I18n.t('El asa no encaja con estas medidas. Ajusta la longitud o la altura.');
    } else if (model === '180320') {
      // Unequal scaling of the angled lid changes its span across the base.
      const closed = BoxFold.build(model,layer,dims,1,0);
      const edge = name => closed.find(f=>f.name===name).points[0][2];
      if (Math.abs(edge('L')-edge('B')-dims.W) > layer.thickness) {
        const width = Math.round(100*dims.L*selected.dims.W/selected.dims.L)/100;
        note = I18n.t('La tapa no coincide con la base. Prueba una anchura de {width} mm.',{width});
      }
    }
    warning.hidden = !note;
    warning.textContent = note;
  }
  function sync() {
    const id = state.selected.id;
    if (model !== id) {
      model = id;
      get('foldBar').hidden = !active;
      lid.closest('label').hidden = id === '180370' || id === 'funda' || id === '220041';
      stop();
      get('viewModes').hidden = !supports(id);
      area.querySelector('.mode-badge').hidden = supports(id);
      progress.value = 100;
      lid.value = views[id]?.[2] ?? 0;
      if (!supports(id)) setMode(false);
      if (active) fit();
      else resetCamera();
    }
    checkFit();
    update();
  }
  function rotate(dx, dy) {
    yaw -= dx;
    pitch = Math.max(-1.55, Math.min(1.55, pitch + dy));
    draw();
  }
  canvas.onpointerdown = e => {
    if (e.button || drag) return;
    canvas.setPointerCapture(e.pointerId);
    drag = e;
  };
  canvas.onpointermove = e => {
    if (drag?.pointerId !== e.pointerId) return;
    rotate((e.clientX - drag.clientX) * .01, (e.clientY - drag.clientY) * .01);
    drag = e;
  };
  canvas.onlostpointercapture = () => { drag = null; };
  canvas.onkeydown = e => {
    const move = {ArrowRight:[.15,0], ArrowLeft:[-.15,0], ArrowUp:[0,.15], ArrowDown:[0,-.15]}[e.key];
    if (move) { e.preventDefault(); rotate(...move); }
  };
  canvas.addEventListener('wheel', e => {
    if (matchMedia('(max-width: 760px)').matches) return;
    e.preventDefault();
    setZoom(zoom * Math.exp(-Math.max(-120, Math.min(120, e.deltaY)) * .0015));
  }, {passive:false});
  new ResizeObserver(draw).observe(canvas);
  document.addEventListener('languagechange', () => { stop(); if (model) checkFit(); });
  return {sync, fit, get active() { return active; }, zoom: factor => setZoom(zoom * factor)};
}
