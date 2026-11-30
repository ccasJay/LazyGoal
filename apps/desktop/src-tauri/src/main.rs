mod sidecar;

use serde::Serialize;
use tauri::{Manager, RunEvent, WindowEvent};

use sidecar::{BackendConnection, SidecarSupervisor};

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

#[tauri::command]
fn backend_connection(
    supervisor: tauri::State<'_, SidecarSupervisor>,
) -> Result<BackendConnection, String> {
    supervisor.connection()
}

fn show_main_window(app: &tauri::AppHandle) {
    if let Some(window) = app.get_webview_window("main") {
        let _ = window.show();
        let _ = window.set_focus();
    }
}

fn main() {
    let app = tauri::Builder::default()
        // 单实例必须先注册，第二个实例会聚焦已有窗口而不是再起一个 sidecar。
        .plugin(tauri_plugin_single_instance::init(|app, _argv, _cwd| {
            show_main_window(app);
        }))
        .setup(|app| {
            let supervisor =
                SidecarSupervisor::start(app.handle()).map_err(std::io::Error::other)?;
            app.manage(supervisor);
            Ok(())
        })
        // macOS 惯例：关闭窗口只隐藏，应用与 sidecar 继续运行，Cmd+Q 才退出。
        .on_window_event(|window, event| {
            if let WindowEvent::CloseRequested { api, .. } = event {
                api.prevent_close();
                let _ = window.hide();
            }
        })
        .invoke_handler(tauri::generate_handler![probe_config, backend_connection])
        .build(tauri::generate_context!())
        .expect("failed to build the LazyGoal desktop host");

    app.run(|app_handle, event| match event {
        // `terminate:`（Cmd+Q、系统退出）只发出 `Exit`，程序退出则先发 `ExitRequested`；
        // 两条路径都必须完成同一份优雅关闭。
        RunEvent::ExitRequested { .. } | RunEvent::Exit => {
            if let Some(supervisor) = app_handle.try_state::<SidecarSupervisor>() {
                supervisor.shutdown();
            }
        }
        RunEvent::Reopen { .. } => show_main_window(app_handle),
        _ => {}
    });
}
