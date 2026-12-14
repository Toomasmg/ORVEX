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
  ok('capas listadas (plano, eléctrica, sanitaria)', lay.length === 3, lay.map((b) => b.textContent).join(' | '));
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

  // ---- 3D ----
  q('#h-3d').click(); await wait(900);
  const c = q('#h-iso canvas'); 
  ok('vista 3D WebGL activa', !!c && c.clientWidth > 100);
  q('#h-3dwalk').click(); await wait(300);
  ok('modo recorrido activo', q('#h-3dwalk').getAttribute('aria-pressed') === 'true');
  key('Escape'); await wait(100);
  ok('Esc sale del recorrido', q('#h-3dwalk').getAttribute('aria-pressed') === 'false');
  q('#h-3d').click(); await wait(200);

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
  return R.join('\n');
})()
