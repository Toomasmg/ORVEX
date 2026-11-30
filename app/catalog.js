// Medidas en cm. w = ancho (lado que apoya sobre la pared), d = profundidad, front = zona de uso libre al frente.
// Medidas típicas del mercado argentino; son punto de partida, no un catálogo comercial.
export const PIECES = {
  sofa3: { name: 'Sofá 3 cuerpos', w: 210, d: 92, front: 70, cat: 'tapizado', allow: ['mesaRatona'] },
  sofa2: { name: 'Sofá 2 cuerpos', w: 160, d: 90, front: 70, cat: 'tapizado', allow: ['mesaRatona'] },
  rackTv: { name: 'Rack de TV', w: 160, d: 40, front: 0, cat: 'madera' },
  mesaRatona: { name: 'Mesa ratona', w: 100, d: 55, front: 0, cat: 'madera' },
  sillon: { name: 'Sillón', w: 85, d: 85, front: 55, cat: 'tapizado', allow: ['mesaRatona'], pref: { corner: 20 } },
  biblioteca: { name: 'Biblioteca', w: 90, d: 30, front: 60, tall: true, cat: 'guardado', pref: { win: -1, corner: 15 } },
  aparador: { name: 'Aparador', w: 150, d: 45, front: 70, cat: 'guardado', pref: { corner: 10 } },
  cama1: { name: 'Cama 1 plaza', w: 90, d: 190, front: 70, cat: 'cama', bed: true, pref: { center: true } },
  cama2: { name: 'Cama 2 plazas', w: 140, d: 190, front: 70, cat: 'cama', bed: true, pref: { center: true } },
  cama3: { name: 'Cama Queen', w: 160, d: 200, front: 70, cat: 'cama', bed: true, pref: { center: true } },
  mesaLuz: { name: 'Mesa de luz', w: 45, d: 40, front: 35, cat: 'madera' },
  placard: { name: 'Placard', w: 180, d: 60, front: 80, tall: true, cat: 'guardado', pref: { win: -1, corner: 25 } },
  comoda: { name: 'Cómoda', w: 120, d: 45, front: 70, cat: 'guardado', pref: { corner: 10 } },
  escritorio: { name: 'Escritorio', w: 140, d: 60, front: 90, cat: 'madera', chair: true, pref: { win: 1 } },
  escritorioG: { name: 'Escritorio amplio', w: 160, d: 70, front: 90, cat: 'madera', chair: true, pref: { win: 1 } },
  archivero: { name: 'Archivero', w: 80, d: 45, front: 60, cat: 'guardado', pref: { corner: 10 } },
  mesa4: { name: 'Mesa 4 personas', w: 120, d: 80, front: 0, cat: 'madera', chairs: 4 },
  mesa6: { name: 'Mesa 6 personas', w: 160, d: 90, front: 0, cat: 'madera', chairs: 6 },
  mesa8: { name: 'Mesa 8 personas', w: 200, d: 100, front: 0, cat: 'madera', chairs: 8 },
};

export const USES = {
  living: {
    label: 'Living',
    hint: 'Estar con TV y sillones',
    mainLabel: 'Sofá',
    main: [
      { id: 'sofa3', label: '3 cuerpos (2,10 m)' },
      { id: 'sofa2', label: '2 cuerpos (1,60 m)' },
    ],
    extras: [
      { id: 'sillon', label: 'Sillón', def: true },
      { id: 'biblioteca', label: 'Biblioteca', def: false },
    ],
    occupancy: [20, 40],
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
      { id: 'comoda', label: 'Cómoda', def: false },
      { id: 'escritorio', label: 'Escritorio', def: false },
    ],
    occupancy: [25, 45],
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
  },
};

export const STYLES = {
  nordico: {
    label: 'Nórdico',
    swatch: ['#f3efe8', '#d9c3a0', '#9fb8ad'],
    colors: { tapizado: '#c9d6df', madera: '#e3cba3', guardado: '#f0eadf', cama: '#dfe8e4' },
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
    colors: { tapizado: '#9aa3ad', madera: '#bfa88a', guardado: '#d8d8d8', cama: '#b9c0c9' },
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
    colors: { tapizado: '#8f8a84', madera: '#a58468', guardado: '#7c8085', cama: '#9b9590' },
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
    colors: { tapizado: '#d8b08c', madera: '#c99a6b', guardado: '#e9d3b4', cama: '#e1c3a5' },
    floor: '#f4e9d8',
    tips: [
      'Tonos tierra: terracota, mostaza, beige.',
      'Mucha textura: ratán, lana, cerámica artesanal.',
      'Plantas y luz cálida para dar ambiente.',
    ],
  },
};
