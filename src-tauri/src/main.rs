// En release no se abre la consola de Windows.
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

fn main() {
    tauri::Builder::default()
        // Diálogo "Guardar como" y escritura del archivo que el usuario elige.
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_fs::init())
        // Actualizaciones firmadas desde GitHub Releases y reinicio al terminar de instalar.
        .plugin(tauri_plugin_updater::Builder::new().build())
        .plugin(tauri_plugin_process::init())
        .run(tauri::generate_context!())
        .expect("no se pudo iniciar ORVEX");
}
