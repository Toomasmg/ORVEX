// Registro de programas: un ambiente nuevo = un archivo acá + una entrada en USES (catalog.js).
import { programLiving } from './living.js';
import { programDormitorio } from './dormitorio.js';
import { programOficina } from './oficina.js';
import { programComedor } from './comedor.js';

export const PROGRAMS = {
  living: programLiving,
  dormitorio: programDormitorio,
  oficina: programOficina,
  comedor: programComedor,
};
