// Desagüe pluvial: bajadas del techo, bocas de patio y cámaras de recolección. Esquema orientativo.
import { defineNetwork } from '../network.js';
import { roofGeometry } from '../../roof/geometry.js';

export const M2_PER_DOWNPIPE = 60; // criterio de ORVEX: una bajada cada ~60 m² de cubierta (la lluvia de diseño la fija el municipio)

export const PLUVIAL = defineNetwork({
  key: 'pluvial', label: 'Pluvial', title: 'Plano de desague pluvial (esquema)', prefix: 'p', layerPrefix: 'PLU',
  nets: { pluvial: { label: 'Desagüe pluvial', color: '#0891b2', layer: 'PLU_CANERIA', dash: '8 4', width: 2 } },
  types: {
    bajada: { label: 'Bajada pluvial', short: 'Bajada', code: 'BP', role: 'fixture', nets: ['pluvial'], size: [14, 14], wall: true, color: '#0891b2' },
    boca: { label: 'Boca de desagüe de patio', short: 'Boca', code: 'BD', role: 'fixture', nets: ['pluvial'], size: [25, 25], wall: false, color: '#0e7490' },
    camara: { label: 'Cámara o cordón cuneta', short: 'Cámara', code: 'CP', role: 'sink', nets: ['pluvial'], size: [40, 40], wall: false, color: '#155e75' },
  },
  toolKeys: { b: 'bajada', o: 'boca', c: 'camara' },
  hints: {
    bajada: 'Hacé clic en un muro exterior donde baja el agua del techo.',
    boca: 'Hacé clic en el patio o la vereda donde va la boca de desagüe.',
    camara: 'Hacé clic donde se junta el agua: cámara, cordón cuneta o pozo absorbente.',
  },
  diameter: (_net, _seg, feeds) => (feeds ? 110 : 100),
  legend: ['Referencias: BP bajada pluvial - BD boca de desague de patio - CP camara o cordon cuneta.', 'Recorrido esquematico. Diametros y pendientes segun el reglamento local.'],
  summaryHelp: 'Esquema orientativo: el caudal y los diámetros dependen de la lluvia de diseño de tu municipio.',
  check(house) {
    const out = [];
    const warn = (text) => out.push({ severity: 'warn', text, source: 'criterio' });
    const info = (text) => out.push({ severity: 'info', text, source: 'criterio' });
    const pts = house.levels.flatMap((l) => l.pluvial.points);
    const roof = roofGeometry(house);
    const need = roof ? Math.max(1, Math.ceil(roof.slopeM2 / M2_PER_DOWNPIPE)) : 0;
    const have = pts.filter((p) => p.type === 'bajada').length;
    if (!pts.length) return [{ severity: 'info', text: roof ? `Todavía no hay desagües. Con ${String(Math.round(roof.slopeM2 * 10) / 10).replace('.', ',')} m² de cubierta, el criterio de ORVEX sugiere al menos ${need} ${need === 1 ? 'bajada' : 'bajadas'}.` : 'Todavía no hay desagües pluviales (y la casa no tiene techo inclinado cargado).', source: 'criterio' }];
    if (need && have < need) warn(`Hay ${have} ${have === 1 ? 'bajada' : 'bajadas'} para ${String(Math.round(roof.slopeM2 * 10) / 10).replace('.', ',')} m² de cubierta: el criterio sugiere al menos ${need}.`);
    if (!pts.some((p) => p.type === 'camara')) warn('Falta la cámara o el punto de descarga: sin él no se puede trazar el recorrido.');
    info('El agua de lluvia no debe ir a la red cloacal. Verificá con tu municipio dónde se descarga (cordón, pozo absorbente).');
    return out;
  },
});
