// Gas: esquema orientativo de artefactos y cañería. No reemplaza el proyecto de un gasista matriculado, que es obligatorio
// y quien tramita la habilitación con la distribuidora.
import { defineNetwork, roomOfPoint } from '../network.js';

const BEDROOM = /dormitorio|habitaci/i, BATH = /ba[ñn]o|toilette/i, KITCHEN = /cocina/i;

export const GAS = defineNetwork({
  key: 'gas', label: 'Gas', title: 'Plano de gas (esquema)', prefix: 'g', layerPrefix: 'GAS',
  nets: { gas: { label: 'Cañería de gas', color: '#ca8a04', layer: 'GAS_CANERIA', width: 2 } },
  types: {
    medidor: { label: 'Medidor y regulador (nicho)', short: 'Medidor', code: 'M', role: 'source', nets: ['gas'], size: [40, 30], wall: true, single: true, color: '#ca8a04' },
    cocina: { label: 'Cocina', short: 'Cocina', code: 'CO', role: 'fixture', nets: ['gas'], size: [60, 60], wall: true, color: '#b45309' },
    calefon: { label: 'Calefón o termotanque (tiro natural)', short: 'Calefón', code: 'CF', role: 'fixture', nets: ['gas'], size: [40, 40], wall: true, color: '#b45309' },
    estufa: { label: 'Calefactor de tiro balanceado', short: 'Calefactor', code: 'TB', role: 'fixture', nets: ['gas'], size: [60, 20], wall: true, color: '#b45309' },
  },
  toolKeys: { m: 'medidor', c: 'cocina', f: 'calefon', t: 'estufa' },
  hints: {
    medidor: 'Hacé clic en el muro del frente donde va el nicho del medidor. Es uno por planta.',
    cocina: 'Hacé clic junto a un muro de la cocina para poner la cocina a gas.',
    calefon: 'Hacé clic junto a un muro para poner el calefón o termotanque. Necesita ventilación al exterior.',
    estufa: 'Hacé clic en un muro exterior para poner un calefactor de tiro balanceado.',
  },
  diameter: (_net, seg) => (seg.from.type === 'medidor' ? 25 : 19),
  verticalCm: 60,
  legend: ['Referencias: M medidor y regulador - CO cocina - CF calefon o termotanque - TB calefactor de tiro balanceado.', 'Recorrido esquematico. El proyecto, la ventilacion y la habilitacion del gas son de un gasista matriculado.'],
  summaryHelp: 'El gas lo proyecta y habilita un gasista matriculado: esto es solo un esquema para ubicar artefactos. Los artefactos a gas necesitan ventilación al exterior.',
  check(house, analyses) {
    const out = [];
    const warn = (text) => out.push({ severity: 'warn', text, source: 'criterio' });
    const info = (text) => out.push({ severity: 'info', text, source: 'criterio' });
    const total = house.levels.reduce((s, l) => s + l.gas.points.length, 0);
    if (!total) return [{ severity: 'info', text: 'Todavía no hay artefactos a gas. Empezá con el medidor y después ubicá la cocina y el calefón.', source: 'criterio' }];
    house.levels.forEach((level, i) => {
      const where = house.levels.length > 1 ? ` (${level.name})` : '';
      const pts = level.gas.points;
      if (pts.some((p) => p.type !== 'medidor') && !pts.some((p) => p.type === 'medidor')) warn(`Falta el medidor y regulador${where}: sin él no se puede trazar la cañería.`);
      for (const p of pts) {
        const room = roomOfPoint(GAS, level, analyses[i], p);
        const name = room?.name ?? '';
        if (p.type === 'calefon' && (BATH.test(name) || BEDROOM.test(name))) warn(`El calefón de tiro natural no puede ir en ${name.toLowerCase()}${where}: usá un artefacto de tiro balanceado o ubicalo en un lugar ventilado.`);
        if (p.type === 'estufa' && BATH.test(name)) warn(`No pongas un calefactor a gas dentro del baño${where}.`);
        if (p.type === 'cocina' && room && !KITCHEN.test(name)) warn(`La cocina a gas está en "${name || 'un ambiente sin nombre'}"${where}: debería estar en un ambiente llamado Cocina.`);
        if (p.type === 'cocina' && !room) warn(`Hay una cocina a gas fuera de un ambiente cerrado${where}.`);
      }
    });
    info('Cada ambiente con artefactos a gas necesita ventilación superior e inferior al exterior, y los conductos de evacuación salen por el techo o el muro según el tipo de artefacto.');
    return out;
  },
});
