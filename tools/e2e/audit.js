// Auditoría de punta a punta: se evalúa dentro del .exe real (ver tools/e2e/run.mjs). Dibuja una casa con el mouse y verifica medidas y cada función.
(async () => {
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const q = (s) => document.querySelector(s);
  const all = (s) => [...document.querySelectorAll(s)];
  const R = [];
  const ok = (name, cond, extra = '') => R.push((cond ? 'OK   ' : 'FALLA') + ' ' + name + (extra !== '' ? '  → ' + extra : ''));
  for (let i = 0; i < 100 && !q('#mode-house'); i++) await wait(100);
  localStorage.clear();
  const { hs, level, edit } = await import('/house/ui/store.js');
  q('#mode-house').click(); for (let i = 0; i < 50 && !hs.house; i++) await wait(100);
  for (let i = 0; i < 50 && !q('#h-tools [data-tool="wall"]'); i++) await wait(100);
  ok('el editor de casas inicia', !!hs.house && !!q('#h-tools [data-tool="wall"]'));
  const key = (k, extra = {}) => document.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true, ...extra }));
  const svg = q('#h-svg');
  const tool = async (t) => { q(`#h-tools [data-tool="${t}"]`).click(); await wait(20); };
  const pt = (x, y) => { const r = svg.getBoundingClientRect(); const k = hs.view.w / r.width; return { clientX: r.left + (x - hs.view.x) / k, clientY: r.top + (y - hs.view.y) / k }; };
  const fire = (type, x, y, extra = {}) => (document.elementFromPoint(pt(x, y).clientX, pt(x, y).clientY) || svg).dispatchEvent(new PointerEvent(type, { bubbles: true, pointerId: 1, button: 0, ...pt(x, y), ...extra }));
  const click = async (x, y) => { fire('pointermove', x, y); fire('pointerdown', x, y); fire('pointerup', x, y); await wait(25); };
  // encuadre: que el dibujo entre en la pantalla
  hs.view = { x: 0, y: 0, w: 900, h: 900 * svg.getBoundingClientRect().height / svg.getBoundingClientRect().width };
  const L0 = () => level();

  // ---- MUROS ----
  q('#h-thick').value = '30'; q('#h-thick').dispatchEvent(new Event('change', { bubbles: true }));
  await tool('wall');
  for (const [x, y] of [[100, 100], [700, 100], [700, 500], [100, 500], [100, 100]]) await click(x, y);
  key('Escape'); await wait(30);
  ok('4 muros exteriores dibujados con el mouse', L0().walls.length === 4, `muros=${L0().walls.length}`);
  ok('espesor exterior 30 cm', L0().walls.every((w) => w.thick === 30), L0().walls.map((w) => w.thick).join(','));
  q('#h-thick').value = '15'; q('#h-thick').dispatchEvent(new Event('change', { bubbles: true }));
  await tool('wall'); await click(400, 100); await click(400, 500); key('Escape'); await wait(30);
  ok('muro interior (15 cm)', L0().walls.length === 5 && L0().walls[4].thick === 15, `muros=${L0().walls.length} esp=${L0().walls[4]?.thick}`);
  const lens = L0().walls.map((w) => Math.hypot(w.x2 - w.x1, w.y2 - w.y1));
  ok('largos de muro 600/400/600/400/400', JSON.stringify(lens) === '[600,400,600,400,400]', JSON.stringify(lens));

  // ---- AMBIENTES / MEDIDAS ----
  await wait(100);
  const rooms = hs.analysis.rooms;
  ok('se detectan 2 ambientes', rooms.length === 2, `n=${rooms.length}`);
  const expected = (277.5 * 370) / 10000;
  ok('superficie de cada ambiente = 10,27 m² (medidas interiores)', rooms.every((r) => Math.abs(r.area - expected) < 0.25), rooms.map((r) => r.area).join(' / '));
  ok('perímetro de cada ambiente ≈ 12,95 m', rooms.every((r) => Math.abs(r.perimeter / 100 - 12.95) < 0.3), rooms.map((r) => (r.perimeter / 100).toFixed(2)).join(' / '));

  // ---- ABERTURAS ----
  await tool('door'); await click(250, 500); await wait(30);
  await tool('door'); await click(400, 300); await wait(30);
  await tool('window'); await click(550, 100); await wait(30);
  await tool('window'); await click(250, 100); await wait(30);
  const ops = L0().openings;
  ok('2 puertas y 2 ventanas colocadas con el mouse', ops.filter((o) => o.type === 'door').length === 2 && ops.filter((o) => o.type === 'window').length === 2, JSON.stringify(ops.map((o) => [o.type, o.width, o.pos])));
  ok('ancho de puerta 80 y ventana 120 por defecto', ops.every((o) => (o.type === 'door' ? o.width === 80 : o.width === 120)), ops.map((o) => o.width).join(','));
  ok('se detecta que ahora los 2 ambientes se comunican o siguen separados sin romper', hs.analysis.rooms.length >= 1);

  // ---- NOMBRES ----
  await tool('label'); await click(250, 300);
  const inp = q('#h-sel input'); inp.value = 'Living'; inp.dispatchEvent(new Event('change', { bubbles: true })); await wait(30);
  await tool('label'); await click(550, 300);
  const inp2 = q('#h-sel input'); inp2.value = 'Dormitorio'; inp2.dispatchEvent(new Event('change', { bubbles: true })); await wait(30);
  ok('2 rótulos con nombre', L0().labels.length === 2 && L0().labels[0].text === 'Living', JSON.stringify(L0().labels.map((l) => l.text)));

  // ---- ESCALERA ----
  await tool('stair'); await click(300, 380); await wait(30);
  ok('escalera creada', L0().stairs.length === 1, `n=${L0().stairs.length}`);
  ok('escalera con medidas 90 × 270', L0().stairs[0].w === 90 && L0().stairs[0].h === 270, `${L0().stairs[0]?.w}x${L0().stairs[0]?.h}`);
  key('Delete'); await wait(30);
  ok('Supr borra la escalera', L0().stairs.length === 0);
  key('z', { ctrlKey: true }); await wait(30);
  ok('Ctrl+Z la devuelve', L0().stairs.length === 1);
  key('y', { ctrlKey: true }); await wait(30);
  ok('Ctrl+Y la vuelve a borrar', L0().stairs.length === 0);
  key('z', { ctrlKey: true }); await wait(30);

  // ---- SELECCIÓN / MOVER / DUPLICAR ----
  await tool('select');
  const w0 = L0().walls[4].x1;
  await click(400, 200); await wait(20);
  ok('clic selecciona un muro', hs.sel.length === 1 && hs.sel[0].type === 'wall', JSON.stringify(hs.sel));
  key('ArrowRight'); await wait(20);
  ok('flecha mueve 10 cm', L0().walls[4].x1 === w0 + 10, `${w0} → ${L0().walls[4].x1}`);
  key('z', { ctrlKey: true }); await wait(20);
  ok('deshacer el movimiento', L0().walls[4].x1 === w0);
  key('a', { ctrlKey: true }); await wait(20);
  ok('Ctrl+A elige todo', hs.sel.length >= 11, `sel=${hs.sel.length}`);
  key('Escape'); await wait(20);
  ok('Esc quita la selección', hs.sel.length === 0);

  // ---- PANEL: espesor y largo ----
  await click(400, 200); await wait(30);
  const fields = all('#h-sel input').map((i) => i.value);
  ok('el panel muestra los datos del muro elegido', fields.length >= 2, fields.join('|'));
  key('Escape');

  // ---- TABS ----
  const tabs = all('#h-tabs [data-tab]').map((b) => b.dataset.tab);
  for (const t of tabs) { q(`#h-tabs [data-tab="${t}"]`).click(); await wait(30); const p = q(`[data-panel="${t}"]`); const r = p?.getBoundingClientRect(); ok(`pestaña «${t}» se muestra`, !!p && !p.hidden && r.width > 50 && r.height > 20); }
  q('#h-tabs [data-tab="rooms"]').click(); await wait(30);
  const rows = all('#h-rooms li').map((l) => l.textContent.replace(/\s+/g, ' ').trim());
  ok('lista de ambientes con superficie', rows.length >= 2 && rows.every((t) => /m²|m2/.test(t)), rows.join(' // '));
  ok('totales de superficie presentes', /\d/.test(q('#h-totals')?.textContent || ''), q('#h-totals')?.textContent.replace(/\s+/g, ' ').trim());

  // ---- CÓMPUTO ----
  const qt = q('#h-quant')?.textContent.replace(/\s+/g, ' ').trim() || '';
  ok('cómputo de obra sin NaN/undefined', qt.length > 20 && !/NaN|undefined|Infinity/.test(qt), qt.slice(0, 160));

  // ---- CÓMPUTO: se recalcula aparte con la geometría del modelo ----
  const { computeQuantities } = await import('/house/quantities.js');
  const lv = L0(); const top = lv.height - 20;
  const lenM = lv.walls.reduce((s, w) => s + Math.hypot(w.x2 - w.x1, w.y2 - w.y1), 0) / 100;
  const cutM2 = lv.openings.reduce((s, o) => s + (o.width / 100) * (Math.min(o.h, top - o.sill) / 100), 0);
  const q0 = computeQuantities(hs.house, [hs.analysis]).levels[0];
  ok('largo de muros del cómputo = suma de los muros dibujados', Math.abs(q0.wallLengthM - lenM) < 0.06, q0.wallLengthM + ' vs ' + lenM.toFixed(2));
  ok('m² netos de muro = largo × alto útil − aberturas', Math.abs(q0.wallNetM2 - (lenM * top / 100 - cutM2)) < 0.15, q0.wallNetM2 + ' vs ' + (lenM * top / 100 - cutM2).toFixed(2));
  q('#h-tabs [data-tab="props"]').click(); await wait(30);
  const svgText = all('#h-svg text').map((t) => t.textContent).join(' | ');
  ok('el plano muestra las medidas interiores del ambiente (2,78 m × 3,70 m)', /2,78 m × 3,70 m/.test(svgText), svgText.slice(0, 160));
  ok('el plano muestra los nombres Living y Dormitorio', /Living/.test(svgText) && /Dormitorio/.test(svgText));

  // ---- CAPAS INSTALACIONES ----
  q('#h-tabs [data-tab="layers"]').click(); await wait(30);
  const lay = all('#h-layers .st-layer-name');
  ok('capas listadas (plano, eléctrica, sanitaria, gas, pluvial, calefacción, estructura)', lay.length === 7, lay.map((b) => b.textContent).join(' | '));
  lay[1].click(); await wait(60);
  ok('capa eléctrica activa', hs.layer === 'electric');
  const eTools = all('#h-tools [data-tool]').map((b) => b.dataset.tool);
  ok('aparecen herramientas eléctricas', eTools.length > 4, eTools.join(','));
  await tool(eTools[eTools.length - 1]); await click(250, 250); await wait(30);
  ok('se coloca un punto eléctrico', (L0().electric?.points?.length ?? L0().electric?.length ?? 0) >= 1, JSON.stringify(Object.keys(L0().electric || {})));
  all('#h-layers .st-layer-name')[2].click(); await wait(60);
  ok('capa sanitaria activa', hs.layer === 'sanitary');
  await wait(60); const sTools = all('#h-tools [data-tool]').map((b) => b.dataset.tool);
  ok('herramientas sanitarias', sTools.length > 4, sTools.join(',')); await tool(sTools[2]); await click(480, 135); await wait(30);
  ok('se coloca un punto sanitario', (L0().sanitary?.points?.length ?? 0) >= 1 && L0().sanitary.points[0].type === 'inodoro', JSON.stringify({ tool: hs.tool, layer: hs.layer, locked: hs.locked, vis: hs.visible, pts: L0().sanitary?.points, sel: hs.sel }));
  all('#h-layers .st-layer-name')[0].click(); await wait(60);

  // ---- NIVELES ----
  q('#h-addlevel').click(); await wait(50);
  ok('se agrega un nivel', hs.house.levels.length === 2 && hs.level === 1, `n=${hs.house.levels.length}`);
  q('#h-levels button').click(); await wait(30);
  ok('se vuelve a la planta baja', hs.level === 0);

  // ---- TERRENO Y TECHO ----
  q('#h-tabs [data-tab="site"]').click(); await wait(30);
  const siteBtns = all('[data-panel="site"] button').map((b) => b.textContent.trim());
  ok('panel de terreno tiene acciones', siteBtns.length >= 1, siteBtns.join(' | '));

  // ---- PRESUPUESTO ----
  q('#h-tabs [data-tab="budget"]').click(); await wait(50);
  const b = q('[data-panel="budget"]'); const rb = b.getBoundingClientRect();
  ok('panel de presupuesto visible', rb.width > 50 && rb.height > 50);

  // ---- MUEBLES ----
  await tool('furn');
  ok('panel de muebles visible con el catálogo', !q('#h-furn').hidden && all('#h-furn [data-furn]').length >= 15, String(all('#h-furn [data-furn]').length));
  q('#h-furn [data-furn="mesa4"]').click(); await wait(20);
  await click(550, 400);
  ok('mueble colocado con el mouse en su lugar', L0().furniture?.length === 1 && L0().furniture[0].type === 'mesa4' && L0().furniture[0].x === 550 && L0().furniture[0].y === 400, JSON.stringify(L0().furniture));
  ok('el mueble se dibuja en el plano', !!q('#h-svg [data-k="furn"]'));
  await tool('select'); await click(550, 400);
  ok('se elige el mueble con un clic', hs.sel.length === 1 && hs.sel[0].type === 'furn');
  key('r'); await wait(30);
  ok('R gira el mueble 90°', L0().furniture[0].rot === 90, String(L0().furniture[0].rot));
  key('d', { ctrlKey: true }); await wait(40);
  ok('Ctrl+D duplica el mueble', L0().furniture.length === 2, String(L0().furniture.length));
  key('Delete'); await wait(40);
  ok('Supr borra el copiado y deja el original', L0().furniture.length === 1 && L0().furniture[0].x === 550, JSON.stringify(L0().furniture));

  // ---- COTAS MANUALES ----
  await tool('dim'); await click(100, 100); await click(400, 300); await wait(40);
  const dm = L0().dims;
  ok('cota manual entre dos puntos', dm?.length === 1 && Math.abs(Math.hypot(dm[0].x2 - dm[0].x1, dm[0].y2 - dm[0].y1) - 360.55) < 1, JSON.stringify(dm));
  ok('la cota queda elegida y muestra su medida', hs.sel[0]?.type === 'dim' && /3,61 m/.test(q('#h-sel').textContent), q('#h-sel').textContent.slice(0, 80));
  ok('la cota se dibuja con el texto de la medida', /3,61 m/.test(q('#h-svg').textContent));

  // ---- DOCUMENTOS ----
  q('#h-tabs [data-tab="docs"]').click(); await wait(150);
  const docs = q('#h-docs');
  ok('pestaña Documentos con hojas y vista previa', all('#h-docs .h-sheet').length >= 9 && !!q('#h-docs .h-docprev svg'), String(all('#h-docs .h-sheet').length));
  const names = all('#h-docs .h-sheet').map((b) => b.textContent);
  ok('hay fachadas, corte, planilla y presupuesto', ['Fachada Norte', 'Corte A-A', 'Planilla de aberturas', 'Presupuesto'].every((n) => names.includes(n)), names.join(' | '));
  all('#h-docs .h-sheet').find((b) => b.textContent === 'Fachada Norte').click(); await wait(100);
  ok('al tocar una hoja se ve su vista previa', /<svg/.test(q('#h-docs .h-docprev').innerHTML));
  all('#h-docs .h-sheet').find((b) => b.textContent === 'Planilla de aberturas').click(); await wait(100);
  ok('la planilla de aberturas se ve como tabla con 4 aberturas', q('#h-docs .h-table') && /P1/.test(q('#h-docs').textContent) && /V1/.test(q('#h-docs').textContent), q('#h-docs .h-docprev').textContent.slice(0, 120));
  const pname = all('#h-docs input[type="text"]')[0]; pname.value = 'Casa de prueba'; pname.dispatchEvent(new Event('change', { bubbles: true })); await wait(80);
  ok('el nombre del proyecto se guarda en la casa', hs.house.project.name === 'Casa de prueba');
  ok('las líneas de corte se ven en el plano al abrir Documentos', /#dc2626/.test(q('#h-svg').innerHTML));
  { const { buildDocument } = await import('/documents/sheets.js'); const { toPdfDocument } = await import('/export/pdf.js'); const { analyzeLevel } = await import('/house/rooms.js');
    const doc = buildDocument(hs.house, hs.house.levels.map((l, i) => (i === hs.level ? hs.analysis : analyzeLevel(l))));
    const pdf = toPdfDocument(doc.sheets, doc.project);
    ok('PDF de documentación con carátula y todas las hojas', pdf.startsWith('%PDF') && (pdf.match(/\/Type\/Page\//g) || []).length >= doc.sheets.length && /Casa de prueba/.test(pdf), `hojas=${doc.sheets.length} bytes=${pdf.length}`); }
  q('#h-tabs [data-tab="props"]').click(); await wait(50);

  // ---- PLANO DE FONDO ----
  { const A = await import('/underlay/assets.js'); const U = await import('/underlay/model.js');
    A.putAsset('e2eassetx1', { kind: 'dxf', segs: [[0, 0, 600, 0], [600, 0, 600, 400], [600, 400, 0, 400], [0, 400, 0, 0]], w: 600, h: 400 });
    edit((h, l) => { U.setUnderlay(l, { assetId: 'e2eassetx1', kind: 'dxf', name: 'fondo.dxf', srcW: 600, srcH: 400, scale: 1, x: 100, y: 100 }); });
    await wait(60);
    ok('el plano de fondo se dibuja bajo el plano', !!q('#h-svg path[stroke="#64748b"]'));
    q('#h-tabs [data-tab="layers"]').click(); await wait(60);
    ok('panel del fondo con sus controles', all('#h-underlay button').map((b) => b.textContent).join('|').includes('Calibrar') && !!q('#h-underlay input[type="range"]'));
    all('#h-underlay button').find((b) => b.textContent.includes('Calibrar')).click(); await wait(40);
    ok('calibrar activa su herramienta', hs.tool === 'calib');
    await click(100, 100); await click(400, 100); await wait(40);
    ok('dos clics dejan los dos puntos de calibración', hs.calib?.length === 2, JSON.stringify(hs.calib));
    const real = q('#h-underlay input[type="number"][placeholder]'); real.value = '6'; real.dispatchEvent(new Event('change', { bubbles: true }));
    all('#h-underlay button').find((b) => b.textContent === 'Aplicar').click(); await wait(60);
    ok('300 cm medidos que son 6 m duplican la escala', L0().underlay.scale === 2 && L0().underlay.x === 100, JSON.stringify(L0().underlay));
    all('#h-underlay button').find((b) => b.textContent.includes('Mover')).click(); await wait(20);
    ok('herramienta de mover el fondo', hs.tool === 'calco');
    await click(100, 100); fire('pointerdown', 300, 300); fire('pointermove', 350, 330); fire('pointerup', 350, 330); await wait(40);
    ok('arrastrar mueve el fondo', L0().underlay.x === 150 && L0().underlay.y === 130, JSON.stringify([L0().underlay.x, L0().underlay.y]));
    { const { undo } = await import('/house/ui/store.js'); undo(); await wait(30); ok('deshacer devuelve el fondo', L0().underlay.x === 100); }
    all('#h-underlay button').find((b) => b.textContent === 'Quitar').click(); await wait(40);
    ok('quitar el fondo', L0().underlay === null && !q('#h-svg path[stroke="#64748b"]'));
    await tool('select'); q('#h-tabs [data-tab="props"]').click(); await wait(30); }

  // ---- LICENCIA Y ACTUALIZACIONES ----
  ok('la app trae el actualizador y el reinicio', !!window.__TAURI__?.updater?.check && !!window.__TAURI__?.process?.relaunch);
  q('#about-btn').click(); await wait(300);
  ok('el diálogo de licencia se abre', q('#about-dlg').open && /Sin licencia/.test(q('#about-body').textContent), q('#about-body').textContent.slice(0, 80));
  ok('muestra la versión de la app', /ORVEX \d+\.\d+\.\d+/.test(q('#about-body').textContent), q('#about-body').textContent.slice(0, 30));
  { const ta = q('#about-body textarea'); ta.value = 'ORVEX1.basura.basura'; [...q('#about-body').querySelectorAll('button')].find((b) => b.textContent === 'Activar').click(); await wait(300);
    ok('una clave falsa se rechaza con un mensaje', /auténtica|dañada|formato/.test(q('#about-body').textContent), q('#about-body').textContent.slice(-90)); }
  if (window.__E2E_LICENSE) {
    q('#about-body textarea').value = window.__E2E_LICENSE; [...q('#about-body').querySelectorAll('button')].find((b) => b.textContent === 'Activar').click(); await wait(400);
    ok('una licencia firmada se activa', /Licencia personal a nombre de Prueba e2e/.test(q('#about-body').textContent), q('#about-body').textContent.slice(0, 120));
    ok('la marca de licencia aparece en el botón', q('#about-btn').dataset.licensed === 'true');
    [...q('#about-body').querySelectorAll('button')].find((b) => b.textContent.startsWith('Quitar licencia')).click(); await wait(200);
    ok('se puede quitar la licencia', q('#about-btn').dataset.licensed === 'false');
  }
  q('#about-close').click(); await wait(50);
  ok('el diálogo se cierra', !q('#about-dlg').open);

  // ---- GAS, PLUVIAL Y CALEFACCIÓN ----
  ok('hay 6 capas de instalación además del plano', all('#h-layers .st-layer-name').length === 7, String(all('#h-layers .st-layer-name').length));
  all('#h-layers .st-layer-name')[3].click(); await wait(80);
  ok('capa de gas activa con su panel de revisión', hs.layer === 'gas' && !q('#h-net').hidden && /Todavía no hay artefactos a gas/.test(q('#h-nchecks').textContent), q('#h-nchecks').textContent.slice(0, 60));
  { const gTools = all('#h-tools [data-tool]').map((b) => b.dataset.tool); ok('herramientas de gas', ['medidor', 'cocina', 'calefon', 'estufa'].every((t) => gTools.includes(t)), gTools.join());
    await tool('medidor'); await click(400, 95); await tool('cocina'); await click(250, 140); await wait(60);
    ok('se colocan el medidor y la cocina a gas', L0().gas.points.length === 2 && L0().gas.points.some((p) => p.type === 'cocina'), JSON.stringify(L0().gas.points));
    ok('el panel calcula cañería y avisa lo que corresponde', /caño de \d+ mm/.test(q('#h-ncompute').textContent) && /ventilación/.test(q('#h-nchecks').textContent), q('#h-ncompute').textContent.slice(0, 80)); }
  all('#h-layers .st-layer-name')[4].click(); await wait(80);
  ok('capa pluvial con su revisión', hs.layer === 'pluvial' && /bajada|desagües/.test(q('#h-nchecks').textContent), q('#h-nchecks').textContent.slice(0, 80));
  all('#h-layers .st-layer-name')[5].click(); await wait(80);
  ok('capa de calefacción con su revisión', hs.layer === 'heating' && /calefacción|caldera/i.test(q('#h-nchecks').textContent), q('#h-nchecks').textContent.slice(0, 80));
  all('#h-layers .st-layer-name')[6].click(); await wait(80);
  { const btn = [...document.querySelectorAll('#h-nextra button')].find((b) => /Sugerir columnas/.test(b.textContent));
    ok('capa de estructura con su botón de sugerencia', hs.layer === 'structure' && !!btn && /Todavía no hay columnas/.test(q('#h-nchecks').textContent), q('#h-nchecks').textContent.slice(0, 80));
    btn.click(); await wait(150);
    ok('se sugieren columnas y se calcula el hormigón', hs.house.levels[hs.level].structure.points.length >= 4 && /Hormigón total/.test(q('#h-ncompute').textContent) && /Acero/.test(q('#h-ncompute').textContent), q('#h-ncompute').textContent.slice(0, 120));
    { const aL = (await import('/house/rooms.js')).analyzeLevel; ok('la estructura entra en el presupuesto', (await import('/estimate/model.js')).estimateLines(hs.house, hs.house.levels.map((l) => aL(l))).some((g) => g.name === 'Estructura de hormigón')); } }
  all('#h-layers .st-layer-name')[0].click(); await wait(80);
  ok('el plano exporta la hoja de gas', (await import('/documents/sheets.js')).listSheets(hs.house).some((x) => x.id === 'gas:0'));
  // ---- SECCIONES ----
  { const sec = async (n) => { q(`#sections [data-sec="${n}"]`).click(); await wait(250); };
    const on = () => all('#sections [aria-pressed="true"]').map((b) => b.dataset.sec).join();
    await sec('instalaciones'); ok('sección Instalaciones: recuerda la última capa, muestra la barra de tipos y la revisión', !['arq', 'structure'].includes(hs.layer) && on() === 'instalaciones' && !q('#sec-sub').hidden && all('#sec-sub button').length === 5 && (!q('#h-elec').hidden || !q('#h-net').hidden || !q('#h-san').hidden), JSON.stringify([on(), hs.layer, q('#sec-sub').hidden, all('#sec-sub button').length, q('#h-elec').hidden, q('#h-net').hidden, q('#h-san').hidden]));
    q('#sec-sub [data-layer="gas"]').click(); await wait(100); ok('el sub-menú cambia a gas y recuerda la elección', hs.layer === 'gas' && on() === 'instalaciones' && q('#sec-sub [data-layer="gas"]').getAttribute('aria-pressed') === 'true');
    await sec('estructura'); ok('sección Estructura', hs.layer === 'structure' && on() === 'estructura' && q('#sec-sub').hidden);
    await sec('terreno'); ok('sección Terreno y techo vuelve al plano y abre su panel', hs.layer === 'arq' && on() === 'terreno' && !q('.st-panel[data-panel="site"]').hidden);
    await sec('documentos'); ok('sección Documentos', on() === 'documentos' && !q('.st-panel[data-panel="docs"]').hidden);
    await sec('presupuesto'); ok('sección Presupuesto', on() === 'presupuesto' && !q('.st-panel[data-panel="budget"]').hidden);
    await sec('vista3d'); ok('sección Vista 3D enciende el 3D', hs.is3d && on() === 'vista3d');
    await sec('plano'); ok('sección Plano apaga el 3D y muestra las propiedades', !hs.is3d && on() === 'plano' && !q('.st-panel[data-panel="props"]').hidden);
    await sec('ambiente'); ok('sección Ambiente abre el diseño de una habitación', !q('main.layout').hidden && q('#house').hidden && on() === 'ambiente');
    await sec('plano'); }
  // ---- 3D ----
  { const { addFreeWall } = await import('/freewalls/model.js'); edit((h, l) => { addFreeWall(h, l, { x1: 3000, y1: 3000, x2: 3600, y2: 3000, thick: 20, sag: 200 }); addFreeWall(h, l, { x1: 3600, y1: 3300, x2: 3900, y2: 3600, thick: 20 }); return true; }); }
  q('#h-3d').click(); await wait(900);
  const c = q('#h-iso canvas'); 
  ok('vista 3D WebGL activa', !!c && c.clientWidth > 100);
  q('#h-3dwalk').click(); await wait(300);
  ok('modo recorrido activo', q('#h-3dwalk').getAttribute('aria-pressed') === 'true');
  key('Escape'); await wait(100);
  ok('Esc sale del recorrido', q('#h-3dwalk').getAttribute('aria-pressed') === 'false');
  q('#h-3d').click(); await wait(200);
  q('#h-undo').click(); await wait(60); ok('los muros curvos se ven en 3D sin errores y se deshacen', L0().freewalls.length === 0 && !window.__e2eErrors?.length);

  // ---- ARCHIVO ----
  const { houseToFileText, houseFromFileText } = await import('/house/model.js');
  const txt = houseToFileText(hs.house); const back = houseFromFileText(txt);
  ok('guardar y abrir conserva la casa', !!back && back.levels[0].walls.length === 5 && back.levels[0].openings.length === 4 && back.levels[0].labels.length === 2);
  // ---- EXPORTAR ----
  const { buildHouseDrawing } = await import('/house/export.js');
  const { analyzeLevel } = await import('/house/rooms.js');
  for (const mode of ['plano', 'electrico', 'sanitario', 'replanteo']) {
    let d; try { d = buildHouseDrawing({ level: level(), analysis: hs.analysis, mode, house: hs.house }); } catch (e) { d = null; ok(`dibujo ${mode}`, false, e.message); continue; }
    ok(`dibujo ${mode} con entidades`, d && (d.entities?.length ?? d.length) > 5, String(d.entities?.length ?? d.length));
  }
  // ---- ASISTENTE DE CASA Y MIS CASAS ----
  q('#h-wizard').click(); await wait(200);
  ok('el asistente se abre con plantillas y vista previa', q('#gen-dlg').open && all('#gen-body .h-row button').length === 5 && !!q('#gen-body svg'), String(all('#gen-body button').length));
  { const beds = all('#gen-body input[type="number"]')[0]; beds.value = '3'; beds.dispatchEvent(new Event('change', { bubbles: true })); await wait(150);
    ok('cambiar dormitorios regenera la planta', /3 dormitorios|Planta de/.test(q('#gen-body').textContent) && !!q('#gen-body svg')); }
  q('#gen-use').click(); await wait(300);
  ok('Usar esta casa carga la planta generada', !q('#gen-dlg').open && hs.house.levels[0].labels.some((l) => l.text === 'Dormitorio 3') && hs.house.levels[0].walls.length >= 8 && !!hs.house.lot && !!hs.house.roof, JSON.stringify(hs.house.levels[0].labels.map((l) => l.text)));
  { const sel = q('#h-roof select'); sel.value = 'gambrel'; sel.dispatchEvent(new Event('change', { bubbles: true })); await wait(120);
    ok('techo quebrado: aparecen sus campos y la geometría', hs.house.roof.type === 'gambrel' && /Quiebre/.test(q('#h-roof').textContent) && /Superficie de cubierta/.test(q('#h-roof-res').textContent), q('#h-roof').textContent.slice(0, 80));
    sel.value = 'gable'; sel.dispatchEvent(new Event('change', { bubbles: true })); await wait(120);
    const addBtn = [...document.querySelectorAll('#h-roof button')].find((b) => /Agregar lucarna/.test(b.textContent)); addBtn.click(); await wait(120);
    ok('se agrega una lucarna desde el panel', hs.house.roof.dormers.length === 1 && /Lucarna 1/.test(q('#h-roof').textContent) && /Lucarnas/.test(q('#h-roof-res').textContent), q('#h-roof-res').textContent.slice(0, 120));
    const slope = [...document.querySelectorAll('#h-lot .field')].find((f) => /Pendiente \(%\)/.test(f.textContent))?.querySelector('input');
    slope.value = '12'; slope.dispatchEvent(new Event('change', { bubbles: true })); await wait(120);
    ok('terreno en pendiente: se guarda y avisa el movimiento de suelo', hs.house.lot.slope?.pct === 12 && /excavación/.test(q('#h-lot-checks').textContent), q('#h-lot-checks').textContent.slice(0, 120)); }
  { const v0 = hs.view, n0 = L0().freewalls.length; hs.view = { ...v0, x: 3000, y: 3000, w: 900, h: 900 * v0.h / v0.w }; await wait(40);
    await tool('fwall'); await click(3100, 3100); await click(3400, 3300);
    ok('muro en diagonal: se traza con dos clics', L0().freewalls.length === n0 + 1 && L0().freewalls[n0].x1 !== L0().freewalls[n0].x2 && L0().freewalls[n0].y1 !== L0().freewalls[n0].y2, JSON.stringify(L0().freewalls[n0]));
    ok('queda elegido y el panel lo describe', /Muro en diagonal/.test(q('#h-sel').textContent) && /Curvatura/.test(q('#h-sel').textContent), q('#h-sel').textContent.slice(0, 80));
    await tool('door'); await click(3250, 3200);
    const fw = L0().freewalls[n0];
    ok('una puerta se pone sobre el muro en diagonal', L0().openings.some((o) => o.wall === fw.id) && !!q("#h-svg [data-o]"), JSON.stringify(L0().openings.filter((o) => o.wall.startsWith('f'))));
    q('#h-undo').click(); await wait(40);
    await tool('arc'); await click(3100, 3600); await click(3500, 3600); await click(3300, 3450);
    const arc = L0().freewalls[n0 + 1];
    ok('muro curvo: tres clics definen la curva', !!arc && Math.abs(arc.sag) >= 30, JSON.stringify(arc));
    ok('el muro curvo se dibuja y entra en el cómputo', !!q('#h-svg [data-k="fwall"]') && /Muros:/.test(q('#h-quant').textContent), q('#h-quant').textContent.slice(0, 60));
    q('#h-undo').click(); q('#h-undo').click(); await wait(60);
    ok('deshacer saca los muros libres', L0().freewalls.length === n0);
    hs.view = v0; await wait(40); }
  ok('la casa generada tiene ambientes cerrados', hs.analysis.rooms.length === 5, String(hs.analysis.rooms.length));
  // ---- VIGAS A MANO ----
  { q('#sections [data-sec="estructura"]').click(); await wait(250);
    ok('la capa Estructura ofrece la herramienta Viga', !!q('#h-tools [data-tool="beam"]'));
    const { levelBounds } = await import('/house/rooms.js'); const b = levelBounds(L0());
    await tool('beam'); await click(b.x + 40, b.y + 60); await click(b.x + b.w - 40, b.y + 60);
    ok('una viga se dibuja con dos clics y queda elegida', (L0().beams ?? []).length === 1 && /Viga/.test(q('#h-sel').textContent), q('#h-sel').textContent.slice(0, 80));
    q('#h-undo').click(); await wait(40);
    q('#sections [data-sec="plano"]').click(); await wait(250); }
  // ---- ASISTENTE DE DOS PLANTAS ----
  { q('#h-wizard').click(); await wait(200);
    const lv = all('#gen-body select').find((s) => [...s.options].some((o) => o.value === '2'));
    lv.value = '2'; lv.dispatchEvent(new Event('change', { bubbles: true })); await wait(200);
    ok('el asistente arma dos plantas y muestra las dos', all('#gen-body figure').length === 2 && /Planta alta/.test(q('#gen-body').textContent), String(all('#gen-body figure').length));
    q('#gen-close').click(); await wait(50); }
  // ---- AMOBLAR UN AMBIENTE DE LA CASA CON EL DISEÑADOR ----
  { const { showTab } = await import('/house/ui/toolbar.js'); showTab('rooms'); await wait(80);
    const row = all('#h-rooms li').find((li) => /Dormitorio principal/.test(li.textContent));
    [...row.querySelectorAll('button')].find((x) => /Amoblar/.test(x.textContent)).click(); await wait(2500);
    ok('«Amoblar» abre el diseñador con ese ambiente y sus aberturas', !q('main.layout').hidden && !q('#bridge-note').hidden && /Dormitorio principal/.test(q('#bridge-text').textContent) && !q('#out').hidden, q('#bridge-note').textContent.slice(0, 80));
    const before = (L0().furniture ?? []).length;
    q('#to-house').click(); await wait(400);
    const pieces = (L0().furniture ?? []).filter((f) => f.type === 'pieza');
    ok('«Llevar a la casa» deja los muebles en ese dormitorio del plano', q('main.layout').hidden && pieces.length > before && pieces.some((f) => /Cama/.test(f.label)), JSON.stringify(pieces.map((f) => f.label)));
    q('#h-undo').click(); await wait(80);
    ok('deshacer los saca', !(L0().furniture ?? []).some((f) => f.type === 'pieza')); }
  q('#h-mine').click(); await wait(100);
  q('#myh-name').value = 'Casa e2e'; q('#myh-save').click(); await wait(100);
  ok('Mis casas guarda la casa con su nombre', /Casa e2e/.test(q('#myh-list').textContent) && /Guardada/.test(q('#myh-msg').textContent), q('#myh-list').textContent.slice(0, 60));
  { const { undo } = await import('/house/ui/store.js'); q('#myh-close').click(); undo(); await wait(100); }
  q('#h-mine').click(); await wait(100);
  all('#myh-list button').find((b) => b.textContent === 'Abrir').click(); await wait(300);
  ok('abrir una casa guardada la recupera', hs.house.levels[0].labels.some((l) => l.text === 'Dormitorio 3') && !q('#myh-dlg').open);
  q('#h-mine').click(); await wait(100);
  all('#myh-list button').find((b) => b.textContent === 'Borrar').click(); await wait(100);
  ok('borrar la deja fuera de la lista', !/Casa e2e/.test(q('#myh-list').textContent));
  q('#myh-close').click(); await wait(30);
  return R.join('\n');
})()
