// Three.js r180, distributed locally under vendor/three/LICENSE.
import * as T from './vendor/three/three.module.min.js';

const vector = point => new T.Vector3(...point);

// Use three widely spaced vertices as a rigid frame. Triangulation and edge
// extrusion only run when the dieline changes, never while dragging the camera.
function panelFrame(points, a, b) {
  const origin = vector(points[0]);
  const axis = vector(points[a]).sub(origin).normalize();
  const normal = axis.clone().cross(vector(points[b]).sub(origin)).normalize();
  const up = normal.clone().cross(axis);
  return new T.Matrix4().makeBasis(axis, up, normal).setPosition(origin);
}

// Curved stock cannot be moved by a rigid frame. Keep one indexed mesh
// per surface and update the vertex buffer as the sheet bends.
function makeCurvedPanel(face, material, outline) {
  const geometry = new T.BufferGeometry();
  const position = new T.BufferAttribute(new Float32Array(3 * face.points.length), 3);
  position.setUsage(T.DynamicDrawUsage);
  geometry.setAttribute('position', position);
  geometry.setIndex(face.triangles);
  const mesh = new T.Mesh(geometry, material);
  if (outline && face.border) {
    const edge = new T.BufferGeometry();
    edge.setAttribute('position', position);
    edge.setIndex(face.border);
    const line = new T.LineLoop(edge, outline);
    line.frustumCulled = false;
    mesh.add(line);
  }
  mesh.name = face.name;
  mesh.castShadow = mesh.receiveShadow = true;
  function update(points) {
    points.forEach(([x,y,z], i) => position.setXYZ(i,x,y,z));
    position.needsUpdate = true;
    geometry.computeVertexNormals();
    geometry.computeBoundingSphere();
  }
  update(face.points);
  return {mesh, update};
}

function planarFrame(points) {
  const origin = vector(points[0]);
  const offsets = points.map(p => vector(p).sub(origin));
  const largest = score => offsets.reduce((best, v, i) => score(v) > score(offsets[best]) ? i : best, 0);
  const a = largest(v => v.lengthSq());
  const b = largest(v => v.clone().cross(offsets[a]).lengthSq());
  const inverse = panelFrame(points, a, b).invert();
  const flatten = ring => ring.map(p => {
    const v = vector(p).applyMatrix4(inverse);
    return new T.Vector2(v.x, v.y);
  });
  return {a,b,flatten};
}

export function makePanel(face, thickness, materials, outline, flatFace) {
  // Articulated sheets share their outline vertices at the flex lines.
  // Triangulate each planar region separately, even on a mid-fold first draw.
  if (face.panels) {
    const triangles = face.panels.flatMap((ids,i) => {
      const coords = ids.map(i=>face.points[i]);
      const {flatten} = planarFrame(coords);
      const holes = i===0 ? face.holes.map(flatten) : [];
      const first = face.points.length - holes.reduce((sum,h)=>sum+h.length,0);
      return T.ShapeUtils.triangulateShape(flatten(coords), holes).flat()
        .map(j=>j<ids.length ? ids[j] : first+j-ids.length);
    });
    return makeCurvedPanel({...face,triangles}, materials[0], outline);
  }
  if (face.triangles) return makeCurvedPanel(face, materials[0], outline);
  const {points} = face;
  const {a,b,flatten} = planarFrame(points);
  const shape = new T.Shape(flatten(points));
  shape.holes = (face.holes || []).map(ring => new T.Path(flatten(ring)));
  const mesh = new T.Mesh(new T.ExtrudeGeometry(shape, {
    depth:thickness, bevelEnabled:false
  }).translate(0, 0, -thickness / 2), materials);
  // The initial pose can be folded. Use the flat sheet to identify the
  // inner cap once, independently of the winding of each panel contour.
  if (flatFace) {
    const origin = vector(flatFace.points[0]);
    const normal = vector(flatFace.points[a]).sub(origin)
      .cross(vector(flatFace.points[b]).sub(origin));
    const inside = normal.y + normal.z > 0 ? 1 : -1;
    const geometry = mesh.geometry;
    const {position} = geometry.attributes;
    const caps = geometry.groups[0];
    // ExtrudeGeometry emits contiguous bottom and top cap triangles.
    const half = caps.count / 2;
    caps.count = half;
    if (position.getZ(caps.start) * inside > 0) caps.materialIndex = 2;
    geometry.addGroup(caps.start + half, half, caps.materialIndex === 2 ? 0 : 2);
  }
  // Outlines keep coplanar flaps and the flat crease pattern readable.
  if (outline) {
    const edges = new T.EdgesGeometry(mesh.geometry, 35);
    mesh.add(new T.LineSegments(edges, outline));
  }
  mesh.name = face.name;
  mesh.castShadow = mesh.receiveShadow = true;
  mesh.matrixAutoUpdate = false;
  return {mesh, a, b};
}

// Recover sheet coordinates from the zero pose, including interpolated
// vertices on flexible panels. Rigid mesh vertices use the panel's local frame.
export function mapArtwork(panel, flat, layer, offset) {
  const {mesh, a, b, update} = panel;
  const geometry = mesh.geometry;
  const pos = geometry.attributes.position;
  const frame = update ? null : panelFrame(flat.points, a, b);
  const uv = new T.BufferAttribute(new Float32Array(pos.count * 2), 2);
  const point = new T.Vector3();
  for (let i = 0; i < pos.count; i++) {
    if (update) point.fromArray(flat.points[i]);
    else point.set(pos.getX(i), pos.getY(i), 0).applyMatrix4(frame);
    const x = point.x + offset.x;
    const y = offset.horizontal ? point.z : offset.y - point.y;
    uv.setXY(i, x / layer.totalX, 1 - y / layer.totalY);
  }
  geometry.setAttribute('uv', uv);
}

export function sheetOffset(flat, layer) {
  const horizontal = flat.every(face => face.points.every(p => Math.abs(p[1]) < 1e-5));
  if (horizontal) return {horizontal, x:0};
  const [x,y] = BoxFold.pathPoints(layer.faces[0].dlist)[0];
  const origin = flat[0].points[0];
  return {horizontal, x:x-origin[0], y:y+origin[1]};
}

export function createViewer(canvas) {
  const renderer = new T.WebGLRenderer({canvas, antialias:true, alpha:true});
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.VSMShadowMap;
  const scene = new T.Scene();
  const camera = new T.OrthographicCamera(-1, 1, 1, -1, .01, 20);
  const box = new T.Group();
  const key = new T.DirectionalLight(0xfffaf4, 2.25);
  key.position.set(-1.8, 7, 3);
  key.shadow.radius = 6;
  key.shadow.blurSamples = 8;
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  key.shadow.normalBias = .002;
  key.shadow.bias = -.00015;
  Object.assign(key.shadow.camera, {left:-1.6,right:1.6,top:1.6,bottom:-1.6,near:4,far:12});
  key.shadow.camera.updateProjectionMatrix();
  const floor = new T.Mesh(new T.PlaneGeometry(10, 10), new T.ShadowMaterial({opacity:.11}));
  floor.rotation.x = -Math.PI/2;
  floor.receiveShadow = true;
  scene.add(box, key, floor, new T.HemisphereLight(0xf5f8ff, 0xfff9f2, 1.65));
  const materials = [new T.MeshLambertMaterial(), new T.MeshLambertMaterial(), new T.MeshLambertMaterial({color:0xc6a47b})];
  const curvedMaterial = new T.MeshLambertMaterial({side:T.DoubleSide});
  const boardMaterials = [new T.MeshLambertMaterial({color:0xc8c3b8}), materials[1]];
  // A single curved mesh can expose both sides. Print only where the UV
  // axes read frontwards on screen, regardless of triangle winding.
  for (const surface of [materials[0], curvedMaterial, boardMaterials[0]]) {
    surface.onBeforeCompile = shader => {
      shader.fragmentShader = shader.fragmentShader.replace('#include <map_fragment>', `
        #ifdef USE_MAP
          vec2 dx = dFdx(vMapUv), dy = dFdy(vMapUv);
          vec4 ink = texture2D(map, vMapUv);
          bool printed = dx.x * dy.y > dx.y * dy.x;
          // Measure the incident light on neutral white, independent of stock.
          if (printed) diffuseColor.rgb = vec3(1.0);
        #endif
      `).replace('#include <opaque_fragment>', `
        #ifdef USE_MAP
          if (printed) {
            // Preserve hue and limit shading to 14% in linear RGB.
            float light = dot(outgoingLight, vec3(0.2126, 0.7152, 0.0722));
            float shade = mix(0.86, 1.0, smoothstep(0.45, 0.95, light));
            outgoingLight = ink.rgb * shade;
          }
        #endif
        #include <opaque_fragment>
      `);
    };
  }
  const outline = new T.LineBasicMaterial({color:0x4d3823, transparent:true, opacity:.28, depthWrite:false});
  for (const material of materials) {
    material.polygonOffset = true;
    material.polygonOffsetFactor = 1;
    material.polygonOffsetUnits = 1;
  }
  let panels = [], artwork, layer, lastProgress, lastLid, width, height;
  const bounds = new T.Box3();
  function assemble(state, progress, lid) {
    const faces = BoxFold.build(state.selected.id, state.layer, state.dims, progress, lid);
    if (layer !== state.layer || artwork !== state.artwork) {
      if (artwork !== state.artwork) {
        materials[0].map?.dispose();
        artwork = state.artwork;
        const texture = artwork ? new T.CanvasTexture(artwork) : null;
        if (texture) {
          texture.colorSpace = T.SRGBColorSpace;
          texture.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
        }
        for (const surface of [materials[0], curvedMaterial, boardMaterials[0]]) {
          surface.map = texture;
          surface.needsUpdate = true;
        }
      }
      const material = state.materials.find(m => m.id === state.physical.materialId);
      const kraft = /kraft|corrugad|corrugat|onda|flute/i.test(material?.group + ' ' + material?.name);
      const original = state.physical.materialId === state.selected.materialCapability.originalMaterialId;
      const id = state.selected.id;
      const lined = original && ['150010','102010','110060','102610'].includes(id);
      const flat = lined || artwork ? BoxFold.build(id, state.layer, state.dims, 0, 0) : null;
      const offset = artwork && sheetOffset(flat, state.layer);
      const whiteCover = original && (id === '150010' || id === '12109002');
      materials[0].color.set(kraft && !whiteCover ? 0xc69b6b : 0xf8f7f5);
      materials[1].color.set(kraft ? 0x886345 : 0xbab3a7);
      curvedMaterial.color.copy(materials[0].color);
      box.clear();
      for (const {mesh} of panels) mesh.traverse(object => object.geometry.dispose());
      panels = faces.map((face,i) => {
        const stock = face.triangles || face.panels ? [curvedMaterial] : face.board ? boardMaterials : materials;
        const panel = makePanel(face, face.thickness ?? state.physical.thickness, stock, outline, lined ? flat[i] : null);
        if (artwork) mapArtwork(panel, flat[i], state.layer, offset);
        return panel;
      });
      for (const {mesh} of panels) box.add(mesh);
      layer = state.layer;
    }
    bounds.makeEmpty();
    faces.forEach(({points,renderOffset}, i) => {
      const {mesh, a, b, update} = panels[i];
      if (update) {
        update(points);
        if (renderOffset) mesh.position.fromArray(renderOffset);
      }
      else {
        mesh.matrix.copy(panelFrame(points, a, b));
        if (renderOffset) mesh.matrix.setPosition(vector(points[0]).add(vector(renderOffset)));
        mesh.matrixWorldNeedsUpdate = true;
      }
      for (const point of points) bounds.expandByPoint(vector(point));
    });
    const scale = 2 / bounds.getSize(new T.Vector3()).length();
    // Most folding rigs were authored looking at the inside of the sheet.
    // Reflect the whole assembly so outside print reads correctly across seams.
    box.scale.setScalar(scale);
    if (artwork && state.selected.id !== '187000') box.scale.x *= -1;
    box.position.copy(bounds.getCenter(new T.Vector3())).multiply(box.scale).negate();
    floor.position.y = (bounds.min.y - state.physical.thickness) * scale + box.position.y;
    lastProgress = progress;
    lastLid = lid;
  }
  function draw(state, progress, lid, yaw, pitch, zoom) {
    if (!canvas.clientWidth || !canvas.clientHeight) return;
    if (layer !== state.layer || artwork !== state.artwork || progress !== lastProgress || lid !== lastLid) assemble(state, progress, lid);
    if (width !== canvas.clientWidth || height !== canvas.clientHeight) {
      width = canvas.clientWidth;
      height = canvas.clientHeight;
      renderer.setSize(width, height, false);
    }
    const aspect = width / height;
    const half = 1.12 / (zoom * Math.min(1, aspect));
    Object.assign(camera, {left:-half*aspect, right:half*aspect, top:half, bottom:-half});
    camera.updateProjectionMatrix();
    camera.position.setFromSphericalCoords(5, Math.PI/2 - pitch, yaw);
    camera.lookAt(0, 0, 0);
    floor.visible = pitch > 0;
    renderer.render(scene, camera);
  }
  return {draw};
}
