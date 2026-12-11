const ref = /^e[1-9]\d{0,8}$/;
const maxWindowDimension = 4096;
const keys = /^(?:(?:Control|Meta|Shift|Alt|Cmd|Ctrl)\+){0,3}(?:Enter|Tab|Escape|Space|Backspace|Delete|Home|End|PageUp|PageDown|Arrow(?:Up|Right|Down|Left)|[a-z0-9])$/i;

export const usage = `ui:session -- open [--no-build] [--scenario empty|project-ready|goal-ready|mistral-deepseek]
  snapshot | observe | close
  click eN | hover eN | fill eN "text" | press Enter | drag eN eM | scroll up|down|top|bottom|eN
  resize WIDTH HEIGHT   (outer window in logical pixels; each 1–${maxWindowDimension})
  capture [--frames 5] [--interval-ms 250] [-- <one action>]`;

export function isFillArgs(target, text) {
  return typeof target === "string" && ref.test(target) && typeof text === "string" && text.length <= 4000;
}

export function isWindowDimension(value) {
  return Number.isInteger(value) && value >= 1 && value <= maxWindowDimension;
}

export function actionFor(args) {
  const [name, a, b] = args;
  if (["click", "hover"].includes(name) && args.length === 2 && ref.test(a)) return { name, args: { target: a } };
  if (name === "fill" && args.length === 3 && isFillArgs(a, b)) return { name, args: { target: a, text: b } };
  if (name === "press" && args.length === 2 && keys.test(a)) return { name, args: { keys: a } };
  if (name === "drag" && args.length === 3 && ref.test(a) && ref.test(b)) return { name, args: { from: a, to: b } };
  if (name === "scroll" && args.length === 2 && (ref.test(a) || ["up","down","top","bottom"].includes(a))) return { name, args: { target: a } };
  throw Error("Unknown or invalid action; use a ref from the latest snapshot.\n" + usage);
}

export function parse(args) {
  const [name, ...rest] = args;
  if (name === "open") {
    let reuse = false;
    let scenario;
    for (let i = 0; i < rest.length; i++) {
      if (rest[i] === "--no-build" && !reuse) reuse = true;
      else if (rest[i] === "--scenario" && scenario === undefined
          && ["empty", "project-ready", "goal-ready", "mistral-deepseek"].includes(rest[i + 1])) scenario = rest[++i];
      else throw Error("Unknown or invalid open option.\n" + usage);
    }
    return { name, reuse, scenario: scenario ?? "empty" };
  }
  if (!rest.length && ["snapshot","observe","close","--help","help"].includes(name)) return { name };
  if (name === "resize") {
    const [width, height] = rest.map(Number);
    if (rest.length !== 2 || !rest.every(value => /^\d{1,4}$/.test(value))
        || !isWindowDimension(width) || !isWindowDimension(height)) {
      throw Error(`Resize requires two integer dimensions between 1 and ${maxWindowDimension}.\n` + usage);
    }
    return { name: "act", action: { name, args: { width, height } } };
  }
  if (name !== "capture") return { name: "act", action: actionFor(args) };
  const split = rest.indexOf("--");
  const flags = split < 0 ? rest : rest.slice(0, split);
  const action = split < 0 ? undefined : actionFor(rest.slice(split + 1));
  const options = { "--frames": 5, "--interval-ms": 250 };
  const seen = new Set();
  for (let i = 0; i < flags.length; i += 2) {
    const k = flags[i], v = flags[i + 1];
    if (!Object.hasOwn(options,k) || seen.has(k) || !/^\d+$/.test(v)) throw Error("Invalid capture option.\n" + usage);
    options[k] = Number(v); seen.add(k);
  }
  const frames = options["--frames"], interval = options["--interval-ms"];
  if (frames < 2 || frames > 20 || interval < 100 || interval > 2000 || (frames-1)*interval > 10_000) {
    throw Error("Capture requires 2–20 frames, 100–2000 ms apart, spanning at most 10 s.");
  }
  return { name, frames, interval, action };
}
