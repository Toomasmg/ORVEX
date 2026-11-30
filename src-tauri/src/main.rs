// En release no se abre la consola de Windows.
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

fn main() {
    tauri::Builder::default()
        // Diálogo "Guardar como" y escritura del archivo que el usuario elige.
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_fs::init())
        .run(tauri::generate_context!())
        .expect("no se pudo iniciar ORVEX");
}
