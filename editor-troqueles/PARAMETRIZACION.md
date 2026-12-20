# Parametrización de los ocho modelos que tenían medidas fijas

## Estado actual de la parametrización (20/10/2026)

Solo se marca **verificado** un modelo cuyo motor reproduce exactamente las capturas de referencia y cuyos holdouts independientes pasan. El estado se deriva de `geometria/modelos/<código>/validacion-parametrica.json`; no se escribe a mano.

| Modelo | Estado | Evidencia | Falta para cerrar |
|---|---|---|---|
| 187000 | **Verificado digital** | 7 capturas; corte 0,00007 mm; caras 0,00003 mm | Validación física; bordes adicionales de `rt`/`y0` |
| 366010 | **Verificado digital** | 58 capturas; 0,000 mm fuera de `/bleeds`; regímenes A/B | Validación física; ampliar rango |
| 112047 | Experimental | 138 capturas densas | `M` y `K3` exactos; no linealidad 1D de W con muescas de redondeo en 48,2–48,6 y 54,4–54,6; falta fórmula cerrada |
| 12109002 | Experimental | 3 holdouts hasta 1,57 mm | Detección de escalones y puntos de quiebre |
| 112310 | Experimental | 2 holdouts hasta 2,50 mm | Fórmulas de `H1,HT,K1,K3,SP,MR` |
| 10001006 | **Verificado digital** | 321 capturas (314 en rango); 0,000 mm; reglas compiladas en `A/AR/C/CR/E/S/G/NX/NY` con regímenes por ancho | Validación física |
| 10002003 | **Verificado digital** | 78 capturas; 0,000 mm; L 70–120 y H 70–150; reglas compiladas en `A/AR/C/CR/G/L1/NX/NY` | Validación física |
| 180370 | Experimental | 3 holdouts hasta 0,54 mm | Fórmulas de arcos y `D1/L1/L2/W1` |
| 180320 | Experimental | 150 capturas; la mayoría de parámetros con fórmulas exactas | La geometría no es afín en esos parámetros en el barrido denso de L; falta el régimen no lineal |
| 15030101 | Experimental | 3,88 mm; `enabled=false` | Topología pequeña y regla exacta grande |
| 102010 | Experimental | 1,82 mm en ajuste afín de 80 cortes | Validación física de los fondos simple y doble |
| 188060 | Experimental | L 0,70 mm | Muesca exacta y W/H independientes |

En 10001006 se amplió el rango el 28/10/2026 a **L 30–100 / W 20–60** y el 09/11/2026 a **W 10,6–60**, para admitir cajas estrechas como 74 × 14 × 124 mm. Se añadieron 55 capturas (40 únicas nuevas) con sondas decimales en los bordes (`W = 10,6`, `14`, `20,5`, `29,5`, `30,5`; `L = 64,5`, `99,5`; `L + W = 125,25`). El motor local se recompiló con `geometria/modelos/10001006/compilar-reglas.py`.

En 10002003 se redujeron a **70 mm** la altura y la longitud mínimas el 13/11/2026. Las solapas interiores de hasta 28 mm dejan al menos 14 mm de holgura al plegarse (2 × 28 = 56 < 70). Se añadieron 29 capturas (8 con H 70–75 y 21 con L 70–99) y se corrigieron `A` (`ceil((W − 1)/2)`) y las fronteras de `AR` (35/43 mm para L < 100; 33/41 mm para L ≥ 100). También se corrigió la frontera de `G` a **L + W ≥ 125,25 mm** (antes 129), que desplazaba 3 mm el bloque derecho entre 126 y 129 mm.

La infraestructura de captura y ajuste está en `investigacion/parametrico/`. Las capturas nuevas se guardan por modelo y no sobrescriben las históricas.

Los ocho modelos ya tienen generadores locales. La selección, los campos de medidas, la conversión mm/in, las capas y el SVG usan la misma geometría generada. El material y el espesor siguen fijos.

| Modelo | Ejes nuevos | Método | Alcance |
|---|---|---|---|
| 150010 · Mailer | L/W/H | Reglas por coordenada obtenidas de variaciones de dimensiones | Dos muestras adicionales coinciden en los 1.297 campos numéricos; rango observado 315–330 / 202–212 / 62–66 mm |
| 112047 · Techo y cordón | L/W/H | Reglas por parámetros + tabla 1D de W | Experimental; parámetros exactos, pero la no linealidad de W no tiene fórmula cerrada y las tablas de 1/2 mm no alcanzan 0,1 mm |
| 12109002 · Pastel | L/W/H | Reglas empíricas por coordenada | Experimental; diferencia máxima 1,574 |
| 112310 · Asa y fondo | L/W/H | Reglas empíricas por coordenada | Experimental; diferencia máxima 2,5 |
| 10001006 · Solapas | L/W/H | Reglas compiladas en parámetros internos y regímenes por ancho | Verificado digital; 321 capturas, L 30–100 y W 10,6–60, error 0,000 mm |
| 10002003 · Colgar | L/W/H | Reglas compiladas en parámetros internos | Verificado digital; 78 capturas y error 0,000 mm; L 70–120, H 70–150 |
| 180370 · Papas fritas | L/W/H | Reglas empíricas por coordenada, conservando arcos | Experimental; diferencia máxima 0,536 |
| 180320 · Sándwich | L/W | Transformación por paneles y diagonales | Experimental; 150 capturas y fórmulas de la mayoría de parámetros, pero falta el régimen no lineal |

Las diferencias anteriores incluyen todos los campos numéricos del plano, no son una tolerancia física de fabricación. Los campos de coordenadas y longitudes están en mm. Los valores completos están en `validacion-parametrizacion.json`. No se presenta una comparación fallida como validación aprobada.

Los motores aún experimentales ofrecen adaptación de la geometría, pero no reproducen todos los ajustes automáticos y redondeos del servicio original. Se señalan en el catálogo y el panel de medidas. 187000, 366010, 10002003 y 10001006 ya están verificados digitalmente; el resto conserva rangos observados y advertencias. Se necesita una muestra física para confirmar el armado.


## Verificación local

`node comprobar-parametrizacion.cjs` comprueba:

- Identidad con la geometría original al introducir las medidas iniciales.
- Cambios en corte y pliegues al variar cada eje admitido.
- Conservación del número de caras y aberturas.
- Combinaciones de extremos de los modelos con rangos independientes y casos exactos de borde del material para FEFCO, con dimensiones finitas, extensión positiva y radios no negativos.
- Rechazo de medidas fuera del rango y valores no numéricos.

El resultado se guarda en `comprobacion-motores.json`. Estas comprobaciones no demuestran ausencia de intersecciones, ajuste de cierres, plegado 3D ni equivalencia completa con el sistema de referencia.

## Evidencia y limitaciones

Muestras originales en `../geometria/modelos/<código>/parametricas/`, con manifiestos de medidas, hashes y etapas. Evidencia REA:

- 150010: `ev_a18825c5a61e966696c553ba3647c52a8389a9bac182d10c9d2af4daad5a49bb`.
- 112047: `ev_cd90c934ef31fc36ebf2c28a9b1ea358996b3729433a3a73e679f52fc3f296a3`.
- 12109002: `ev_602b037b5204b8d18330691126ae1490b9ca509157ab98d0b3f27c281d6ec51d`.
- 112310: `ev_3d3f8c25ee3fcf3f0e6c3ce21115fc2c3d0e79b2ae3c7c53c6b47596e35185bd`.
- 10002003: `ev_da1553065cabada5c63e4a89bc115d334d059ff994b3da064b4b33ffde15041f`.
- 180370: `ev_9f15a6df8c23b64cf0650dd5bdfaa650770c22ebe822a4de8e305e2fccc72385`.

Las capturas anteriores devolvieron `cleanup_incomplete`: se conservaron las acciones completadas y las respuestas geométricas; el cierre correcto del navegador no quedó acreditado. Las variaciones de 10001006 y 180320 se capturaron después con Playwright; 10001006 quedó verificado y 180320 sigue pendiente de cerrar sus fórmulas.

`parametrizar-modelos.py` integra las reglas y los metadatos en el JSON autocontenido que utiliza el navegador. `preparar-datos.py` vuelve a aplicar esta integración cuando se regeneran los datos originales. El editor publicado utiliza únicamente sus datos locales.

## Ancho de material FEFCO 200010

El material es un pliego completo de **1.200 × 2.300 mm**. El ancho de 1.200 mm sigue siendo el límite duro de `totalX` en la orientación mostrada; la longitud de 2.300 mm limita la altura. La relación observada es `totalX = 44 + 2L + 2W` y `totalY = H + W + 2`. Con 434 × 144 × 278 mm el plano mide 1.200 × 424 mm y el editor calcula **5 cajas por pliego** (1 columna × 5 filas, sin giro). La yield usa **0 mm de sangría lateral** porque el plano ocupa exactamente los 1.200 mm del pliego; los planos comparten borde. La altura máxima para W=144 es 2.154 mm. Se mantienen mínimos L=30 y W=24 mm; los máximos de L/W se recalculan con la otra medida para no superar 1.200 mm. El generador rechaza cualquier plano que exceda el pliego y conserva la última geometría válida.

Las medidas iniciales del editor para este material son 434 × 144 × 278 mm; las medidas capturadas originales permanecen separadas para las reglas empíricas y las pruebas de identidad. El control de rango ampliado no se muestra para FEFCO, porque sus límites dependen del ancho del material. Los límites de fabricación y el rango de verificación empírica son conceptos separados.

## Pliego de la caja 102010

En cartón blanco de 0,5 mm, el editor conserva el ajuste afín para L < 2W. Desde L = 2W construye el fondo desde los pliegues. El encaje pasa de una a dos lengüetas cuando 5L ≥ 11W. Con 100 × 46 mm hay 80 comandos de corte y con 100 × 45 mm hay 92. La muestra de 139,7 × 60,6 × 161,1 mm mide 416,1 × 287,25 mm desplegada con solapa de 16 mm. El pliego admite giro y mide 1000 × 700 mm. El editor rechaza los bordes invertidos y los paneles de pegado insuficientes. La geometría es experimental y requiere prueba física.

## Límites adicionales de pliego

| Modelo | Mínimos L × W × H (mm) | Pliego (mm) |
|---|---|---|
| 150010 | 20 × 22 × 17,6 | 1.000 × 700 |
| 112047 | 30 × 30 × 30,6 | 1.000 × 700 |
| 12109002 | 30 × 30 × 30,6 | 1.000 × 700 |
| 112310 | 40 × 40 × 41 | 1.200 × 2.300 |
| 10001006 | 15 × 10,6 × 15,6 | 1.000 × 700 |
| 200010 | 30 × 24 × 20,6 | 1.200 × 2.300 |
| 187000 | 20 × 20 × 6,67 | 330 × 480 |
| 188060 | 20 × 20 × 20 (experimental) | no definido |

Se admite giro de 90°. Los límites de cada campo se recalculan con las otras medidas; el motor comprueba ambas dimensiones del plano antes de aceptar el cambio. Para 12109002, las dimensiones iniciales del editor son 200 × 140 × 120 mm: el plano resultante de 609,13 × 742,18 mm cabe girado. Su geometría capturada original permanece separada, ya que no cabe en el nuevo pliego. Estos límites de material sustituyen los rangos arbitrarios de exploración; no amplían la validación de la reconstrucción geométrica.

## Caja con ventana 15030101

Se retiró la transformación por zonas: deformaba pestañas, ranuras y radios y fallaba frente a las capturas originales. Se conserva la geometría exacta de cada material y espesor en 150 × 150 × 50 mm. Los mínimos solicitados (40 × 40 × 30 mm) quedan registrados como referencia; los ejes permanecen fijos hasta disponer de un generador fiel. No se considera validada la parametrización por comprobar únicamente medidas y conteos.

## Caja almohada 187000

Motor local `pillow187000`. Reconstruye corte, caras y pliegues con `x0 = H/2`, pestaña superior `y0 = 15` (18 mm para W ≥ 100), radio `R = (W²+H²)/(4H)` y muesca de cierre `rt = clamp(round((L+H)/25·2)/2, 6, 7,5)`. Extensión `totalX = L+H`, `totalY = 2W+y0`. Se validó contra 7 capturas del editor (error máximo 0,00007 mm en corte y 0,00003 mm en caras).

Rango editable: L 20–323,33 mm, W 20–231 mm, H 6,67–200 mm, con H < W y 3H ≤ L. Pliego 330 × 480 mm; el motor comprueba el ajuste y el editor calcula las cajas por pliego con sangría de 3 mm y giro. Queda **verificado digitalmente** con 7 capturas (ver `validacion-parametrica.json`). No se verificó una exportación DXF/PDF ni una muestra física; revisa el armado antes de fabricar.

## Caja con fondo encajable 102010

Motor afín local para las tres medidas, ajustado con seis capturas de la topología de **80 cortes**. Error máximo observado: **1,82 mm** en los campos numéricos; la geometría base se reproduce exactamente. Los campos L, W y H son editables.


## Caja hexagonal 188060

Motor de paneles L/W/H sobre la caja hexagonal de Pacdora: **100,6 × 40,6 × 181,6 mm** de base, cartón blanco de 0,5 mm, 19 caras, 26 pliegues y 28 cortes. `totalX = 135,5 + 2L`, `totalY = 2W + H`; los radios se conservan. Base exacta y L=110 validado con error máximo 0,7 mm. W=45 y H=190 se validaron con errores de 0,16 mm y 0,00 mm; L=110 tiene 0,70 mm. Queda experimental: el error máximo es 0,70 mm en L; faltan muestras independientes de W/H, la muesca exacta y validación física. La miniatura es el mockup oficial de Pacdora.

## Caja para tarta con ventana 15030101

Motor afín L/W/H experimental para la topología grande (129 cortes/18 pliegues). Se ajustó con seis muestras; la base es exacta y el error máximo es **3,88 mm** en `totalX`. Límites: L/W ≥ 100 mm y H ≥ 30 mm. Por debajo de L/W 100 cambia la topología a 113 cortes/16 pliegues, que no está reconstruida. Sin validación física.

## Caja rígida 366010

Motor `rigid366010` de cuatro capas (cartón gris y papel de fondo/tapa). Se capturaron 58 configuraciones en L 160–220 mm, W 80–140 mm, H 30–70 mm; el ajuste es afín por régimen (A: L < 200; B: L ≥ 200 con profundidad exterior variable). Error máximo **0,000 mm** fuera de `/bleeds`; el sangrado dibujado se recalcula a 3 mm del corte. Queda **verificado digitalmente**; la validación física y la ampliación de rango siguen pendientes. Uso y límites en `geometria/modelos/366010/README.md`.

## Caja para baraja 110060 (nueva adquisición)

Modelo `PlayingCardBox` de 13 caras, 12 pliegues y 66 cortes, con plano inicial de 101,8 × 236,15 mm para 61,6 × 20,6 × 91,6 mm. Se capturaron 101 respuestas (81 dentro del rango habilitado) y se compiló un motor con regímenes de anchura en 20, 21–29, 30 y ≥ 31 mm.

Rango habilitado: **L 30–120, W 20–50, H 30–200 mm**; 19 holdouts y error máximo **1,5 × 10⁻¹² mm**. Material fijado a cartón blanco de 0,5 mm. Se integró en `editor-troqueles` y se probó la generación en la interfaz hasta 120 × 50 × 200 mm. No se validó armado físico ni otros materiales.

## Caja con apertura trasera 102610 (nueva adquisición)

Modelo `PairBackopenForward` de 13 caras, 12 pliegues y 83 cortes, con plano inicial de 377,9 × 311,3 mm para 120,6 × 60,6 × 161,6 mm. Se capturaron 76 respuestas dentro del rango habilitado.

Rango habilitado: **L 60–200, W 20–100, H 50–250 mm**; error máximo **1,93 × 10⁻¹² mm** con regímenes de anchura en 20, 21–29, 30 y > 30 mm. Material fijado a cartón blanco de 0,5 mm. Se añadió soporte de curvas `Q` en el visor y el sangrado. Integrada en `editor-troqueles` y probada en la interfaz hasta 200 × 100 × 250 mm.

## Cotas y límites del editor

Las cotas grises muestran el ancho y el alto del corte sin sangrado en la unidad activa. Las cotas azules editables conservan el modo de medida seleccionado. En 10001006 el ancho de manufactura parte de 13,5 mm para dejar 13 mm útiles de pegado. El editor conserva el rango verificado de largo y altura. En 187000 se exige H < W y 3H ≤ L.

Para 150010 en cartulina 102 de 0,42 mm, N = redondear(0,4W) controla las alas y SW = redondear(0,2W) las ranuras. Con L = 100 y H = 40 mm el ancho de 50 mm invierte un tramo y se rechaza. A 51 mm el troquel mide 263 × 221,92 mm. El perfil experimental reconstruye corte, pliegues y sangrado. Las caras coloreadas solo existen en la captura original. Onda E de 1,5 mm conserva su propio motor.
