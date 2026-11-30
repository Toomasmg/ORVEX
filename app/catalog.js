// Datos del producto. Medidas en cm; sin lógica.
// Medidas típicas del mercado argentino; son un punto de partida, no un catálogo comercial.
//
// Muebles:  h = alto (para la vista 3D), w = ancho (lado que apoya sobre la pared), d = profundidad, front = zona de uso libre al frente,
//           side = espacio libre a cada costado, tall = tapa ventanas, allow = muebles que pueden invadir su zona.

export const PIECES = {
  // Estar
  sofa3: { name: 'Sofá 3 cuerpos', w: 210, d: 92, h: 85, front: 70, cat: 'tapizado', allow: ['mesaRatona'] },
  sofa2: { name: 'Sofá 2 cuerpos', w: 160, d: 90, h: 85, front: 70, cat: 'tapizado', allow: ['mesaRatona'] },
  sofaL: { name: 'Sofá en L', w: 260, d: 160, h: 85, front: 70, cat: 'tapizado', allow: ['mesaRatona'] },
  rackTv: { name: 'Rack de TV', w: 160, d: 40, h: 50, front: 0, cat: 'madera' },
  mesaRatona: { name: 'Mesa ratona', w: 100, d: 55, h: 40, front: 0, cat: 'madera' },
  sillon: { name: 'Sillón', w: 85, d: 85, h: 85, front: 55, cat: 'tapizado', allow: ['mesaRatona'], pref: { corner: 20 } },
  biblioteca: { name: 'Biblioteca', w: 90, d: 30, h: 180, front: 60, tall: true, cat: 'guardado', pref: { win: -1, corner: 15 } },
  aparador: { name: 'Aparador', w: 150, d: 45, h: 90, front: 70, cat: 'guardado', pref: { corner: 10 } },
  // Dormitorio
  cama1: { name: 'Cama 1 plaza', w: 90, d: 190, h: 50, front: 70, cat: 'cama', bed: true, pref: { center: true } },
  cama2: { name: 'Cama 2 plazas', w: 140, d: 190, h: 50, front: 70, cat: 'cama', bed: true, pref: { center: true } },
  cama3: { name: 'Cama Queen', w: 160, d: 200, h: 50, front: 70, cat: 'cama', bed: true, pref: { center: true } },
  mesaLuz: { name: 'Mesa de luz', w: 45, d: 40, h: 50, front: 35, cat: 'madera' },
  placard: { name: 'Placard', w: 180, d: 60, h: 220, front: 80, tall: true, cat: 'guardado', pref: { win: -1, corner: 25 } },
  placardCorredizo: { name: 'Placard corredizo', w: 180, d: 60, h: 220, front: 50, tall: true, cat: 'guardado', pref: { win: -1, corner: 25 } },
  cuna: { name: 'Cuna', w: 65, d: 125, h: 90, front: 60, cat: 'madera', pref: { corner: 15 } },
  comoda: { name: 'Cómoda', w: 120, d: 45, h: 85, front: 70, cat: 'guardado', pref: { corner: 10 } },
  // Oficina
  escritorio: { name: 'Escritorio', w: 140, d: 60, h: 75, front: 90, cat: 'madera', chair: true, pref: { win: 1 } },
  escritorioG: { name: 'Escritorio amplio', w: 160, d: 70, h: 75, front: 90, cat: 'madera', chair: true, pref: { win: 1 } },
  archivero: { name: 'Archivero', w: 80, d: 45, h: 130, front: 60, cat: 'guardado', pref: { corner: 10 } },
  // Comedor
  mesa4: { name: 'Mesa 4 personas', w: 120, d: 80, h: 75, front: 0, cat: 'madera', chairs: 4 },
  mesa6: { name: 'Mesa 6 personas', w: 160, d: 90, h: 75, front: 0, cat: 'madera', chairs: 6 },
  mesa8: { name: 'Mesa 8 personas', w: 200, d: 100, h: 75, front: 0, cat: 'madera', chairs: 8 },
  // Cocina
  pileta: { name: 'Mesada con pileta', w: 120, d: 60, h: 90, front: 90, cat: 'mesada', pref: { win: 1 } },
  cocina60: { name: 'Cocina 60 cm', w: 60, d: 62, h: 90, front: 90, cat: 'electro', pref: { win: -1 } },
  cocina80: { name: 'Cocina 80 cm', w: 80, d: 62, h: 90, front: 90, cat: 'electro', pref: { win: -1 } },
  heladera: { name: 'Heladera', w: 70, d: 70, h: 180, front: 80, tall: true, cat: 'electro', pref: { corner: 20, win: -1 } },
  mesadaTrabajo: { name: 'Mesada de trabajo', w: 80, d: 60, h: 90, front: 90, cat: 'mesada' },
  // Baño
  inodoro: { name: 'Inodoro', w: 40, d: 72, h: 40, front: 60, side: 20, cat: 'sanitario' },
  bidet: { name: 'Bidet', w: 40, d: 58, h: 40, front: 60, side: 15, cat: 'sanitario' },
  lavatorio: { name: 'Lavatorio con mueble', w: 60, d: 45, h: 85, front: 60, cat: 'sanitario' },
  ducha80: { name: 'Ducha 80×80', w: 80, d: 80, h: 12, front: 60, cat: 'sanitario', pref: { corner: 30 } },
  ducha90: { name: 'Ducha 90×90', w: 90, d: 90, h: 12, front: 60, cat: 'sanitario', pref: { corner: 30 } },
  banera: { name: 'Bañera 170×70', w: 170, d: 70, h: 55, front: 60, cat: 'sanitario', pref: { corner: 20 } },
  lavarropas: { name: 'Lavarropas', w: 60, d: 60, h: 85, front: 70, cat: 'electro', pref: { corner: 15 } },
  // Lavadero
  piletaLavar: { name: 'Pileta de lavar', w: 60, d: 50, h: 90, front: 70, cat: 'sanitario' },
  piletaLavarG: { name: 'Pileta de lavar doble', w: 100, d: 55, h: 90, front: 70, cat: 'sanitario' },
  secarropas: { name: 'Secarropas', w: 60, d: 60, h: 85, front: 70, cat: 'electro', pref: { corner: 15 } },
  estante: { name: 'Estantería', w: 90, d: 35, h: 180, front: 60, tall: true, cat: 'guardado', pref: { win: -1, corner: 15 } },
};

// Esquinas posibles para el recorte de un ambiente en L.
export const CORNERS = {
  NW: 'Arriba a la izquierda',
  NE: 'Arriba a la derecha',
  SW: 'Abajo a la izquierda',
  SE: 'Abajo a la derecha',
};

const door = (pos = 30, width = 80) => ({ type: 'door', wall: 'S', pos, width });
const windowN = (pos, width) => ({ type: 'window', wall: 'N', pos, width });

// Ambientes. `defaults` = medidas y aberturas que se cargan al elegirlo (en cm), mientras no se hayan tocado.
export const USES = {
  living: {
    label: 'Living',
    hint: 'Estar con TV y sillones',
    mainLabel: 'Sofá',
    main: [
      { id: 'sofa3', label: '3 cuerpos (2,10 m)' },
      { id: 'sofa2', label: '2 cuerpos (1,60 m)' },
      { id: 'sofaL', label: 'En L con chaise (2,60 × 1,60 m)' },
    ],
    extras: [
      { id: 'sillon', label: 'Sillón', def: true },
      { id: 'biblioteca', label: 'Biblioteca', def: false },
    ],
    occupancy: [20, 40],
    defaults: { room: { w: 420, l: 360 }, openings: [door(), windowN(130, 160)] },
  },
  dormitorio: {
    label: 'Dormitorio',
    hint: 'Cama, guardado y descanso',
    mainLabel: 'Cama',
    main: [
      { id: 'cama1', label: '1 plaza (0,90 × 1,90)' },
      { id: 'cama2', label: '2 plazas (1,40 × 1,90)' },
      { id: 'cama3', label: 'Queen (1,60 × 2,00)' },
    ],
    defMain: 'cama2',
    extras: [
      { id: 'mesaLuz', label: 'Dos mesas de luz', def: true },
      { id: 'placard', label: 'Placard', def: true },
      { id: 'placardCorredizo', label: 'Placard corredizo (puertas que no abren)', def: false },
      { id: 'cuna', label: 'Cuna', def: false },
      { id: 'comoda', label: 'Cómoda', def: false },
      { id: 'escritorio', label: 'Escritorio', def: false },
    ],
    occupancy: [25, 45],
    defaults: { room: { w: 360, l: 320 }, openings: [door(), windowN(100, 120)] },
  },
  oficina: {
    label: 'Oficina en casa',
    hint: 'Escritorio y guardado',
    mainLabel: 'Escritorio',
    main: [
      { id: 'escritorio', label: 'Estándar (1,40 m)' },
      { id: 'escritorioG', label: 'Amplio (1,60 m)' },
    ],
    extras: [
      { id: 'biblioteca', label: 'Biblioteca', def: true },
      { id: 'archivero', label: 'Archivero', def: false },
      { id: 'sillon', label: 'Sillón de lectura', def: false },
    ],
    occupancy: [15, 40],
    defaults: { room: { w: 320, l: 280 }, openings: [door(), windowN(80, 120)] },
  },
  comedor: {
    label: 'Comedor',
    hint: 'Mesa con sillas',
    mainLabel: 'Mesa',
    main: [
      { id: 'mesa4', label: '4 personas (1,20 × 0,80)' },
      { id: 'mesa6', label: '6 personas (1,60 × 0,90)' },
      { id: 'mesa8', label: '8 personas (2,00 × 1,00)' },
    ],
    defMain: 'mesa4',
    extras: [
      { id: 'aparador', label: 'Aparador', def: true },
      { id: 'biblioteca', label: 'Vitrina / biblioteca', def: false },
    ],
    occupancy: [20, 45],
    defaults: { room: { w: 400, l: 340 }, openings: [door(), windowN(120, 140)] },
  },
  cocina: {
    label: 'Cocina',
    hint: 'Mesada, cocina y heladera',
    mainLabel: 'Cocina',
    main: [
      { id: 'cocina60', label: '60 cm' },
      { id: 'cocina80', label: '80 cm' },
    ],
    defMain: 'cocina60',
    extras: [
      { id: 'heladera', label: 'Heladera', def: true },
      { id: 'mesadaTrabajo', label: 'Mesada de trabajo', def: false },
    ],
    occupancy: [25, 55],
    defaults: { room: { w: 300, l: 260 }, openings: [door(), windowN(90, 120)] },
  },
  bano: {
    label: 'Baño',
    hint: 'Inodoro, lavatorio y ducha',
    mainLabel: 'Ducha o bañera',
    main: [
      { id: 'ducha80', label: 'Ducha 80 × 80' },
      { id: 'ducha90', label: 'Ducha 90 × 90' },
      { id: 'banera', label: 'Bañera 170 × 70' },
    ],
    defMain: 'ducha80',
    extras: [
      { id: 'bidet', label: 'Bidet', def: true },
      { id: 'lavarropas', label: 'Lavarropas', def: false },
    ],
    occupancy: [30, 65],
    defaults: { room: { w: 220, l: 240 }, openings: [door(20, 70), windowN(70, 50)] },
  },
  lavadero: {
    label: 'Lavadero',
    hint: 'Pileta, lavarropas y estante',
    mainLabel: 'Pileta de lavar',
    main: [
      { id: 'piletaLavar', label: 'Simple (0,60 m)' },
      { id: 'piletaLavarG', label: 'Doble (1,00 m)' },
    ],
    defMain: 'piletaLavar',
    extras: [
      { id: 'lavarropas', label: 'Lavarropas', def: true },
      { id: 'secarropas', label: 'Secarropas', def: false },
      { id: 'estante', label: 'Estantería', def: true },
    ],
    occupancy: [25, 55],
    defaults: { room: { w: 200, l: 240 }, openings: [door(20, 70), windowN(60, 90)] },
  },
};

export const STYLES = {
  nordico: {
    label: 'Nórdico',
    swatch: ['#f3efe8', '#d9c3a0', '#9fb8ad'],
    colors: {
      tapizado: '#c9d6df', madera: '#e3cba3', guardado: '#f0eadf', cama: '#dfe8e4',
      sanitario: '#f4f6f8', mesada: '#d9d3c7', electro: '#cfd4d9',
    },
    floor: '#f6f1e7',
    tips: [
      'Paredes en blanco cálido o gris muy claro.',
      'Pisos de madera clara; textiles en lino y algodón.',
      'Un solo color de acento (verde salvia o azul tiza).',
    ],
  },
  moderno: {
    label: 'Moderno',
    swatch: ['#e6e6e6', '#3b3f45', '#c0504d'],
    colors: {
      tapizado: '#9aa3ad', madera: '#bfa88a', guardado: '#d8d8d8', cama: '#b9c0c9',
      sanitario: '#f1f2f4', mesada: '#8f959c', electro: '#b9bec4',
    },
    floor: '#eceae6',
    tips: [
      'Paleta neutra (gris, negro, blanco) con un color fuerte puntual.',
      'Líneas rectas, poco ornamento, guardado cerrado.',
      'Iluminación indirecta y focos dirigidos.',
    ],
  },
  industrial: {
    label: 'Industrial',
    swatch: ['#8a8d91', '#5a4a3e', '#d0a85c'],
    colors: {
      tapizado: '#8f8a84', madera: '#a58468', guardado: '#7c8085', cama: '#9b9590',
      sanitario: '#e9e9ea', mesada: '#6f7378', electro: '#8d9095',
    },
    floor: '#e8e4de',
    tips: [
      'Cemento alisado o microcemento en paredes o pisos.',
      'Metal negro, madera oscura, cuero.',
      'Luminarias de aspecto fabril y bombitas vistas.',
    ],
  },
  calido: {
    label: 'Cálido',
    swatch: ['#e9d3b4', '#b8704a', '#6b8f71'],
    colors: {
      tapizado: '#d8b08c', madera: '#c99a6b', guardado: '#e9d3b4', cama: '#e1c3a5',
      sanitario: '#f6efe6', mesada: '#c9a27a', electro: '#d8c8b4',
    },
    floor: '#f4e9d8',
    tips: [
      'Tonos tierra: terracota, mostaza, beige.',
      'Mucha textura: ratán, lana, cerámica artesanal.',
      'Plantas y luz cálida para dar ambiente.',
    ],
  },
};
