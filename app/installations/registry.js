// Capas de instalaciones que el editor de casas puede mostrar y editar. Cada una ofrece la misma interfaz,
// así el editor no necesita conocer los detalles de la electricidad ni de lo sanitario.
import * as electric from './electric/model.js';
import { electricSvg, iconSvg as electricIcon } from './electric/render.js';
import * as sanitary from './sanitary/model.js';
import { sanitarySvg, iconSvg as sanitaryIcon } from './sanitary/render.js';

import { GAS } from './gas/model.js';
import { PLUVIAL } from './pluvial/model.js';
import { HEATING } from './heating/model.js';
import { STRUCTURE } from '../structure/layer.js';

/** Instalaciones por redes de cañerías hechas con la fábrica común (network.js): gas, pluvial, calefacción. */
export const NETWORKS = { gas: GAS, pluvial: PLUVIAL, heating: HEATING };
/** Capas de puntos con panel y plano propios: las redes más la estructura (que calcula distinto). */
export const LAYERS = { ...NETWORKS, structure: STRUCTURE };

export const INSTALLATIONS = {
  electric: {
    key: 'electric',
    label: 'Electricidad',
    types: electric.POINT_TYPES,
    toolKeys: { l: 'luz', k: 'llave', t: 'toma', u: 'toma20', b: 'tablero' },
    hints: {
      luz: 'Hacé clic en el techo del ambiente donde va la boca de luz.',
      llave: 'Hacé clic cerca de un muro (junto a la puerta) para poner la llave de luz.',
      toma: 'Hacé clic cerca de un muro para poner un tomacorriente.',
      toma20: 'Hacé clic cerca de un muro para poner un toma de 20 A (aire acondicionado, horno).',
      tablero: 'Hacé clic en el muro donde va el tablero. Es uno por planta: si ya hay, se mueve.',
    },
    points: (level) => level.electric.points,
    add: electric.addPoint,
    move: electric.movePoint,
    remove: electric.removePoint,
    snap: (level, type, x, y) => (electric.POINT_TYPES[type].height == null ? { x: Math.round(x / 5) * 5, y: Math.round(y / 5) * 5 } : electric.snapToWall(level, x, y)),
    overlay: electricSvg,
    icon: electricIcon,
  },
  sanitary: {
    key: 'sanitary',
    label: 'Sanitaria',
    types: sanitary.POINT_TYPES,
    toolKeys: { i: 'inodoro', d: 'ducha', l: 'lavatorio', p: 'pileta', c: 'camara', a: 'entrada' },
    hints: {
      inodoro: 'Hacé clic junto a un muro del baño para poner el inodoro.',
      bidet: 'Hacé clic junto a un muro del baño para poner el bidet.',
      lavatorio: 'Hacé clic junto a un muro del baño para poner el lavatorio.',
      ducha: 'Hacé clic donde va la ducha.',
      banera: 'Hacé clic junto a un muro para poner la bañera.',
      pileta: 'Hacé clic junto a un muro de la cocina para poner la pileta.',
      lavarropas: 'Hacé clic junto a un muro para poner el lavarropas.',
      lavadero: 'Hacé clic junto a un muro para poner la pileta de lavadero.',
      canilla: 'Hacé clic en un muro exterior para poner una canilla de servicio.',
      entrada: 'Hacé clic donde llega el agua (tanque o medidor). Es una por planta.',
      calentador: 'Hacé clic donde va el calefón o termotanque.',
      camara: 'Hacé clic donde está la cámara de inspección o la columna de desagüe. Es una por planta.',
    },
    points: (level) => level.sanitary.points,
    add: sanitary.addPoint,
    move: sanitary.movePoint,
    remove: sanitary.removePoint,
    snap: (level, type, x, y) => sanitary.snapPosition(level, type, x, y),
    overlay: sanitarySvg,
    icon: sanitaryIcon,
  },
};

for (const n of Object.values(LAYERS)) {
  INSTALLATIONS[n.key] = { key: n.key, label: n.label, types: n.types, toolKeys: n.toolKeys, hints: n.hints, points: n.points, add: n.add, move: n.move, remove: n.remove, snap: n.snap, overlay: n.overlay, icon: n.icon, extraTools: n.extraTools ?? [] };
}
