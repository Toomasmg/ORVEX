# Arquitectura

ORVEX es una **aplicación de escritorio** (Tauri). Un núcleo en Rust crea la ventana y da acceso al sistema (diálogo de guardado, archivos); la interfaz y el motor de distribución son JavaScript nativo (módulos ES), sin dependencias ni paso de build para el código de la app.

```
src-tauri/               Cáscara de escritorio (Rust). Casi sin lógica de negocio.
├─ src/main.rs           Arranca la ventana y registra los plugins de diálogo y archivos.
├─ tauri.conf.json       Ventana, seguridad (CSP), instalador.
├─ capabilities/         Permisos mínimos: elegir dónde guardar y escribir ese archivo.
└─ icons/                Íconos de la app (generados desde app-icon.svg).

app/                     La aplicación (se empaqueta dentro del .exe).
├─ catalog.js            Datos: muebles, ambientes (USES) y estilos. Sin lógica.
├─ config.js             Validación de todo lo que viene de afuera.
├─ storage.js            Persistencia local. Nunca lanza errores.
├─ platform.js           Lo que cambia entre escritorio y navegador (guardar archivos).
├─ state.js              Estado de la sesión + bus de eventos mínimo.
├─ engine/               Motor puro: no toca el DOM, corre igual en Node.
│  ├─ geometry.js        Rectángulos, forma del ambiente (vacíos), tramos de pared, ubicar un mueble.
│  ├─ constraints.js     Reglas duras (descartan) y blandas (puntúan).
│  ├─ solver.js          Estado de una corrida y operaciones de búsqueda.
│  ├─ programs/          Un archivo por ambiente + registro (index.js).
│  ├─ analysis.js        Ocupación y circulación desde la puerta.
│  ├─ editing.js         Reposicionar, detectar problemas, buscar lugar.
│  └─ index.js           API pública: generate, evaluateLayout, findSpot…
├─ render/               Del layout a SVG autónomo (también se exporta). iso.js = vista 3D isométrica.
├─ budget.js             Presupuesto y lista de compras (puro). Los precios los carga la persona.
├─ export/               Dibujo técnico neutro (drawing.js) y sus formatos: DXF R12 y PDF a escala.
├─ intent.js             Pedido en texto → configuración del formulario (reglas locales).
├─ ui/                   Interfaz: un módulo por responsabilidad.
└─ app.js                Raíz: conecta módulos, sin lógica propia.
```

## Reglas
- `engine/` y `render/` no conocen el DOM. `ui/` es la única capa que lo toca.
- Dependencias: `ui → engine/render → catalog`. Nunca al revés.
- Los módulos de `ui/` se avisan por eventos (`state.js`), no se importan en círculo.
- Lo propio del escritorio vive solo en `platform.js`; el resto no pregunta dónde corre.
- Todo dato externo pasa por `config.js` antes de usarse; el texto se inserta como texto, no como HTML.
- Seguridad de la ventana: CSP estricta y permisos mínimos (solo guardar el archivo que la persona elige).

## Por qué Tauri y qué pasa con Rust
- **Un solo código:** la interfaz y el motor ya hechos se reutilizan sin migrar.
- **Ejecutable liviano:** usa el WebView2 de Windows, sin empaquetar un navegador entero.
- **Crecimiento sin reescribir:** si el motor se vuelve pesado (casas completas, 3D, exportar DXF/IFC), se mueve a un crate de Rust detrás de la misma API (`engine/index.js`) y la interfaz no cambia.

## Forma del ambiente
Un ambiente es un rectángulo (`room.w × room.l`) menos **vacíos**. Hay dos tipos: el recorte de esquina de una L
(`room.notch = { corner, w, l }`) y las columnas o partes salientes (`room.columns = [{ x, y, w, l }]`, hasta 6, en cm desde la esquina de arriba a la izquierda). Ambos salen de `roomVoids()`.

- `wallSegments(room)` devuelve todos los tramos rectos del borde, incluidos los del recorte: contra cualquiera de ellos se apoya un mueble.
- `inside()`, `analyze()` y el dibujo del plano ya descuentan los vacíos.
- Las puertas y ventanas van solo sobre las 4 paredes exteriores y no pueden caer sobre un vacío (lo valida el motor y el formulario).
- Cada ambiente trae en `catalog.js` sus medidas y aberturas típicas (`defaults`).

## Cómo agregar un ambiente nuevo (ej. el lavadero se hizo así)
1. Muebles nuevos en `catalog.js` (`PIECES`) y la entrada en `USES` (opciones, extras, ocupación ideal, `defaults`).
2. Un archivo `engine/programs/lavadero.js` con `programLavadero(cfg, S)`: ubica los muebles con `S.put` y `S.wallCands`.
3. Registrarlo en `engine/programs/index.js`.
4. Si tiene una medida propia (como el triángulo de la cocina), sumarla en `layoutMetrics` (`engine/analysis.js`).
5. Un test en `test/` que verifique sus restricciones. Los tests aleatorios ya lo incluyen solos.

## Tests
`npm test` corre el motor sobre 300 ambientes aleatorios (nada superpuesto, nada fuera del ambiente, puertas libres) y las reglas de edición y validación.

## Pendiente
- Firmar el instalador (certificado de firma de código) antes de distribuirlo, para evitar el aviso de SmartScreen.
- Actualizaciones automáticas (plugin updater) y mac/Linux si se decide ampliar.

## Dominios y crecimiento

Cada dominio vive en su propia carpeta y se comunica por datos puros (entra un objeto, sale otro), sin tocar el DOM:

- `app/house/` — plano de casa: `model.js` (muros, aberturas, niveles; formato `orvex-house` v1), `rooms.js` (detección de ambientes), `render.js` (plano 2D en SVG), `iso.js` (3D), `export.js` (dibujo para PDF/DXF) y `ui/` (estado, lienzo, panel).
- `app/render/boxes.js` — núcleo 3D compartido entre ambiente y casa.
- Próximos dominios (instalaciones eléctricas/sanitarias) irán en `app/installations/`, como capas sobre el plano de la casa.

Reglas: los formatos de archivo llevan versión y se sanean al leerlos; la UI no calcula geometría; los datos externos pasan siempre por `sanitize*`.

### Instalaciones (capas sobre la casa)

`app/installations/electric/` agrega la capa eléctrica a cada nivel (`level.electric`) registrándose con `registerLevelExtension`, así el núcleo de la casa no la conoce. Contiene: `model.js` (puntos y circuitos automáticos), `route.js` (recorrido sugerido de la canalización, en tramos rectos), `compute.js` (cómputo de puntos, canalización y cable), `check.js` (revisión: grado de electrificación por superficie y circuitos mínimos según AEA 90364-7-771/770, una boca de luz cada 18 m² en estar/comedor; el resto son criterios de ORVEX), `render.js` y `export.js` (capas ELEC_PUNTOS y ELEC_CANALIZACION del PDF/DXF).

Las cifras de la reglamentación hay que confirmarlas contra el texto oficial vigente de la AEA antes de venderlas como norma. Lo sanitario seguirá el mismo molde en `app/installations/sanitary/`.

`app/installations/sanitary/` sigue el mismo molde (`level.sanitary`): artefactos con las redes que tocan, recorrido por red (agua fría desde la entrada, caliente desde el calefón, cloaca hacia la cámara), cómputo de caños por diámetro y revisión de lo que falta en baño, cocina y lavadero. Sus diámetros y la pendiente de 1:60 (ex-OSN, 110 mm) son criterios de ORVEX a verificar con el reglamento de la prestadora local. `app/installations/registry.js` es el único lugar que el editor conoce: para sumar una capa nueva se registra ahí.

### Editor de casas (aspecto de programa de planos)

`app/house/ui/`: `store.js` (estado: casa, nivel, herramienta, selección múltiple, capas visibles/bloqueadas, historial), `canvas.js` (ratón y teclado), `toolbar.js` (herramientas con ícono y panel de capas, generados desde el registro), `panel.js` (propiedades, ambientes, revisión), `menu.js` (clic derecho) e `index.js` (archivos, 3D, exportación). Las operaciones de edición viven en `app/house/edit.js`, sin DOM y con tests: mover (estirando los muros vecinos), duplicar, borrar y elegir por recuadro. Atajos: V elegir, H mano, Espacio+arrastrar mueve la vista, Ctrl+A/C/V/D, Supr, flechas (Shift = 1 m), R girar, G imán, 0 ver todo, Alt apaga el imán.

Las pruebas con la aplicación real se hacen con una variante de `tauri build` que abre el puerto de depuración (`additionalBrowserArgs` en un `--config` aparte); el `.exe` normal no lo tiene.

### Replanteo, cómputo general y 3D libre

- `house/layout.js`: ejes (letras en vertical, números en horizontal) y posición de cada abertura respecto del eje más cercano. `house/export.js` con `mode: 'replanteo'` dibuja ejes con burbujas, cotas acumuladas desde el primer eje y el cuadro de aberturas.
- `house/quantities.js`: obra gruesa (muros netos de aberturas, revoque en dos caras, ladrillos con 10 % de desperdicio, aberturas, pisos, escaleras). Los rendimientos son criterios de ORVEX, no una norma.
- `house/view3d.js` (sin DOM): cámara ortográfica orbital; devuelve caras proyectadas y ordenadas de atrás hacia adelante (nivel por nivel, pisos primero, cajas partidas en trozos de 1,2 m para que el orden sea correcto). `house/ui/view3d.js` pinta en `<canvas>` y maneja el mouse (girar, Shift = mover, rueda = zoom). No se usan librerías: la política de contenido de la app sigue siendo estricta.
- Si más adelante hace falta iluminación real, sombras o recorrido en primera persona, ahí conviene pasar a Three.js empaquetado localmente; la geometría (`houseBoxes`) ya está separada del dibujo.

### Terreno y techo

- `house/model.js` ahora admite datos de toda la casa (`registerHouseExtension`), igual que las capas por nivel: `site/model.js` registra `house.lot` y `roof/model.js` registra `house.roof`. Ambos se validan al abrir un archivo y viajan en el historial de deshacer sin código extra.
- `site/`: terreno con retiros (frente, fondo y laterales según de qué lado está la calle), verificación (`check.js`: invasión de retiros, salirse del lote, FOS y FOT con los máximos que cargue el usuario), dibujo en el plano (`render.js`) y plano de implantación (`export.js`). Los retiros iniciales son de ejemplo: los valores reales los fija cada municipio.
- `roof/`: techo plano, a un agua, a dos aguas y a cuatro aguas sobre el último nivel (`geometry.js` devuelve caras 3D, superficie inclinada y alturas). La vista 3D lo dibuja y el cómputo suma su cubierta.
- `test/syntax.test.js` compila todos los archivos de `app/`: los módulos de la interfaz no se importan en los tests y un error de sintaxis pasaba sin avisar.

### Acabados y presupuesto de obra

- `finishes/`: catálogo de pisos y revestimientos y su modelo como capa por nivel (`level.finishes`). Los ambientes no tienen identificador (se detectan solos), así que cada acabado se ancla a un punto dentro del ambiente, igual que los rótulos. `analyzeLevel` ahora entrega por ambiente `rects` (cubrimiento del piso) y `perimeter`, calculados solo si alguien los pide. El piso elegido se pinta en el plano 2D y en el 3D; el revestimiento de paredes solo se cuenta (no se pinta).
- `estimate/model.js`: arma las líneas del presupuesto por rubro (mampostería, aberturas, pisos y paredes, techo y escaleras, eléctrica, sanitaria) y las valoriza con los precios que carga la persona, más porcentajes de mano de obra e imprevistos. Los precios se guardan en el equipo (`orvex.estimate.v1`), no en el archivo de la casa. Sin precios la línea queda pendiente y no suma al total. Exporta CSV para Excel.
- `test/markup.test.js`: comprueba que cada id que usa la interfaz de casas exista dentro de la vista de casa y que los paneles estén dentro del lateral (un panel quedó en otra parte de la página y los tests de DOM no lo notaron).


## Vista 3D con sombras y recorrido (three.js)

- `app/vendor/three/`: copia local de three.js r187 (MIT) sin cambios; la política de seguridad de la app no permite cargar nada de internet.
- `app/house/scene3d.js`: arma la escena (muros, losas, escaleras, techo, vidrios, terreno y calle, pisos con textura de `textures.js`) y la luz del sol con sombras. Es pura: recibe la casa, devuelve objetos de three.js, y se prueba en Node.
- `app/house/walk.js`: recorrido en primera persona sin 3D ni DOM. Choques contra muros (se desliza), puertas que se atraviesan, ventanas que no, escaleras que se suben con la altura del piso. Probado en `test/walk.test.js`.
- `app/house/ui/view3d-gl.js`: la vista WebGL (órbita, recorrido con W A S D + mouse, hora del sol). `ui/view3d.js` elige entre esta y `view3d-canvas.js`, la vista de lienzo 2D anterior, que queda como respaldo si el equipo no tiene WebGL.
- Los revestimientos de pared se dibujan como láminas sobre el borde del ambiente (salvo en puertas y ventanas) y hay cielorraso bajo el techo. Límite: la escalera se sube de forma continua, sin escalones al caminar.

## Calidad: tipos, medidas y prueba de punta a punta

- **Tipos:** `npm run typecheck` corre `tsc --checkJs` sobre todo el JavaScript (con los tipos de JSDoc). Es parte del CI y de `npm run check` (tipos + tests). Three.js se tipa con `@types/three` a través de `app/vendor/three/three.module.d.ts`.
- **Medidas:** `app/units.js` es el único lugar donde se formatean centímetros a metros. Redondea al centímetro con la mitad hacia arriba (277,5 cm → 2,78 m). No usar `(cm / 100).toFixed(2)` directamente: 2,775 se guarda como 2,77499… y mostraba 2,77. `test/units.test.js` lo cubre.
- **Prueba con el .exe real:** `npm run e2e` compila una variante de prueba, la abre con un perfil temporal, dibuja una casa con el mouse (muros, puertas, ventanas, nombres, escalera, puntos eléctricos y sanitarios, niveles, 3D y recorrido) y verifica cada función y las medidas contra un cálculo aparte (largo de muros, m² netos, superficie y perímetro de los ambientes, cotas visibles). Cierra solo el proceso que abrió. El guion está en `tools/e2e/audit.js`; para sumar una verificación se agrega una línea `ok('qué verifica', condición)`.
- **Eventos:** el bus de `state.js` aísla los errores de cada manejador: si uno falla se registra en consola y los demás siguen (antes un error al redibujar dejaba la paleta de herramientas desactualizada).

## Documentación para imprimir (`app/documents/`)

- **Hojas**: `sheets.js` arma cada hoja por id (`plan:0`, `layout:0`, `elev:N`, `cut:c1`, `electric:0`, `site`, `schedule`, `quantities`, `estimate`). Una hoja es un dibujo técnico neutro (`poly`/`text` con capas, igual que el DXF) o una tabla (`kind:'text'`). `buildDocument` agrega la carátula con el índice.
- **Fachadas y cortes** (`elevations.js`): puras, sobre las mismas cajas que usa el 3D (`houseBoxes`). La silueta sale de la unión rectilínea de las plantas (`unionOutline`); el corte recorta las cajas con un plano (`axis: 'EW'|'NS'`, `at`) y marca la altura libre de cada nivel.
- **Datos del proyecto y cortes** (`project.js`): extensiones de la casa (`project`, `cuts`). Sin cortes definidos se usa uno automático por el medio.
- **Planilla de aberturas** (`schedule.js`): usa las marcas P1/V1 del replanteo, así que el plano y la planilla nunca se contradicen.
- **PDF**: `export/pdf.js` escribe varias hojas (A4/A3 según el dibujo, A4 vertical para tablas) con rótulo, escala y "Hoja n de N". `export/svg.js` pinta la misma vista previa que se ve en el panel.
- Los textos admiten `angle` (grados, como se ve en pantalla) en PDF, DXF y SVG.

## Elementos del plano (`app/house/elements.js`)

Los muebles (`app/furniture/`) y las cotas manuales (`app/dims/`) son *elementos registrados*: cada uno declara su lista del nivel, su rectángulo, cómo se mueve, gira y dibuja. `edit.js`, `render.js` y el lienzo los tratan por el registro, sin conocer cada tipo: elegir, mover, copiar, pegar, borrar, girar y recuadro funcionan solos. Sumar un tipo nuevo = registrar la definición + una herramienta.

## Plano de fondo para calcar (`app/underlay/`)

- La casa guarda solo la referencia (`assetId`, posición, escala, transparencia, bloqueo), **un fondo por nivel**.
- El contenido pesado (imagen reducida a JPEG ≤ 1800 px, o las líneas del DXF) vive en `assets.js`, **fuera del historial** de deshacer, en localStorage; viaja dentro del archivo `.orvexcasa` (campo `assets`) y se valida al abrir (solo JPEG/PNG en base64 o números).
- `import.js`: lector de DXF de texto (LINE, LWPOLYLINE, POLYLINE, CIRCLE, ARC; unidades por `$INSUNITS`) y reductor de imágenes.
- Calibrar = dos puntos + distancia real; el primer punto queda quieto (`calibrate`). El fondo no se imprime ni se exporta.

## Instalaciones por redes (`app/installations/network.js`)
Gas, calefacción y desagüe pluvial se crean con `defineNetwork(config)`: la config declara tipos de punto, redes (color, capa DXF), diámetros y `check`; la fábrica entrega modelo (extensión de nivel), recorrido sugerido, cómputo, dibujo y entidades de exportación. Para sumar otra red alcanza con un archivo `model.js` con su config y agregarla a `NETWORKS` en `registry.js`: aparece sola en la lista de capas, el panel, la exportación, las hojas del documento y el presupuesto. La sanitaria y la eléctrica siguen con su código propio.

## Estructura (`app/structure/`)
`model.js` (columnas como puntos del nivel + criterios `house.structure`: fundación, espesor de losa, suelo), `compute.js` (hormigón, acero, cemento, arena, piedra y zapatas; las cuantías son constantes con nombre) y `layer.js` (verificaciones, dibujo y botones de la capa). Los encadenados no se dibujan a mano: van sobre todos los muros. Es un pre-dimensionado para presupuestar, no un cálculo estructural.

## Asistente y proyectos guardados
`app/house/generate.js` arma una casa desde un programa (dormitorios, baños, terreno, calle) con reglas, sin IA; `app/projects/houses.js` guarda hasta 30 casas en el almacenamiento local como archivos `.orvexcasa`. La interfaz está en `app/house/ui/wizard.js`.

## Techos complejos y terreno en pendiente
`roof/geometry.js` suma el techo quebrado (mansarda), el alero de frentes independiente y las lucarnas (que solo entran con pendiente suficiente). `lot.slope` guarda la pendiente del terreno; `site/check.js#earthworks` estima excavación, relleno y muro de contención y el 3D inclina el terreno.

## Muros en diagonal y curvos (`app/freewalls/`)
`geometry.js` (puro) describe un muro libre `{ x1, y1, x2, y2, thick, sag }`: recto en cualquier ángulo o arco de flecha `sag`. Da el eje, el contorno, los cuadriláteros y trozos cortos para aproximar con cajas, y `rasterize`, que marca el muro en la grilla de `rooms.js`: por eso los ambientes, la superficie cubierta y los acabados lo entienden sin tocar nada más. `model.js` lo registra como elemento del plano (`fwall`), así que se elige, mueve, copia, gira y borra igual que un mueble. En 3D son prismas por tramo; en vistas, cortes y recorrido, cajas chicas. Todavía no llevan puertas ni ventanas, ni entran en el replanteo ni en las instalaciones.

## Secciones del proyecto (`app/ui/modes.js`)
El selector Ambiente/Casa se reemplazó por un menú de secciones: Plano, Ambiente, Instalaciones (con sub-menú de tipos), Estructura, Terreno y techo, Vista 3D, Documentos y Presupuesto. `SECTIONS` dice a qué capa, panel lateral y vista del editor de la casa lleva cada una; `currentSection()` deduce la sección activa del estado del editor, así que cambiar de pestaña o de capa a mano también la resalta. «Ambiente» sigue siendo el diseñador de una habitación y «Amoblar» desde un ambiente de la casa lo abre con sus medidas.

## Sistema de diseño y shell (`app/design/`)
`tokens.css` define espaciado (escala de 4 px), tipografía, radios, sombras y medidas del shell; `shell.css` arma la barra lateral de secciones (`.rail`), la barra superior, la paleta de herramientas con grupos, el estado vacío del plano y el comportamiento en pantallas angostas. Regla: los componentes nuevos usan los tokens, no valores sueltos. Cada sección declara en `SECTIONS` (`ui/modes.js`) qué pestañas del panel lateral muestra, así el panel solo ofrece lo que sirve en ese momento. El estado vacío (`house/ui/empty.js`) ofrece asistente, muros o abrir una casa mientras la planta está en blanco. La ventana de la app arranca maximizada (`tauri.conf.json`).

## Aberturas en muros libres
Una abertura (`level.openings`) puede apuntar a un muro recto o a uno libre (`f…`). En los libres `pos` se mide sobre el eje del muro (`freewalls/geometry.js`: `pointAt`, `project`, `wallPieces`). `house/model.js` expone `wallOf`, `isFree`, `spanOf` y `pruneOpenings` (se llama al borrar o acortar un muro libre y al leer un archivo, porque las aberturas se validan después de las extensiones). El plano las dibuja giradas sobre la cuerda; el 3D y el recorrido parten el muro en tramos con antepecho y dintel. El replanteo lista las puntas de cada muro libre medidas desde los primeros ejes.

## Caras de muro para instalaciones (`installations/walls.js`)
`nearestFace` y `faceNormal` resuelven sobre qué cara de muro (recto o libre) se apoya un punto de pared. Los usan la capa eléctrica, la sanitaria y las redes de `network.js`: no repetir esa lógica en cada capa.

## Vigas (`structure/beams.js`)
`level.beams` = tramos `{ x1, y1, x2, y2, size }` que se dibujan a mano en la capa Estructura (herramienta extra de la capa: `extraTools` en `defineNetwork`). Son elementos del registro con `layer: 'structure'`: el editor solo los muestra con esa capa visible y solo los deja elegir con esa capa activa (`defsOfLayer`). El alto se sugiere por la luz (luz / 12) y la revisión avisa si queda corto.

## Asistente de dos plantas
`generateHouse({ levels: 2, … })` arma tres franjas en las dos plantas: frente, hall de 2 m (escalera de 90 cm contra un muro y paso al lado) y fondo. Abajo van el estar y los servicios; arriba, los dormitorios y baños, con un estar abierto sobre la escalera. Los ambientes de cada franja se ajustan con `fitStrip`.

## Ambiente ↔ casa (`bridge/room-house.js`, `ui/bridge.js`)
«Amoblar con propuestas» en la lista de ambientes abre el diseñador con las medidas (redondeadas a 5 cm, lo que acepta el formulario) y las aberturas de ese ambiente. «Llevar a la casa» pone la propuesta en el ambiente como piezas con medida propia (`type: 'pieza'` en `furniture/model.js`, ver `furnDef`). Si el diseño empezó en el diseñador, `roomIntoHouse` dibuja el ambiente (también en L) a la derecha de lo que haya.

## Terreno inclinado en fachadas y cortes
`documents/elevations.js` dibuja la línea de terreno con la pendiente del lote (`terrainHeightCm`, ahora en `site/model.js`) según el plano de la vista.
