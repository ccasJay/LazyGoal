mod sidecar;
#[cfg(target_os = "macos")]
mod system_proxy;

use tauri::{Manager, RunEvent};
#[cfg(target_os = "macos")]
use tauri::WindowEvent;

use sidecar::{BackendConnection, SidecarSupervisor};

#[tauri::command]
fn backend_connection(
    supervisor: tauri::State<'_, SidecarSupervisor>,
) -> Result<BackendConnection, String> {
    supervisor.connection()
}

#[cfg(not(target_os = "linux"))]
#[tauri::command]
fn open_chatgpt_authorization(url: String) -> Result<(), String> {
    let parsed =
        tauri::Url::parse(&url).map_err(|_| "Invalid ChatGPT authorization URL.".to_string())?;
    if parsed.scheme() != "https"
        || parsed.host_str() != Some("auth.openai.com")
        || parsed.port().is_some()
        || !parsed.username().is_empty()
        || parsed.password().is_some()
        || parsed.path() != "/api/accounts/authorize"
        || parsed.fragment().is_some()
    {
        return Err("Invalid ChatGPT authorization URL.".to_string());
    }
    #[cfg(target_os = "macos")]
    let mut browser = std::process::Command::new("/usr/bin/open");
    #[cfg(target_os = "windows")]
    let mut browser = std::process::Command::new("rundll32");
    #[cfg(target_os = "windows")]
    browser.arg("url.dll,FileProtocolHandler");
    let status = browser
        .arg(parsed.as_str())
        .status()
        .map_err(|_| "Could not open the system browser.".to_string())?;
    if !status.success() {
        return Err("Could not open the system browser.".to_string());
    }
    Ok(())
}

#[cfg(target_os = "linux")]
#[tauri::command]
fn open_chatgpt_authorization(url: String) -> Result<(), String> {
    drop(url);
    Err("ChatGPT authorization is unavailable in the Linux desktop preview.".to_string())
}

/// UI harness 的目录选择替身：读取测试写入的当前项目路径。
#[cfg(feature = "ui-harness")]
#[tauri::command]
fn ui_harness_project_directory() -> Result<String, String> {
    let file = std::env::var("LAZYGOAL_UI_HARNESS_PROJECT_FILE")
        .map_err(|_| "LAZYGOAL_UI_HARNESS_PROJECT_FILE is not set".to_string())?;
    let directory = std::fs::read_to_string(&file)
        .map_err(|error| format!("failed to read {file}: {error}"))?;
    let directory = directory.trim();
    if directory.is_empty() {
        return Err(format!("{file} is empty"));
    }
    Ok(directory.to_string())
}

/// UI harness 的应用退出入口，走与 Cmd+Q 相同的关闭路径。
#[cfg(feature = "ui-harness")]
#[tauri::command]
fn ui_harness_quit(app: tauri::AppHandle) {
    app.exit(0);
}

fn show_main_window(app: &tauri::AppHandle) {
    if let Some(window) = app.get_webview_window("main") {
        let _ = window.show();
        let _ = window.set_focus();
    }
}

fn main() {
    let builder = tauri::Builder::default()
        // 单实例必须先注册，第二个实例会聚焦已有窗口而不是再起一个 sidecar。
        .plugin(tauri_plugin_single_instance::init(|app, _argv, _cwd| {
            show_main_window(app);
        }))
        // 项目目录由页面触发系统选择器；插件只暴露目录选择能力。
        .plugin(tauri_plugin_dialog::init());

    #[cfg(feature = "ui-harness")]
    let builder = builder
        .plugin(tauri_plugin_wdio::init())
        .plugin(tauri_plugin_wdio_webdriver::init())
        .invoke_handler(tauri::generate_handler![
            backend_connection,
            open_chatgpt_authorization,
            ui_harness_project_directory,
            ui_harness_quit,
        ]);

    #[cfg(not(feature = "ui-harness"))]
    let builder = builder.invoke_handler(tauri::generate_handler![
        backend_connection,
        open_chatgpt_authorization
    ]);

    let builder = builder
        .setup(|app| {
            let supervisor =
                SidecarSupervisor::start(app.handle()).map_err(std::io::Error::other)?;
            app.manage(supervisor);
            Ok(())
        });

    #[cfg(target_os = "macos")]
    let builder = builder
        // macOS 惯例：关闭窗口只隐藏，应用与 sidecar 继续运行，Cmd+Q 才退出。
        .on_window_event(|window, event| {
            if let WindowEvent::CloseRequested { api, .. } = event {
                api.prevent_close();
                let _ = window.hide();
            }
        });

    let app = builder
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
        #[cfg(target_os = "macos")]
        RunEvent::Reopen { .. } => show_main_window(app_handle),
        _ => {}
    });
}
