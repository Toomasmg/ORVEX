// Catálogo de muebles y artefactos para amoblar la casa: medidas en cm (ancho × fondo), alto para el 3D y color.
// `short` es la sigla que se escribe dentro del mueble en el plano.
export const FURNITURE = {
  cama2: { label: 'Cama doble', group: 'Dormitorio', w: 160, d: 200, h: 50, color: '#c7d2fe', short: 'Cama 2p' },
  cama1: { label: 'Cama simple', group: 'Dormitorio', w: 90, d: 190, h: 50, color: '#c7d2fe', short: 'Cama' },
  mesaLuz: { label: 'Mesa de luz', group: 'Dormitorio', w: 45, d: 40, h: 50, color: '#d6b48c', short: 'ML' },
  placard: { label: 'Placard', group: 'Dormitorio', w: 150, d: 60, h: 220, color: '#d6b48c', short: 'Placard' },
  comoda: { label: 'Cómoda', group: 'Dormitorio', w: 100, d: 45, h: 90, color: '#d6b48c', short: 'Cómoda' },
  sofa3: { label: 'Sillón 3 cuerpos', group: 'Estar', w: 200, d: 90, h: 80, color: '#fca5a5', short: 'Sillón' },
  sofa2: { label: 'Sillón 2 cuerpos', group: 'Estar', w: 150, d: 90, h: 80, color: '#fca5a5', short: 'Sillón' },
  mesaRatona: { label: 'Mesa ratona', group: 'Estar', w: 100, d: 50, h: 40, color: '#d6b48c', short: 'Ratona' },
  tv: { label: 'Mueble de TV', group: 'Estar', w: 160, d: 40, h: 55, color: '#a8a29e', short: 'TV' },
  mesa4: { label: 'Mesa 4 personas', group: 'Comedor', w: 120, d: 80, h: 75, color: '#d6b48c', short: 'Mesa' },
  mesa6: { label: 'Mesa 6 personas', group: 'Comedor', w: 180, d: 90, h: 75, color: '#d6b48c', short: 'Mesa' },
  silla: { label: 'Silla', group: 'Comedor', w: 45, d: 45, h: 90, color: '#e7d3b3', short: '' },
  escritorio: { label: 'Escritorio', group: 'Oficina', w: 140, d: 70, h: 75, color: '#d6b48c', short: 'Escrit.' },
  biblioteca: { label: 'Biblioteca', group: 'Oficina', w: 100, d: 35, h: 200, color: '#d6b48c', short: 'Bibl.' },
  cocina: { label: 'Cocina', group: 'Cocina', w: 60, d: 60, h: 90, color: '#e5e7eb', short: 'Cocina' },
  heladera: { label: 'Heladera', group: 'Cocina', w: 70, d: 70, h: 180, color: '#e5e7eb', short: 'Hel.' },
  mesada: { label: 'Mesada', group: 'Cocina', w: 180, d: 60, h: 90, color: '#d6d3d1', short: 'Mesada' },
  inodoro: { label: 'Inodoro', group: 'Baño', w: 40, d: 70, h: 40, color: '#f5f5f4', short: 'Inod.' },
  lavatorio: { label: 'Lavatorio', group: 'Baño', w: 60, d: 45, h: 85, color: '#f5f5f4', short: 'Lav.' },
  ducha: { label: 'Ducha', group: 'Baño', w: 80, d: 80, h: 10, color: '#bae6fd', short: 'Ducha' },
  banera: { label: 'Bañera', group: 'Baño', w: 170, d: 75, h: 55, color: '#bae6fd', short: 'Bañera' },
  lavarropas: { label: 'Lavarropas', group: 'Lavadero', w: 60, d: 60, h: 85, color: '#e5e7eb', short: 'Lav.' },
};

export const FURNITURE_GROUPS = [...new Set(Object.values(FURNITURE).map((f) => f.group))];
