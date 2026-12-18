const $ = selector => document.querySelector(selector);
const dialog = $("dialog");
const form = $("form");
const fields = form.elements;
const submit = $("button[type=submit]");
let selected = location.hash.slice(1);
let presets = [];
let last = "";

function element(tag, text, className) {
    const node = document.createElement(tag);
    if (text !== undefined) node.textContent = text;
    if (className) node.className = className;
    return node;
}

function link(text, href) {
    const a = element("a", text);
    a.href = href;
    return a;
}

function error(message) {
    const box = $(dialog.open ? "dialog [role=alert]" : "main [role=alert]");
    box.textContent = message;
    box.hidden = !message;
}

async function api(path, data) {
    const response = await fetch("/api/lazygoal/" + path, data === undefined ? {} : {
        method: "POST", headers: {"Content-Type":"application/json", "X-LazyGoal":"viewer"},
        body: JSON.stringify(data)
    });
    const result = await response.json();
    if (!response.ok) throw new Error(typeof result.detail === "string" ? result.detail : "Check the experiment settings.");
    return result;
}

async function start(path, options) {
    if (options.live && !confirm("Authorize one live attempt per pending task with the selected provider?")) return;
    const result = await api(path, options);
    selected = result.id;
    history.replaceState(null, "", "#" + selected);
    dialog.close();
    error("");
    await refresh();
}

function show(run) {
    const panel = $("#details");
    const spec = run.experiment;
    const rows = Object.values(run.rows);
    const solved = rows.filter(r => r.reward === 1).length;
    const scored = rows.filter(r => r.status === "scored").length;
    const finished = rows.filter(r => ["scored","controls_passed"].includes(r.status)).length;
    const actions = element("div", undefined, "actions");
    if (run.job) actions.append(link(run.live ? "Open Harbor job ↗" : "Open offline trials ↗", "/jobs/" + run.job));
    if (run.active && !run.stopping) {
        const pause = element("button", "Pause after active tasks", "secondary");
        pause.onclick = async () => {
            try { await api("runs/" + run.id + "/pause", {}); await refresh(); }
            catch (e) { error(e.message); }
        };
        actions.append(pause);
    }
    if (run.resumable) {
        const resume = element("button", run.live ? "Resume live" : "Resume controls");
        resume.onclick = () => start("runs/" + run.id + "/resume", {live:run.live}).catch(e => error(e.message));
        actions.append(resume);
    }
    const progress = element("progress");
    progress.max = spec.tasks.length;
    progress.value = finished;
    const mode = run.live ? "Live" : "Controls";
    const status = run.stopping ? "Pausing" : run.active ? "Running" : run.paused ? "Paused" : finished === spec.tasks.length ? "Finished" : "Incomplete";
    panel.replaceChildren(element("h2", spec.dataset + " · " + mode), element("code",run.id),
        element("p", [spec.provider, spec.model, spec.reasoning_effort].filter(Boolean).join(" / ")),
        element("small", spec.max_steps+" steps · "+spec.timeout+"s · "+spec.max_requests+" requests · "+spec.max_output_tokens+" output tokens"),
        progress, element("p", status+" · "+finished+"/"+spec.tasks.length+" complete"+(run.live ? " · "+scored+" scored · "+solved+" solved" : "")), actions);
    if (run.error) panel.append(element("p", run.error, "bad"));
    const table = element("table");
    const header = table.createTHead().insertRow();
    for (const label of ["Task", "Status", "Attempt", "Cached", "Reward"]) header.append(element("th", label));
    const body = table.createTBody();
    for (const task of spec.tasks) {
        const item = run.rows[task] || {status:"pending"};
        const row = body.insertRow();
        const title = row.insertCell();
        if (!item.hasReport) title.textContent = task;
        else title.append(link(task, "/api/lazygoal/runs/"+run.id+"/report/"+encodeURIComponent(task)));
        const state = row.insertCell();
        state.textContent = item.status === "running" ? (run.active ? item.stage || "starting" : "interrupted") : item.status;
        if (item.error) state.append(element("small",item.error,"bad"));
        row.insertCell().textContent = item.attempt || "—";
        const hits = Object.entries(item.cached || {});
        const cached = row.insertCell();
        cached.textContent = hits.length+"/4";
        cached.title = hits.map(([key, id]) => key+" · "+id).join("\n");
        const score = row.insertCell();
        score.textContent = item.reward ?? "—";
        if (item.reward === 1) score.className = "good";
    }
    panel.append(table);
}

function render(runs) {
    const current = runs.find(r => r.id === selected) || runs[0];
    const signature = JSON.stringify([current?.id,runs]);
    if (signature === last) return;
    last = signature;
    const list = $("aside");
    const scroll = list.scrollTop;
    list.replaceChildren();
    if (!current) {
        $("#details").textContent = "Start a new experiment to see task progress.";
        return;
    }
    for (const run of runs) {
        const item = element("button", run.experiment.dataset);
        item.append(element("small", new Date(run.created*1000).toLocaleString()),
            element("small", [run.id.slice(0,8),run.live ? "Live" : "Controls",run.active ? "Running" : run.experiment.model].join(" · ")));
        item.setAttribute("aria-current",String(run.id === current.id));
        item.onclick = () => { selected = run.id; history.replaceState(null,"","#"+selected); render(runs); };
        list.append(item);
    }
    list.scrollTop = scroll;
    show(current);
}

async function refresh() {
    try {
        render(await api("runs"));
        if ($("main [role=alert]").textContent === "Failed to fetch") $("main [role=alert]").hidden = true;
    } catch (e) { error(e.message); }
}

function loadPreset() {
    const preset = presets.find(p => p.dataset === fields.dataset.value);
    for (const key of ["provider","model","reasoning_effort","max_steps","timeout","max_requests","max_output_tokens"]) {
        fields[key].value = preset[key] ?? (key === "reasoning_effort" ? "default" : "");
    }
    fields.tasks.value = preset.tasks.join("\n");
}
fields.dataset.onchange = loadPreset;
fields.live.onchange = () => { submit.textContent = fields.live.checked ? "Start live" : "Start controls"; };
$("#new").onclick = () => {
    form.reset();
    fields.dataset.value = "terminal-bench@4.1.0";
    fields.live.onchange();
    loadPreset();
    dialog.showModal();
    error("");
};
$("#close").onclick = () => dialog.close();
form.onsubmit = async event => {
    event.preventDefault();
    const experiment = Object.fromEntries(new FormData(form));
    for (const key of ["max_steps","timeout","max_requests","max_output_tokens"]) experiment[key] = Number(experiment[key]);
    for (const key of ["live","refresh","parallel"]) delete experiment[key];
    experiment.tasks = fields.tasks.value.split(/\s+/).filter(Boolean);
    if (!experiment.provider) delete experiment.provider;
    if (experiment.reasoning_effort === "default") delete experiment.reasoning_effort;
    submit.disabled = true;
    try {
        await start("runs",{experiment,live:fields.live.checked,refresh:fields.refresh.checked,parallel:Number(fields.parallel.value)});
    } catch(e) { error(e.message); }
    finally { submit.disabled = false; }
};
presets = await api("presets");
for (const p of presets) fields.dataset.add(new Option(p.dataset, p.dataset));
await refresh();
setInterval(refresh, 4000);
