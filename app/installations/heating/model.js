// Calefacción por radiadores: caldera y radiadores con cañería de ida y retorno. Esquema orientativo con la potencia
// aproximada que pide cada ambiente.
import { defineNetwork, roomOfPoint } from '../network.js';

export const W_PER_M2 = 100; // criterio de ORVEX: ~100 W por m² (clima templado, aislación media); el cálculo térmico real lo hace un profesional
const HEATED = /dormitorio|habitaci|estar|living|comedor|oficina|escritorio|cocina/i;

export const HEATING = defineNetwork({
  key: 'heating', label: 'Calefacción', title: 'Plano de calefaccion (esquema)', prefix: 'k', layerPrefix: 'CAL',
  nets: {
    ida: { label: 'Ida (agua caliente)', color: '#dc2626', layer: 'CAL_IDA', width: 2 },
    retorno: { label: 'Retorno', color: '#2563eb', layer: 'CAL_RETORNO', dash: '8 4', width: 1.6 },
  },
  types: {
    caldera: { label: 'Caldera', short: 'Caldera', code: 'CA', role: 'source', nets: ['ida', 'retorno'], size: [45, 35], wall: true, single: true, color: '#b91c1c' },
    radiador: { label: 'Radiador', short: 'Radiador', code: 'R', role: 'fixture', nets: ['ida', 'retorno'], size: [90, 12], wall: true, color: '#dc2626' },
    toallero: { label: 'Toallero calefactor', short: 'Toallero', code: 'T', role: 'fixture', nets: ['ida', 'retorno'], size: [50, 12], wall: true, color: '#dc2626' },
  },
  toolKeys: { k: 'caldera', r: 'radiador', t: 'toallero' },
  hints: {
    caldera: 'Hacé clic junto a un muro donde va la caldera. Es una por planta.',
    radiador: 'Hacé clic junto a un muro (mejor bajo una ventana) para poner el radiador.',
    toallero: 'Hacé clic junto a un muro del baño para poner el toallero.',
  },
  diameter: (_net, seg) => (seg.from.type === 'caldera' ? 25 : 20),
  verticalCm: 50,
  legend: ['Referencias: CA caldera - R radiador - T toallero.', 'Rojo = ida - Azul a trazo = retorno. Recorrido esquematico: el calculo termico lo hace un profesional.'],
  summaryHelp: 'Rojo: ida. Azul: retorno. La potencia por ambiente es una referencia (100 W/m²): el cálculo térmico real depende de la aislación y el clima.',
  check(house, analyses) {
    const out = [];
    const warn = (text) => out.push({ severity: 'warn', text, source: 'criterio' });
    const info = (text) => out.push({ severity: 'info', text, source: 'criterio' });
    if (!house.levels.some((l) => l.heating.points.length)) return [{ severity: 'info', text: 'Todavía no hay calefacción. Ubicá la caldera y un radiador por ambiente (mejor bajo las ventanas).', source: 'criterio' }];
    house.levels.forEach((level, i) => {
      const where = house.levels.length > 1 ? ` (${level.name})` : '';
      const pts = level.heating.points;
      if (pts.some((p) => p.type !== 'caldera') && !pts.some((p) => p.type === 'caldera')) warn(`Falta la caldera${where}: sin ella no se puede trazar la cañería.`);
      for (const room of analyses[i].rooms.filter((r) => HEATED.test(r.name))) {
        const rads = pts.filter((p) => p.type === 'radiador' && roomOfPoint(HEATING, level, analyses[i], p)?.zone === room.zone).length;
        const watts = Math.round((room.area * W_PER_M2) / 50) * 50;
        if (!rads) warn(`${room.name}${where} (${String(Math.round(room.area * 10) / 10).replace('.', ',')} m²) no tiene radiador: necesita unos ${watts} W.`);
        else info(`${room.name}${where}: ${rads} ${rads === 1 ? 'radiador' : 'radiadores'} para unos ${watts} W de referencia.`);
      }
    });
    return out;
  },
});
