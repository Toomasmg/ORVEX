// Panel "Plano de fondo": elegir una imagen o un DXF para calcar, calibrar su escala, moverlo y regularle la transparencia.
import { $, el, say } from '../../ui/dom.js';
import { on } from "../../state.js";
import { metersText } from '../../units.js';
import { pickFile } from '../../platform.js';
import { putAsset, getAsset, newAssetId } from '../../underlay/assets.js';
import { setUnderlay, patchUnderlay, removeUnderlay, calibrate, underlayRect, KEY } from '../../underlay/model.js';
import { parseDxf, imageToAsset } from '../../underlay/import.js';
import { hs, level, edit, setTool } from './store.js';
import { fitView } from './canvas.js';
import { field, numberInput, small, metersToCm } from './form.js';

const MAX_DXF_BYTES = 8_000_000;

async function loadFile(kind) {
  try {
    const file = await pickFile(kind === 'image' ? 'image/png,image/jpeg,image/webp,image/bmp' : '.dxf');
    if (!file) return;
    let asset, scale = null;
    if (kind === 'image') asset = await imageToAsset(file);
    else {
      if (file.size > MAX_DXF_BYTES) { say('Ese DXF es demasiado grande (máximo 8 MB).'); return; }
      const dxf = parseDxf(await file.text());
      if (!dxf) { say('No encontré líneas en ese DXF. Probá guardarlo como DXF de texto (ASCII) con líneas y polilíneas.'); return; }
      asset = { kind: 'dxf', segs: dxf.segs, w: dxf.w, h: dxf.h };
      scale = dxf.unitCm;
    }
    const id = newAssetId();
    const saved = putAsset(id, asset);
    if (!saved) { say('No se pudo usar ese archivo (muy pesado o dañado).'); return; }
    edit((h, l) => { setUnderlay(l, { assetId: id, kind: asset.kind, name: file.name, srcW: asset.w, srcH: asset.h, scale, x: 0, y: 0 }); });
    fitView(underlayRect(level()[KEY]));
    say(saved === 'memory' ? 'Fondo puesto, pero no entró en el almacenamiento: se pierde al cerrar la app (guardá la casa para conservarlo).' : 'Fondo puesto. Calibrá la escala con dos puntos que conozcas.');
  } catch { say('No se pudo leer ese archivo.'); }
}

function render() {
  const box = $('#h-underlay');
  if (!box) return;
  const u = level()?.[KEY];
  if (!u) {
    box.replaceChildren(
      el('p', { className: 'help', text: 'Poné un plano escaneado, una foto o un DXF debajo del dibujo y calcá encima con las herramientas de siempre. No se imprime ni se exporta.' }),
      el('div', { className: 'h-row' }, small('Elegir imagen…', () => loadFile('image')), small('Elegir DXF…', () => loadFile('dxf'))),
    );
    return;
  }
  const missing = !getAsset(u.assetId);
  const r = underlayRect(u);
  const opacity = Object.assign(document.createElement('input'), { type: 'range', min: '0.1', max: '1', step: '0.05', value: String(u.opacity) });
  opacity.addEventListener('input', () => edit((h, l) => patchUnderlay(l, { opacity: Number(opacity.value) })));
  const lock = Object.assign(document.createElement('input'), { type: 'checkbox', checked: u.locked });
  lock.addEventListener('change', () => edit((h, l) => patchUnderlay(l, { locked: lock.checked })));
  const pos = (axis) => {
    const i = numberInput(metersText(u[axis]), { step: 0.05 });
    i.addEventListener('change', () => edit((h, l) => patchUnderlay(l, { [axis]: metersToCm(i.value) })));
    return field(axis === 'x' ? 'Posición X (m)' : 'Posición Y (m)', i);
  };
  const nodes = [
    el('p', { className: 'help', text: `${u.name || 'Fondo'} · ocupa ${metersText(r.w)} × ${metersText(r.h)} m` }),
    ...(missing ? [el('p', { className: 'help', text: 'Falta el contenido de este fondo (el archivo se abrió sin él). Quitalo y cargalo de nuevo.' })] : []),
    field('Transparencia', opacity),
    el('label', { className: 'h-check' }, lock, el('span', { text: 'Bloqueado (no se mueve por accidente)' })),
    el('div', { className: 'pair' }, pos('x'), pos('y')),
    el('div', { className: 'h-row' },
      small('Mover (arrastrar)', () => { if (u.locked) say('Está bloqueado: destildá el bloqueo para moverlo.'); else setTool('calco'); }),
      small('Calibrar escala', () => { hs.calib = []; setTool('calib'); render(); }),
      small('Quitar', () => edit((h, l) => { removeUnderlay(l); }))),
  ];
  if (hs.tool === 'calib' || hs.calib?.length === 2) {
    const [a, b] = hs.calib ?? [];
    if (a && b) {
      const real = numberInput('', { step: 0.01, min: 0.1, placeholder: 'Ej. 4,50' });
      const apply = () => {
        const cm = metersToCm(real.value);
        if (edit((h, l) => calibrate(l, a, b, cm))) { hs.calib = null; setTool('select'); fitView(underlayRect(level()[KEY])); say('Escala calibrada.'); }
        else say('Poné la distancia real en metros (mayor que cero).');
      };
      nodes.push(el('h4', { text: 'Distancia real entre los dos puntos' }), field('En metros', real), el('div', { className: 'h-row' }, small('Aplicar', apply), small('Cancelar', () => { hs.calib = null; setTool('select'); render(); })));
    } else nodes.push(el('p', { className: 'help', text: `Hacé clic en ${a ? 'el segundo' : 'el primer'} punto del dibujo cuya distancia real conozcas (por ejemplo, los extremos de una pared).` }));
  }
  box.replaceChildren(...nodes);
}

export function initUnderlayPanel() {
  const refresh = () => { if (!document.activeElement?.closest('#h-underlay')) render(); };
  on('house:changed', refresh);
  on('house:level', refresh);
  on('house:calib', render);
  on('house:tool', () => { if (hs.tool !== 'calib' && hs.tool !== 'calco') hs.calib = null; render(); });
  render();
}
