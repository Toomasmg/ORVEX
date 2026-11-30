// Enlace compartible: lleva solo la configuración (medidas, aberturas, opciones), no las ediciones.
// Solo tiene sentido en el navegador: la app de escritorio no tiene una dirección que compartir.
import { encodeCfg, decodeCfg } from '../config.js';
import { isDesktop } from '../platform.js';
import { state } from '../state.js';
import { $, say } from './dom.js';

const PREFIX = '#p=';

// Configuración que viene en el enlace actual, o null.
export const configFromLocation = () => (location.hash.startsWith(PREFIX) ? decodeCfg(location.hash.slice(PREFIX.length)) : null);

export function initShare() {
  const btn = $('#share-btn');
  if (isDesktop()) { btn.hidden = true; return; }
  btn.addEventListener('click', async () => {
    const url = `${location.origin}${location.pathname}${PREFIX}${encodeCfg(state.cfg)}`;
    try {
      await navigator.clipboard.writeText(url);
      say('Enlace copiado. Quien lo abra verá las mismas medidas y opciones.');
    } catch {
      window.prompt('Copiá este enlace:', url);
    }
  });
}
