# Boxcraft

Aplicación web para explorar una biblioteca de cajas, editar sus dimensiones y descargar planos SVG con líneas de corte, pliegue, sangrado y cotas.

Incluye interfaz en español e inglés, selector de idioma con banderas y preferencia guardada en el navegador.

## Ejecutar localmente

No requiere instalar dependencias ni compilar. Desde la carpeta del proyecto:

```sh
python3 -m http.server 8000
```

Abrir http://localhost:8000/dist/ en el navegador. Es necesario servir los archivos por HTTP para cargar los catálogos JSON.

## Estructura

- `dist/`: aplicación completa lista para servir, incluyendo código JavaScript, estilos, traducciones, datos e imágenes.
- `tests/`: pruebas del motor geométrico, materiales e internacionalización.
- `INTERNACIONALIZACION.md`: instrucciones para mantener y ampliar las traducciones.
- `PARAMETRIZACION.md`: documentación de la parametrización de modelos.

## Pruebas

Requieren Node.js 18 o posterior:

```sh
node --test tests/*.test.cjs
```

## Publicar

Configurar `dist/` como directorio público del servidor de archivos estáticos. Se debe conservar su estructura completa.

GitHub Pages se publica mediante `.github/workflows/pages.yml` desde la raíz del repositorio: las fuentes están en `editor-troqueles/dist/` y la salida se envía a `gh-pages`. No copiar la aplicación a `docs/`, que contiene documentación.

Los catálogos de modelos y materiales incluyen restricciones de edición y compatibilidad. Comprobar el armado con una muestra antes de fabricar.

## Armado 3D

Desde la biblioteca, abre un modelo marcado **3D** y pulsa **Armado 3D**. Los modelos compatibles son el estuche 10001006, la caja de envío 200010, la autoarmable 150010 y la caja de fondo encajable 102010.

- Arrastra la caja o usa las flechas con el visor enfocado. Usa la rueda o los botones de zoom y **Ajustar al lienzo** para volver al encuadre inicial.
- Pulsa reproducir o mueve **Armado** para recorrer el plegado. **Apertura** lleva la caja al estado armado y abre las solapas superiores o la tapa.
- Usa **Medidas** para cambiar el tamaño y el material. La vista se calcula a partir del troquel activo. La descarga sigue siendo el SVG técnico con las capas elegidas.

La vista requiere WebGL 2. Si no está disponible, el plano 2D sigue funcionando. El color es ilustrativo. La animación muestra la secuencia de movimientos, sin simular deformaciones, rozamiento ni colisiones. Comprueba los encajes con una muestra física antes de fabricar.

El visor utiliza los módulos locales de Three.js 0.180.0 (licencia MIT en `dist/vendor/three/LICENSE`), cargados al abrir el modo 3D. Para actualizar la dependencia, sustituye `three.module.min.js` y `three.core.min.js` por los de la misma versión del paquete y conserva la licencia.
