use serde::Serialize;

#[derive(Serialize)]
struct ProbeConfig {
    port: u16,
}

#[tauri::command]
fn probe_config() -> Result<ProbeConfig, String> {
    eprintln!("[probe] probe_config invoked");
    let raw = std::env::var("LAZYGOAL_PROBE_PORT")
        .map_err(|_| "LAZYGOAL_PROBE_PORT is not set".to_string())?;
    let port = raw
        .parse::<u16>()
        .map_err(|_| format!("LAZYGOAL_PROBE_PORT is not a valid port: {raw}"))?;
    if port == 0 {
        return Err("LAZYGOAL_PROBE_PORT must not be zero".to_string());
    }
    Ok(ProbeConfig { port })
}

fn main() {
    eprintln!(
        "[probe] desktop shell starting; LAZYGOAL_PROBE_PORT={:?}",
        std::env::var("LAZYGOAL_PROBE_PORT")
    );
    tauri::Builder::default()
        .setup(|_app| {
            eprintln!("[probe] setup complete");
            Ok(())
        })
        .on_page_load(|_window, payload| {
            eprintln!("[probe] page load: {}", payload.url());
        })
        .invoke_handler(tauri::generate_handler![probe_config])
        .run(tauri::generate_context!())
        .expect("failed to run the LazyGoal desktop probe");
}
