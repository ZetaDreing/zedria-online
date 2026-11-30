// App de admin de Zedria Online: toda la lógica está en la página (React);
// Tauri solo pone la ventana y los permisos para abrir enlaces y guardar respaldos.
#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_fs::init())
        .run(tauri::generate_context!())
        .expect("no se pudo abrir la app de admin de Zedria");
}
