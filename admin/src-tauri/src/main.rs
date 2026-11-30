// En Windows (versión final) no abre una consola aparte
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

fn main() {
    zedria_admin_lib::run()
}
