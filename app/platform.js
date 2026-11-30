// Adaptador de plataforma: lo que cambia entre la app de escritorio (Tauri) y el navegador de desarrollo.
// El resto del código no pregunta dónde corre; solo usa estas funciones.

const tauri = () => window.__TAURI__;

export const isDesktop = () => Boolean(tauri()?.dialog && tauri()?.fs);

const REVOKE_DELAY_MS = 1000;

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
