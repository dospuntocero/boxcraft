[Español](README.md) · English

# Boxcraft

Web application for browsing a box library, editing dimensions, and downloading SVG blanks with cutting, folding, bleed, and dimension lines.

Includes Spanish and English interfaces, a language selector with flags, and a preference saved in the browser.

## Run locally

No dependency installation or build is required. From the project directory:

```sh
python3 -m http.server 8000
```

Open http://localhost:8000/dist/ in your browser. Files must be served over HTTP to load JSON catalogs.

## Structure

- `dist/`: complete application ready to serve, including JavaScript, styles, translations, data, and images.
- `tests/`: geometric engine, materials, and internationalization tests.
- `INTERNACIONALIZACION.md`: instructions for maintaining and extending translations; [English version](INTERNACIONALIZACION.en.md).
- `PARAMETRIZACION.md`: model parameterization documentation; [English version](PARAMETRIZACION.en.md).

## Tests

Require Node.js 18 or later:

```sh
node --test tests/*.test.cjs
```

## Publishing

Configure `dist/` as the static file server's public directory. Preserve its full structure.

For manual publication with GitHub Pages, copy the contents of `dist/` into the repository's `docs/` directory and select the `main` branch and `/docs` folder in Settings → Pages. The application uses relative paths and can run under the repository name.

Model and material catalogs include editing and compatibility restrictions. Check assembly with a sample before manufacturing.

## 3D assembly

Choose a model marked **3D** and select **3D assembly**. Supported structures are 10001006 (tuck carton), 200010 (shipping box), 150010 (mailer) and 102010 (snap-lock bottom).

- Drag or use the arrow keys with the viewer focused to rotate. Zoom using the wheel or toolbar. **Fit to canvas** resets the view.
- Play the animation or use **Assembly** to scrub through the folds. **Opening** assembles the box and opens its top flaps or lid.
- Change dimensions or material to rebuild the preview. Downloading still exports the technical SVG with the selected layers.

The preview requires WebGL 2. The 2D editor remains available without it. Colors are illustrative. The animation does not simulate deformation, friction or collisions. Check physical fit with a sample before production.

The viewer loads Three.js 0.180.0 locally on demand (MIT license in `dist/vendor/three/LICENSE`). When upgrading, replace both `three.module.min.js` and `three.core.min.js` from the same package release and retain its license.
