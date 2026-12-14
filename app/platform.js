// Adaptador de plataforma: lo que cambia entre la app de escritorio (Tauri) y el navegador de desarrollo.
// El resto del código no pregunta dónde corre; solo usa estas funciones.

const tauri = () => /** @type {any} */ (window).__TAURI__;

export const isDesktop = () => Boolean(tauri()?.dialog && tauri()?.fs);

const REVOKE_DELAY_MS = 1000;

const MAX_FILE_BYTES = 8_000_000; // una casa con un plano de fondo embebido puede pasar de 2 MB

function pickBrowserFile(accept) {
  return new Promise((resolve) => {
    const input = Object.assign(document.createElement('input'), { type: 'file', accept });
    input.addEventListener('change', () => resolve(input.files[0] ?? null));
    input.addEventListener('cancel', () => resolve(null));
    input.click();
  });
}

/** Deja elegir un archivo (cualquier tipo) y devuelve el File, o null si se cancela. Para imágenes y DXF a calcar. */
export const pickFile = (accept) => pickBrowserFile(accept);

// Lee un archivo de texto que la persona elige. Devuelve null si cancela; lanza Error('too-big') si pesa de más.
export async function openTextFile({ filterName, ext }) {
  let text;
  if (isDesktop()) {
    const path = await tauri().dialog.open({ multiple: false, directory: false, filters: [{ name: filterName, extensions: [ext] }] });
    if (!path) return null;
    text = await tauri().fs.readTextFile(path);
  } else {
    const file = await pickBrowserFile(`.${ext}`);
    if (!file) return null;
    if (file.size > MAX_FILE_BYTES) throw new Error('too-big');
    text = await file.text();
  }
  if (text.length > MAX_FILE_BYTES) throw new Error('too-big');
  return text;
}

// Guarda texto en un archivo. En escritorio abre el diálogo "Guardar como"; en el navegador descarga.
// Devuelve { saved:false } si la persona cancela, o { saved:true, path? }.
export async function saveTextFile({ defaultName, text, mime, filterName, ext }) {
  if (isDesktop()) {
    const path = await tauri().dialog.save({
      defaultPath: defaultName,
      filters: [{ name: filterName, extensions: [ext] }],
    });
    if (!path) return { saved: false };
    await tauri().fs.writeTextFile(path, text);
    return { saved: true, path };
  }
  const url = URL.createObjectURL(new Blob([text], { type: mime }));
  Object.assign(document.createElement('a'), { href: url, download: defaultName }).click();
  setTimeout(() => URL.revokeObjectURL(url), REVOKE_DELAY_MS);
  return { saved: true };
}
