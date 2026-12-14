// Persistencia local (solo en este navegador). Nunca lanza: si falla, devuelve false/valores vacíos.
import { sanitizeConfig } from './config.js';
import { sanitizePrices } from './budget.js';
import { sanitizeHouse } from './house/model.js';
import { sanitizeEstimateSettings } from './estimate/model.js';

const PROJECTS_KEY = 'orvex.projects.v1';
const LAST_KEY = 'orvex.last.v1';
const PRICES_KEY = 'orvex.prices.v1';
const MAX_PROJECTS = 30;

function read(key, fallback) {
  try {
    return JSON.parse(localStorage.getItem(key)) ?? fallback;
  } catch {
    return fallback;
  }
}

function write(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

export function listProjects() {
  const list = read(PROJECTS_KEY, []);
  return Array.isArray(list) ? list : [];
}

export function saveProject(project) {
  const list = listProjects().filter((p) => p.id !== project.id);
  list.unshift(project);
  return write(PROJECTS_KEY, list.slice(0, MAX_PROJECTS));
}

export const deleteProject = (id) => write(PROJECTS_KEY, listProjects().filter((p) => p.id !== id));
export const saveLast = (cfg) => write(LAST_KEY, cfg);
export const loadLast = () => sanitizeConfig(read(LAST_KEY, null));

export const loadPrices = () => sanitizePrices(read(PRICES_KEY, null));
export const savePrices = (data) => write(PRICES_KEY, sanitizePrices(data));

const ESTIMATE_KEY = 'orvex.estimate.v1';
export const loadEstimateSettings = () => sanitizeEstimateSettings(read(ESTIMATE_KEY, null));
export const saveEstimateSettings = (data) => write(ESTIMATE_KEY, sanitizeEstimateSettings(data));

const HOUSE_KEY = 'orvex.house.v1';
export const loadHouse = () => sanitizeHouse(read(HOUSE_KEY, null));
export const saveHouse = (house) => write(HOUSE_KEY, house);
