use std::process::Command;

#[derive(Debug, PartialEq, Eq)]
struct SystemProxy {
    http: Option<String>,
    https: Option<String>,
    bypass: String,
}

/// 读取当前系统静态 HTTP 代理，让 sidecar 与其工作进程继承同一网络设置。
///
/// 回环请求绕过代理。macOS 未启用静态 HTTP(S) 代理时沿用启动环境。
pub(crate) fn apply_macos_system_proxy(command: &mut Command) {
    let Ok(output) = Command::new("/usr/sbin/scutil").arg("--proxy").output() else {
        return;
    };
    if !output.status.success() {
        return;
    }
    if let Some(proxy) = SystemProxy::parse(&String::from_utf8_lossy(&output.stdout)) {
        proxy.apply(command);
    }
}

impl SystemProxy {
    fn parse(output: &str) -> Option<Self> {
        let get = |key: &str| {
            output.lines().find_map(|line| {
                let (name, value) = line.trim().split_once(" : ")?;
                (name == key).then_some(value)
            })
        };
        let http = (get("HTTPEnable") == Some("1"))
            .then(|| proxy_url(get("HTTPProxy")?, get("HTTPPort")?))
            .flatten();
        let https = (get("HTTPSEnable") == Some("1"))
            .then(|| proxy_url(get("HTTPSProxy")?, get("HTTPSPort")?))
            .flatten();
        if http.is_none() && https.is_none() {
            return None;
        }

        let mut bypass = vec!["localhost", "127.0.0.1", "[::1]"];
        if let Some((_, entries)) = output.split_once("ExceptionsList : <array> {") {
            for line in entries.lines().take_while(|line| line.trim() != "}") {
                if let Some((_, host)) = line.trim().split_once(" : ") {
                    if !host.is_empty() && host != "<local>" && !bypass.contains(&host) {
                        bypass.push(host);
                    }
                }
            }
        }
        Some(Self {
            http,
            https,
            bypass: bypass.join(","),
        })
    }

    fn apply(&self, command: &mut Command) {
        command
            .env("NODE_USE_ENV_PROXY", "1")
            .env("NO_PROXY", &self.bypass)
            .env_remove("no_proxy");
        for (upper, lower, value) in [
            ("HTTP_PROXY", "http_proxy", &self.http),
            ("HTTPS_PROXY", "https_proxy", &self.https),
        ] {
            command.env_remove(lower);
            if let Some(url) = value {
                command.env(upper, url);
            } else {
                command.env_remove(upper);
            }
        }
    }
}

fn proxy_url(host: &str, port: &str) -> Option<String> {
    let port = port.parse::<u16>().ok().filter(|port| *port != 0)?;
    let authority = if host.parse::<std::net::Ipv6Addr>().is_ok() {
        format!("[{host}]")
    } else {
        host.to_owned()
    };
    let result = tauri::Url::parse(&format!("http://{authority}:{port}")).ok()?;
    if result.host_str().is_none()
        || result.path() != "/"
        || !result.username().is_empty()
        || result.password().is_some()
        || result.query().is_some()
        || result.fragment().is_some()
    {
        return None;
    }
    Some(format!("http://{}:{port}", result.host_str()?))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn maps_clash_macos_proxy_and_keeps_loopback_out_of_proxy() {
        let proxy = SystemProxy::parse(
            "<dictionary> {\n  HTTPEnable : 1\n  HTTPPort : 7897\n  HTTPProxy : 127.0.0.1\n  HTTPSEnable : 1\n  HTTPSPort : 7897\n  HTTPSProxy : 127.0.0.1\n  ExceptionsList : <array> {\n    0 : localhost\n    1 : *.local\n    2 : <local>\n  }\n}",
        )
        .expect("system proxy enabled");
        let mut command = Command::new("node");
        proxy.apply(&mut command);
        let environment: std::collections::HashMap<_, _> = command
            .get_envs()
            .map(|(name, value)| {
                (
                    name.to_str().unwrap(),
                    value.and_then(|value| value.to_str()),
                )
            })
            .collect();
        assert_eq!(environment["NODE_USE_ENV_PROXY"], Some("1"));
        assert_eq!(environment["HTTPS_PROXY"], Some("http://127.0.0.1:7897"));
        assert_eq!(environment["HTTP_PROXY"], Some("http://127.0.0.1:7897"));
        assert_eq!(environment["https_proxy"], None);
        assert_eq!(
            environment["NO_PROXY"],
            Some("localhost,127.0.0.1,[::1],*.local")
        );
    }

    #[test]
    fn disabled_proxy_does_not_replace_the_launch_environment() {
        assert_eq!(
            SystemProxy::parse("HTTPEnable : 0\nHTTPProxy : 127.0.0.1\nHTTPPort : 7897"),
            None
        );
    }

    #[test]
    fn accepts_ipv6_proxy_hosts_and_rejects_embedded_credentials() {
        assert_eq!(
            proxy_url("::1", "7897").as_deref(),
            Some("http://[::1]:7897")
        );
        assert_eq!(proxy_url("user@127.0.0.1", "7897"), None);
    }
}
