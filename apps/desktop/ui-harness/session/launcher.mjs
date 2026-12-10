import { spawn } from "node:child_process";

/** Detached test host never inherits its caller's stdout/stderr pipes. */
export function launchHost(file, args, logFd) {
  return spawn(process.execPath,[file,...args],{
    detached:true, stdio:["ignore",logFd,logFd,"ipc"],
  });
}
