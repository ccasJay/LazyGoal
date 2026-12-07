//! Sidecar 进程监管：启动握手、重启退避、日志与优雅关闭。
//!
//! Rust 只承担进程边界：生成一次性令牌，从 stdin 发送启动命令，按 stdout 的
//! READY / CLOSED 行推进状态，把 stderr 与生命周期事件写入日志。页面通过
//! `backend_connection` 命令读取当前连接，不直接接触子进程。业务请求仍由页面
//! 直接发往 sidecar 的 HTTP 端口。

use std::fs::{self, File, OpenOptions};
use std::io::{BufRead, BufReader, Read, Write};
use std::path::{Path, PathBuf};
use std::process::{Child, ChildStdin, Command, Stdio};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::mpsc::{self, Receiver, RecvTimeoutError};
use std::sync::{Arc, Mutex, MutexGuard};
use std::thread::{self, JoinHandle};
use std::time::{Duration, Instant, SystemTime, UNIX_EPOCH};

use base64::engine::general_purpose::URL_SAFE_NO_PAD;
use base64::Engine as _;
use rand::RngCore;
use serde::{Deserialize, Serialize};
use tauri::{AppHandle, Emitter, Manager};

/// 控制协议版本；必须与 `apps/goal-server/src/desktop-sidecar.ts` 精确一致。
const SIDECAR_PROTOCOL: u32 = 1;
/// 就绪行前缀；stdout 的其它行不参与握手。
const SIDECAR_READY_PREFIX: &str = "LAZYGOAL_SIDECAR_READY ";
/// 关闭完成行；只在 READY 之后出现。
const SIDECAR_CLOSED_LINE: &str = "LAZYGOAL_SIDECAR_CLOSED";
/// 状态事件名；页面据此感知 starting / ready / restarting / failed。
const STATUS_EVENT: &str = "backend://status";
/// 启动握手超时；超时后结束进程并按失败处理。
const STARTUP_TIMEOUT: Duration = Duration::from_secs(20);
/// 优雅关闭超时；超时后强制结束进程。
const SHUTDOWN_TIMEOUT: Duration = Duration::from_secs(10);
/// 日志轮转阈值；超过后保留一份 `sidecar.log.1`。
const LOG_ROTATE_BYTES: u64 = 10 * 1024 * 1024;
/// 等待子进程状态与关闭请求的轮询间隔。
const POLL_INTERVAL: Duration = Duration::from_millis(50);
/// 单条 stdout 行的上限；超过视为协议异常，不再转发。
const MAX_LINE_BYTES: usize = 64 * 1024;

/// 允许访问 sidecar 的页面源；开发源与生产源并存，未列出的来源由 sidecar 拒绝。
const ALLOWED_ORIGINS: &str = "tauri://localhost,http://127.0.0.1:1430";

/// 后端状态；与页面展示一一对应。
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum BackendState {
    /// 正在启动或等待 READY。
    Starting,
    /// 已就绪，`backend_connection` 可用。
    Ready,
    /// 非预期终止后等待下一次启动。
    Restarting,
    /// 重启预算耗尽或启动失败，需要用户手动重试。
    Failed,
}

/// 推送给页面的后端状态投影。
#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct BackendStatus {
    /// 当前状态。
    pub state: BackendState,
    /// 当前启动实例标识；尚未就绪时为空。
    pub host_epoch: Option<String>,
    /// 当前监听端口；尚未就绪时为空。
    pub port: Option<u16>,
    /// 最近一次失败原因；与状态同时展示，不回显令牌。
    pub error: Option<String>,
}

/// `backend_connection` 命令返回值。
#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct BackendConnection {
    /// sidecar 的 HTTP 根地址，例如 `http://127.0.0.1:54321`。
    pub base_url: String,
    /// 本次启动生成的 Bearer 令牌。
    pub access_token: String,
    /// 本次启动实例标识；重启后变化。
    pub host_epoch: String,
    /// Linux 启动预览不提供项目与执行接口。
    #[cfg(target_os = "linux")]
    pub linux_preview: bool,
}

struct RuntimeState {
    state: BackendState,
    connection: Option<BackendConnection>,
    port: Option<u16>,
    error: Option<String>,
}

#[derive(Debug)]
struct SidecarPaths {
    /// Node 可执行文件；开发使用 PATH 中的 `node`，打包使用随包运行时。
    node: PathBuf,
    /// sidecar 入口脚本。
    script: PathBuf,
}

/// sidecar 监管句柄；由 Tauri 作为托管状态持有。
pub struct SidecarSupervisor {
    runtime: Arc<Mutex<RuntimeState>>,
    shutdown: Arc<AtomicBool>,
    thread: Mutex<Option<JoinHandle<()>>>,
}

impl SidecarSupervisor {
    /// 创建监管者并立即启动一次 sidecar。
    ///
    /// @param app - Tauri 应用句柄，用于解析打包路径与推送状态事件。
    /// @returns 可用于读取连接和关闭的监管句柄。
    /// @throws 路径或日志无法准备时返回错误，交给启动流程中断应用。
    pub fn start(app: &AppHandle) -> Result<Self, String> {
        let paths = resolve_paths(app)?;
        let log = Arc::new(Mutex::new(SidecarLog::open(app)?));
        let runtime = Arc::new(Mutex::new(RuntimeState {
            state: BackendState::Starting,
            connection: None,
            port: None,
            error: None,
        }));
        let shutdown = Arc::new(AtomicBool::new(false));
        let thread = {
            let app = app.clone();
            let runtime = Arc::clone(&runtime);
            let shutdown = Arc::clone(&shutdown);
            let log = Arc::clone(&log);
            thread::Builder::new()
                .name("lazygoal-sidecar".to_string())
                .spawn(move || supervise(app, runtime, shutdown, log, paths))
                .map_err(|error| format!("failed to start the sidecar supervisor: {error}"))?
        };
        Ok(Self {
            runtime,
            shutdown,
            thread: Mutex::new(Some(thread)),
        })
    }

    /// 读取当前可用的连接。
    ///
    /// @returns 仅在 READY 之后返回连接；其它状态返回稳定的 `backend_not_ready` 或最近失败原因。
    pub fn connection(&self) -> Result<BackendConnection, String> {
        let guard = lock(&self.runtime);
        match (&guard.state, &guard.connection) {
            (BackendState::Ready, Some(connection)) => Ok(connection.clone()),
            _ => Err(guard
                .error
                .clone()
                .unwrap_or_else(|| "backend_not_ready".to_string())),
        }
    }

    /// 请求关闭并按协议等待子进程结束；可重复调用。
    pub fn shutdown(&self) {
        self.shutdown.store(true, Ordering::SeqCst);
        let handle = lock(&self.thread).take();
        if let Some(handle) = handle {
            let _ = handle.join();
        }
    }
}

/// 一次 sidecar 会话的结束方式。
enum SessionOutcome {
    /// 收到了关闭请求并按协议退出。
    Shutdown,
    /// 启动失败或非预期退出；需要按退避策略重启。
    Stopped { detail: String },
}

/// 读取 READY 的结果。
enum ReadyOutcome {
    Ready { port: u16 },
    Shutdown,
    Failed { detail: String },
}

/// 运行阶段的结束方式。
enum RunOutcome {
    Shutdown,
    Exited { detail: String },
}

/// stdout 协议行分类。
#[derive(Debug, PartialEq, Eq)]
enum StdoutLine {
    Ready { port: u16, pid: u32 },
    Closed,
    Ignored,
    Malformed(&'static str),
}

#[derive(Debug, Deserialize)]
struct ReadyPayload {
    protocol: u32,
    port: u16,
    pid: u32,
}

fn supervise(
    app: AppHandle,
    runtime: Arc<Mutex<RuntimeState>>,
    shutdown: Arc<AtomicBool>,
    log: Arc<Mutex<SidecarLog>>,
    paths: SidecarPaths,
) {
    let mut failures: u32 = 0;
    loop {
        if shutdown.load(Ordering::SeqCst) {
            return;
        }
        let token = generate_token();
        let epoch = random_base64url(12);
        log_line(&log, &format!("starting sidecar (epoch {epoch})"));
        publish_state(&app, &runtime, BackendState::Starting, None, None, None);

        let detail = match run_once(&app, &runtime, &shutdown, &log, &paths, &token, &epoch) {
            SessionOutcome::Shutdown => {
                log_line(&log, "sidecar stopped by shutdown request");
                return;
            }
            SessionOutcome::Stopped { detail } => detail,
        };

        log_line(&log, &format!("sidecar stopped unexpectedly: {detail}"));
        failures += 1;
        match restart_delay(failures) {
            Some(delay) => {
                log_line(&log, &format!("restarting sidecar in {}s", delay.as_secs()));
                publish_state(&app, &runtime, BackendState::Restarting, None, None, Some(detail));
                if sleep_interruptible(&shutdown, delay) {
                    return;
                }
            }
            None => {
                log_line(&log, "sidecar restart budget exhausted");
                publish_state(&app, &runtime, BackendState::Failed, None, None, Some(detail));
                return;
            }
        }
    }
}

fn run_once(
    app: &AppHandle,
    runtime: &Mutex<RuntimeState>,
    shutdown: &AtomicBool,
    log: &Arc<Mutex<SidecarLog>>,
    paths: &SidecarPaths,
    token: &str,
    epoch: &str,
) -> SessionOutcome {
    let mut child = match spawn_child(paths) {
        Ok(child) => child,
        Err(error) => {
            return SessionOutcome::Stopped {
                detail: format!("spawn failed: {error}"),
            }
        }
    };

    let mut stdin = match child.stdin.take() {
        Some(stdin) => stdin,
        None => {
            terminate(&mut child);
            return SessionOutcome::Stopped {
                detail: "sidecar stdin is unavailable".to_string(),
            };
        }
    };

    let (sender, receiver) = mpsc::channel();
    if let Some(stdout) = child.stdout.take() {
        spawn_line_reader(stdout, sender, Arc::clone(log));
    }
    if let Some(stderr) = child.stderr.take() {
        spawn_stderr_reader(stderr, Arc::clone(log));
    }

    if let Err(error) = write_line(&mut stdin, &start_command(token)) {
        terminate(&mut child);
        return SessionOutcome::Stopped {
            detail: format!("start command failed: {error}"),
        };
    }

    let port = match await_ready(&mut child, &receiver, shutdown, log) {
        ReadyOutcome::Ready { port } => port,
        ReadyOutcome::Shutdown => {
            close_gracefully(&mut child, stdin, &receiver, log);
            return SessionOutcome::Shutdown;
        }
        ReadyOutcome::Failed { detail } => {
            terminate(&mut child);
            return SessionOutcome::Stopped { detail };
        }
    };

    log_line(log, &format!("sidecar ready on port {port}"));
    publish_state(
        app,
        runtime,
        BackendState::Ready,
        Some(BackendConnection {
            base_url: format!("http://127.0.0.1:{port}"),
            access_token: token.to_string(),
            host_epoch: epoch.to_string(),
            #[cfg(target_os = "linux")]
            linux_preview: true,
        }),
        Some(port),
        None,
    );

    match await_running(&mut child, &receiver, shutdown, log) {
        RunOutcome::Shutdown => {
            close_gracefully(&mut child, stdin, &receiver, log);
            SessionOutcome::Shutdown
        }
        RunOutcome::Exited { detail } => SessionOutcome::Stopped { detail },
    }
}

fn spawn_child(paths: &SidecarPaths) -> std::io::Result<Child> {
    let mut command = Command::new(&paths.node);
    command
        .arg("--disable-warning=ExperimentalWarning")
        .arg(&paths.script)
        .env("LAZYGOAL_ALLOWED_ORIGINS", ALLOWED_ORIGINS)
        .stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped());
    if let Some(parent) = paths.script.parent() {
        command.current_dir(parent);
    }
    #[cfg(target_os = "macos")]
    crate::system_proxy::apply_macos_system_proxy(&mut command);
    command.spawn()
}

fn spawn_line_reader<R: Read + Send + 'static>(
    reader: R,
    sender: mpsc::Sender<String>,
    log: Arc<Mutex<SidecarLog>>,
) {
    thread::spawn(move || {
        let mut reader = BufReader::new(reader);
        loop {
            let mut line = String::new();
            match reader.read_line(&mut line) {
                Ok(0) => return,
                Ok(_) => {
                    if line.len() > MAX_LINE_BYTES {
                        log_line(&log, "stdout line exceeds the protocol limit");
                        continue;
                    }
                    if sender.send(line).is_err() {
                        return;
                    }
                }
                Err(error) => {
                    log_line(&log, &format!("stdout read failed: {error}"));
                    return;
                }
            }
        }
    });
}

fn spawn_stderr_reader<R: Read + Send + 'static>(reader: R, log: Arc<Mutex<SidecarLog>>) {
    thread::spawn(move || {
        for line in BufReader::new(reader).lines() {
            match line {
                Ok(line) => log_line(&log, line.trim_end()),
                Err(error) => {
                    log_line(&log, &format!("stderr read failed: {error}"));
                    return;
                }
            }
        }
    });
}

fn write_line(stdin: &mut ChildStdin, line: &str) -> std::io::Result<()> {
    writeln!(stdin, "{line}")?;
    stdin.flush()
}

fn await_ready(
    child: &mut Child,
    receiver: &Receiver<String>,
    shutdown: &AtomicBool,
    log: &Arc<Mutex<SidecarLog>>,
) -> ReadyOutcome {
    let deadline = Instant::now() + STARTUP_TIMEOUT;
    loop {
        if shutdown.load(Ordering::SeqCst) {
            return ReadyOutcome::Shutdown;
        }
        match child.try_wait() {
            Ok(Some(status)) => {
                return ReadyOutcome::Failed {
                    detail: format!("exited before ready ({status})"),
                }
            }
            Ok(None) => {}
            Err(error) => {
                return ReadyOutcome::Failed {
                    detail: format!("wait failed before ready: {error}"),
                }
            }
        }

        let remaining = deadline.saturating_duration_since(Instant::now());
        if remaining.is_zero() {
            return ReadyOutcome::Failed {
                detail: "startup timed out".to_string(),
            };
        }

        match receiver.recv_timeout(remaining.min(POLL_INTERVAL)) {
            Ok(line) => match classify_stdout_line(&line) {
                StdoutLine::Ready { port, .. } => return ReadyOutcome::Ready { port },
                StdoutLine::Closed => {
                    return ReadyOutcome::Failed {
                        detail: "closed before ready".to_string(),
                    }
                }
                StdoutLine::Malformed(reason) => {
                    log_line(log, &format!("ignored stdout line ({reason})"));
                }
                StdoutLine::Ignored => log_line(log, &format!("stdout: {}", line.trim_end())),
            },
            Err(RecvTimeoutError::Timeout) => {}
            Err(RecvTimeoutError::Disconnected) => thread::sleep(POLL_INTERVAL),
        }
    }
}

fn await_running(
    child: &mut Child,
    receiver: &Receiver<String>,
    shutdown: &AtomicBool,
    log: &Arc<Mutex<SidecarLog>>,
) -> RunOutcome {
    loop {
        if shutdown.load(Ordering::SeqCst) {
            return RunOutcome::Shutdown;
        }
        match child.try_wait() {
            Ok(Some(status)) => {
                return RunOutcome::Exited {
                    detail: format!("exit status {status}"),
                }
            }
            Ok(None) => {}
            Err(error) => {
                return RunOutcome::Exited {
                    detail: format!("wait failed: {error}"),
                }
            }
        }

        match receiver.recv_timeout(POLL_INTERVAL) {
            Ok(line) => match classify_stdout_line(&line) {
                StdoutLine::Closed => log_line(log, "sidecar reported CLOSED"),
                StdoutLine::Ready { .. } => log_line(log, "ignored duplicate READY"),
                StdoutLine::Malformed(reason) => {
                    log_line(log, &format!("ignored stdout line ({reason})"));
                }
                StdoutLine::Ignored => log_line(log, &format!("stdout: {}", line.trim_end())),
            },
            Err(RecvTimeoutError::Timeout) => {}
            Err(RecvTimeoutError::Disconnected) => thread::sleep(POLL_INTERVAL),
        }
    }
}

fn close_gracefully(
    child: &mut Child,
    mut stdin: ChildStdin,
    receiver: &Receiver<String>,
    log: &Arc<Mutex<SidecarLog>>,
) {
    if let Err(error) = write_line(&mut stdin, &shutdown_command()) {
        log_line(log, &format!("shutdown command failed: {error}"));
    }
    // 关闭 stdin 同时作为 EOF 关闭信号，sidecar 两条路径都收敛到同一关闭入口。
    drop(stdin);

    let deadline = Instant::now() + SHUTDOWN_TIMEOUT;
    let mut closed = false;
    loop {
        match child.try_wait() {
            Ok(Some(status)) => {
                log_line(
                    log,
                    &format!("sidecar exited ({status}), closed line seen: {closed}"),
                );
                return;
            }
            Ok(None) => {}
            Err(error) => {
                log_line(log, &format!("wait failed during shutdown: {error}"));
                break;
            }
        }

        let remaining = deadline.saturating_duration_since(Instant::now());
        if remaining.is_zero() {
            break;
        }
        match receiver.recv_timeout(remaining.min(POLL_INTERVAL)) {
            Ok(line) => {
                if classify_stdout_line(&line) == StdoutLine::Closed {
                    closed = true;
                }
            }
            Err(RecvTimeoutError::Timeout) => {}
            Err(RecvTimeoutError::Disconnected) => thread::sleep(POLL_INTERVAL),
        }
    }

    log_line(log, "shutdown timed out; killing sidecar");
    terminate(child);
}

fn terminate(child: &mut Child) {
    let _ = child.kill();
    let _ = child.wait();
}

fn sleep_interruptible(shutdown: &AtomicBool, duration: Duration) -> bool {
    let deadline = Instant::now() + duration;
    loop {
        if shutdown.load(Ordering::SeqCst) {
            return true;
        }
        let remaining = deadline.saturating_duration_since(Instant::now());
        if remaining.is_zero() {
            return false;
        }
        thread::sleep(remaining.min(POLL_INTERVAL));
    }
}

fn publish_state(
    app: &AppHandle,
    runtime: &Mutex<RuntimeState>,
    state: BackendState,
    connection: Option<BackendConnection>,
    port: Option<u16>,
    error: Option<String>,
) {
    let status = {
        let mut guard = lock(runtime);
        guard.state = state;
        guard.connection = connection;
        guard.port = port;
        guard.error = error;
        BackendStatus {
            state: guard.state,
            host_epoch: guard
                .connection
                .as_ref()
                .map(|connection| connection.host_epoch.clone()),
            port: guard.port,
            error: guard.error.clone(),
        }
    };
    let _ = app.emit(STATUS_EVENT, status);
}

fn classify_stdout_line(line: &str) -> StdoutLine {
    let line = line.trim_end_matches(['\r', '\n']);
    if line == SIDECAR_CLOSED_LINE {
        return StdoutLine::Closed;
    }
    let Some(raw) = line.strip_prefix(SIDECAR_READY_PREFIX) else {
        return StdoutLine::Ignored;
    };
    let payload: ReadyPayload = match serde_json::from_str(raw) {
        Ok(payload) => payload,
        Err(_) => return StdoutLine::Malformed("invalid ready payload"),
    };
    if payload.protocol != SIDECAR_PROTOCOL {
        return StdoutLine::Malformed("unsupported ready protocol");
    }
    if payload.port == 0 {
        return StdoutLine::Malformed("invalid ready port");
    }
    StdoutLine::Ready {
        port: payload.port,
        pid: payload.pid,
    }
}

/// 非预期终止后的重启延迟；超过 5 次返回 `None` 进入 failed。
fn restart_delay(failures: u32) -> Option<Duration> {
    match failures {
        1 => Some(Duration::from_secs(1)),
        2 => Some(Duration::from_secs(2)),
        3 => Some(Duration::from_secs(4)),
        4 => Some(Duration::from_secs(8)),
        5 => Some(Duration::from_secs(16)),
        _ => None,
    }
}

fn start_command(token: &str) -> String {
    serde_json::json!({
        "kind": "start",
        "protocol": SIDECAR_PROTOCOL,
        "token": token,
    })
    .to_string()
}

fn shutdown_command() -> String {
    serde_json::json!({ "kind": "shutdown" }).to_string()
}

fn generate_token() -> String {
    random_base64url(32)
}

/// 生成 32 字节 base64url 令牌；只经 stdin 交付给 sidecar。
fn random_base64url(bytes: usize) -> String {
    let mut buffer = vec![0u8; bytes];
    rand::thread_rng().fill_bytes(&mut buffer);
    URL_SAFE_NO_PAD.encode(buffer)
}

fn resolve_paths(app: &AppHandle) -> Result<SidecarPaths, String> {
    if cfg!(debug_assertions) {
        let manifest = Path::new(env!("CARGO_MANIFEST_DIR"));
        let script = manifest.join("../../goal-server/build/sidecar/desktop-sidecar.mjs");
        let script = script.canonicalize().map_err(|_| {
            format!(
                "sidecar entry not found at {}; run `npm --prefix apps/goal-server run build:sidecar` first",
                script.display()
            )
        })?;
        return Ok(SidecarPaths {
            node: PathBuf::from("node"),
            script,
        });
    }

    let resources = app
        .path()
        .resource_dir()
        .map_err(|error| format!("failed to resolve the resource directory: {error}"))?;
    let executable =
        std::env::current_exe().map_err(|error| format!("failed to resolve the app binary: {error}"))?;
    packaged_paths(&resources, &executable)
}

/// 打包形态的入口与 Node 运行时；两个文件都必须随包存在。
fn packaged_paths(resources: &Path, executable: &Path) -> Result<SidecarPaths, String> {
    let script = resources.join("sidecar").join("desktop-sidecar.mjs");
    if !script.is_file() {
        return Err(format!("bundled sidecar entry is missing at {}", script.display()));
    }
    let node = executable
        .parent()
        .ok_or_else(|| "the app binary has no parent directory".to_string())?
        .join("lazygoal-node");
    if !node.is_file() {
        return Err(format!("bundled Node runtime is missing at {}", node.display()));
    }
    Ok(SidecarPaths { node, script })
}

fn log_directory(_app: &AppHandle) -> Result<PathBuf, String> {
    // UI harness 构建把日志放进本轮产物目录，默认构建仍写用户日志目录。
    #[cfg(feature = "ui-harness")]
    if let Some(directory) = std::env::var_os("LAZYGOAL_DESKTOP_LOG_DIR") {
        return Ok(PathBuf::from(directory));
    }
    #[cfg(target_os = "macos")]
    {
        let home = std::env::var_os("HOME")
            .ok_or_else(|| "HOME is not set; cannot resolve the sidecar log".to_string())?;
        Ok(PathBuf::from(home).join("Library").join("Logs").join("LazyGoal"))
    }
    #[cfg(not(target_os = "macos"))]
    _app.path().app_log_dir().map_err(|error| format!("failed to resolve the sidecar log directory: {error}"))
}

struct SidecarLog {
    file: File,
}

impl SidecarLog {
    fn open(app: &AppHandle) -> Result<Self, String> {
        let directory = log_directory(app)?;
        fs::create_dir_all(&directory)
            .map_err(|error| format!("failed to create {}: {error}", directory.display()))?;
        let path = directory.join("sidecar.log");
        if let Ok(metadata) = fs::metadata(&path) {
            if metadata.len() >= LOG_ROTATE_BYTES {
                let rotated = directory.join("sidecar.log.1");
                let _ = fs::remove_file(&rotated);
                let _ = fs::rename(&path, &rotated);
            }
        }
        let file = OpenOptions::new()
            .create(true)
            .append(true)
            .open(&path)
            .map_err(|error| format!("failed to open {}: {error}", path.display()))?;
        Ok(Self { file })
    }

    fn write(&mut self, message: &str) {
        let millis = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .map(|value| value.as_millis())
            .unwrap_or_default();
        let _ = writeln!(self.file, "{millis} {message}");
        let _ = self.file.flush();
        eprintln!("[sidecar] {message}");
    }
}

fn log_line(log: &Arc<Mutex<SidecarLog>>, message: &str) {
    lock(log).write(message);
}

fn lock<T>(mutex: &Mutex<T>) -> MutexGuard<'_, T> {
    match mutex.lock() {
        Ok(guard) => guard,
        Err(poisoned) => poisoned.into_inner(),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn classifies_ready_closed_and_unrelated_lines() {
        let ready = format!(
            "{SIDECAR_READY_PREFIX}{{\"protocol\":1,\"port\":54321,\"pid\":4242}}\r\n"
        );
        assert_eq!(
            classify_stdout_line(&ready),
            StdoutLine::Ready {
                port: 54321,
                pid: 4242
            }
        );
        assert_eq!(classify_stdout_line(SIDECAR_CLOSED_LINE), StdoutLine::Closed);
        assert_eq!(classify_stdout_line("worker output"), StdoutLine::Ignored);
    }

    #[test]
    fn rejects_malformed_ready_lines() {
        assert_eq!(
            classify_stdout_line(&format!("{SIDECAR_READY_PREFIX}{{")),
            StdoutLine::Malformed("invalid ready payload")
        );
        assert_eq!(
            classify_stdout_line(&format!(
                "{SIDECAR_READY_PREFIX}{{\"protocol\":2,\"port\":1,\"pid\":1}}"
            )),
            StdoutLine::Malformed("unsupported ready protocol")
        );
        assert_eq!(
            classify_stdout_line(&format!(
                "{SIDECAR_READY_PREFIX}{{\"protocol\":1,\"port\":0,\"pid\":1}}"
            )),
            StdoutLine::Malformed("invalid ready port")
        );
        assert_eq!(
            classify_stdout_line(&format!(
                "{SIDECAR_READY_PREFIX}{{\"protocol\":1,\"port\":1}}"
            )),
            StdoutLine::Malformed("invalid ready payload")
        );
    }

    #[test]
    fn restart_delays_follow_the_backoff_policy() {
        for (failures, seconds) in [(1, 1), (2, 2), (3, 4), (4, 8), (5, 16)] {
            assert_eq!(restart_delay(failures), Some(Duration::from_secs(seconds)));
        }
        assert_eq!(restart_delay(0), None);
        assert_eq!(restart_delay(6), None);
    }

    #[test]
    fn start_command_matches_the_node_protocol() {
        let value: serde_json::Value =
            serde_json::from_str(&start_command("token-value")).expect("start command is valid JSON");
        assert_eq!(value["kind"], "start");
        assert_eq!(value["protocol"], SIDECAR_PROTOCOL);
        assert_eq!(value["token"], "token-value");

        let shutdown: serde_json::Value =
            serde_json::from_str(&shutdown_command()).expect("shutdown command is valid JSON");
        assert_eq!(shutdown["kind"], "shutdown");
    }

    #[test]
    fn packaged_paths_require_both_bundled_files() {
        let missing = std::env::temp_dir().join("lazygoal-missing-sidecar-artifact");
        let error = packaged_paths(&missing, &missing).expect_err("missing artifacts are rejected");
        assert!(error.contains("bundled sidecar entry is missing"));
    }

    #[test]
    fn connection_serializes_with_the_page_field_names() {
        let connection = BackendConnection {
            base_url: "http://127.0.0.1:54321".to_string(),
            access_token: "token-value".to_string(),
            host_epoch: "epoch-1".to_string(),
            #[cfg(target_os = "linux")]
            linux_preview: true,
        };
        let value = serde_json::to_value(connection).expect("connection serializes");
        assert_eq!(value["baseUrl"], "http://127.0.0.1:54321");
        assert_eq!(value["accessToken"], "token-value");
        assert!(value.get("workspaceId").is_none());
        assert_eq!(value["hostEpoch"], "epoch-1");
        #[cfg(target_os = "linux")]
        assert_eq!(value["linuxPreview"], true);
    }

    #[test]
    fn status_serializes_with_the_page_field_names() {
        let status = BackendStatus {
            state: BackendState::Restarting,
            host_epoch: None,
            port: None,
            error: Some("spawn failed".to_string()),
        };
        let value = serde_json::to_value(status).expect("status serializes");
        assert_eq!(value["state"], "restarting");
        assert!(value["hostEpoch"].is_null());
        assert!(value["port"].is_null());
        assert_eq!(value["error"], "spawn failed");
        assert_eq!(serde_json::to_value(BackendState::Ready).unwrap(), "ready");
    }

    #[test]
    fn generated_tokens_are_32_byte_base64url() {
        let token = generate_token();
        assert_eq!(token.len(), 43);
        assert!(token
            .bytes()
            .all(|byte| byte.is_ascii_alphanumeric() || byte == b'-' || byte == b'_'));
        assert_ne!(token, generate_token());
    }

    #[test]
    fn epochs_change_between_starts() {
        assert_ne!(random_base64url(12), random_base64url(12));
    }
}
