import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { once } from "node:events";
import { createServer } from "node:http";
import { mkdtemp, readFile, readdir, rm, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { setTimeout as delay } from "node:timers/promises";
import { test } from "node:test";
import { promisify } from "node:util";
import { runInNewContext } from "node:vm";
import { PNG } from "pngjs";
import { parse } from "./commands.mjs";
import { collect } from "./evidence.mjs";
import { dispatchSessionAction } from "./actions.mjs";
import { claim } from "./lease.mjs";

const exec=promisify(execFile);
const harness=fileURLToPath(new URL("../",import.meta.url));
const tmp=async t=>{
  const path=await mkdtemp(join(tmpdir(),"lg-session-test-"));
  t.after(()=>rm(path,{recursive:true,force:true}));
  return path;
};

test("commands accept latest refs and bounded samples, never a selector, executable or URL",()=>{
  assert.deepEqual(parse(["open"]), { name:"open", reuse:false, scenario:"empty" });
  assert.deepEqual(parse(["open","--no-build"]),{name:"open",reuse:true,scenario:"empty"});
  assert.deepEqual(parse(["open","--scenario","project-ready","--no-build"]),{name:"open",reuse:true,scenario:"project-ready"});
  assert.deepEqual(parse(["open","--no-build","--scenario","goal-ready"]),{name:"open",reuse:true,scenario:"goal-ready"});
  assert.deepEqual(parse(["open","--scenario","empty"]),{name:"open",reuse:false,scenario:"empty"});
  assert.deepEqual(parse(["open","--scenario","mistral-deepseek"]),{name:"open",reuse:false,scenario:"mistral-deepseek"});
  assert.equal(parse(["click","e15"]).action.args.target,"e15");
  assert.equal(parse(["fill","e2","--help"]).action.args.text,"--help");
  assert.equal(parse(["fill","e2","x".repeat(4000)]).action.args.text.length,4000);
  assert.equal(parse(["press","Shift+Tab"]).action.args.keys,"Shift+Tab");
  assert.deepEqual(parse(["resize","820","680"]),{name:"act",action:{name:"resize",args:{width:820,height:680}}});
  assert.equal(parse(["capture","--frames","20","--interval-ms","100","--","drag","e1","e5"]).frames,20);
  for (const invalid of [
    ["click","not-a-ref"],["open","https://example.invalid"],["open","--renderer"],["exec","x"],
    ["open","--scenario"],["open","--scenario","https://example.invalid"],["open","--scenario","real-model"],
    ["open","--scenario","empty","--scenario","project-ready"],["open","--no-build","--no-build"],
    ["snapshot","x"],["fill","e2","x".repeat(4001)],["press","not-a-key"],["capture","--frames","1"],["capture","--frames","21"],
    ["capture","--frames","8","--interval-ms","2000"],["capture","--interval-ms","99"],
    ["capture","--interval-ms","50000"],["capture","--frames","2","--frames","3"],
    ["resize","0","680"],["resize","820","-680"],["resize","4100","680"],["resize","8e2","680"],
    ["resize","820.5","680"],["resize","820"],["resize","820","680","main"],
    ["resize","820; process.exit(1)","680"],["capture","--","resize","820","680"],
    ["capture","--","close"],["capture","--","click","e1","click","e2"],
  ]) assert.throws(()=>parse(invalid),invalid.join(" "));
});


// Execute the fixed payload as WDIO does, with no real browser or native key events.
function fillFixture({ targetIsTextarea = true, stale = false } = {}) {
  let nativeSets = 0;
  const calls = [], events = [];
  class Textarea {
    actual = "previous draft";
    isConnected = true;
    readOnly = false;
    disabled = false;
    maxLength = -1;
    focused = false;
    visibility = "visible";
    opacity = "1";
    get value() { return this.actual; }
    set value(text) { this.actual = text; nativeSets++; }
    matches(selector) { return selector === ":focus" ? this.focused : this.disabled; }
    closest() { return null; }
    getBoundingClientRect() { return { width: 100, height: 20 }; }
    focus() { this.focused = true; }
    setSelectionRange(start, end) { this.selection = [start, end]; }
    dispatchEvent(event) { events.push(event); }
  }
  const control = targetIsTextarea ? new Textarea() : {};
  if (targetIsTextarea) {
    Object.defineProperty(control, "value", {
      get() { return this.actual; },
      set() { assert.fail("The own setter would mask the change from React"); },
    });
  }
  return {
    control, calls, events, nativeSets: () => nativeSets,
    call: async (name, args) => {
      calls.push({ name, args });
      if (name === "fill") return { text: "Filled the ordinary field." };
      assert.equal(name, "exec");
      assert.equal(args.history, false);
      const value = await runInNewContext(`(async () => { ${args.code} })()`, {
        HTMLTextAreaElement: Textarea,
        getComputedStyle: node => node,
        InputEvent: class {
          constructor(type, options) { this.type = type; Object.assign(this, options); }
        },
        ref: id => {
          assert.equal(id, "e2");
          if (stale) throw Object.assign(Error("The original node is gone"), { code: "REF_STALE" });
          return control;
        },
        browser: { execute: (fn, ...args) => fn(...args) },
      });
      return { data: { value } };
    },
  };
}

test("textarea fill replaces literal LF and Tab once without interpreting JavaScript or sending keys", async () => {
  const f = fillFixture(), text = 'Before\n\t"); throw Error("not code");\nAfter';
  await dispatchSessionAction(f.call, parse(["fill", "e2", text]).action);
  assert.equal(f.control.value,text);
  assert.equal(f.nativeSets(),1);
  assert.deepEqual(f.control.selection,[text.length,text.length]);
  assert.deepEqual(f.calls.map(item => item.name),["exec"]);
  assert.equal(f.events.length,1);
  assert.deepEqual({ ...f.events[0] },{
    type:"input", bubbles:true, composed:true, inputType:"insertReplacementText",
  });
  await dispatchSessionAction(f.call, parse(["fill", "e2", ""]).action);
  assert.equal(f.control.value,"");
  assert.equal(f.nativeSets(),2);
});

test("a stale, disabled, read-only or invisible textarea is not changed", async () => {
  const stale = fillFixture({ stale:true });
  await assert.rejects(dispatchSessionAction(stale.call, parse(["fill","e2","new\nlines"]).action),/fresh snapshot/);
  assert.equal(stale.nativeSets(),0);
  for (const changes of [{disabled:true}, {readOnly:true}, {visibility:"hidden"}, {opacity:"0"}, {isConnected:false},
    {focus() { this.disabled = true; }}]) {
    const f = fillFixture();
    Object.assign(f.control,changes);
    await assert.rejects(dispatchSessionAction(f.call,parse(["fill","e2","new\nlines"]).action),/not a visible, editable textarea/);
    assert.equal(f.control.value,"previous draft");
    assert.equal(f.nativeSets(),0);
    assert.deepEqual(f.events,[]);
  }
});

test("multiline fill refuses other targets; single-line input and keyboard actions retain their WDIO path", async () => {
  const f=fillFixture({ targetIsTextarea:false });
  await assert.rejects(dispatchSessionAction(f.call,parse(["fill","e2","new\tlines"]).action),/require the current textarea ref/);
  assert.deepEqual(f.calls.map(item=>item.name),["exec"]);
  await dispatchSessionAction(f.call,parse(["fill","e2","Ada Lovelace"]).action);
  await dispatchSessionAction(async (name,args) => f.calls.push({name,args}),parse(["press","Shift+Enter"]).action);
  assert.deepEqual(f.calls.slice(-2),[
    {name:"fill",args:{target:"e2",text:"Ada Lovelace"}},
    {name:"press",args:{keys:"Shift+Enter"}},
  ]);
  const limited = fillFixture();
  limited.control.maxLength = 3;
  await assert.rejects(dispatchSessionAction(limited.call,parse(["fill","e2","AB\nCD"]).action),/maximum length/);
  assert.equal(limited.nativeSets(),0);
});

test("indeterminate textarea fill is not repeated and diagnostics do not echo the payload", async () => {
  const text = "synthetic draft contents\nDo not repeat";
  let calls = 0;
  await assert.rejects(dispatchSessionAction(async () => { calls++; throw Error(text); },
    parse(["fill","e2",text]).action), {message:"The textarea fill could not be confirmed; observe before retrying."});
  assert.equal(calls,1);
});

test("duplicate leases don't clobber another session; release only removes our own record",async t=>{
  const file=join(await tmp(t),"lock");
  const release=await claim(file,{pid:1});
  await assert.rejects(claim(file,{pid:2}),/Already reserved/);
  await writeFile(file,'{"pid":3}');
  await release();
  assert.equal(await readFile(file,"utf8"),'{"pid":3}');
});

test("captured-output callers receive readiness while host is still alive",async t=>{
  const dir=await tmp(t), child=join(dir,"host.mjs"), client=join(dir,"client.mjs"), stop=join(dir,"done");
  await writeFile(child,`process.send({ready:true}); await new Promise(r=>setTimeout(r,400)); (await import("node:fs")).writeFileSync(process.argv[2],"done");`);
  const launcher=new URL("./launcher.mjs",import.meta.url).href;
  await writeFile(client,`import {openSync,closeSync} from 'node:fs'; import {once} from 'node:events'; import {launchHost} from ${JSON.stringify(launcher)};
    const fd=openSync(process.argv[4],"w"); const p=launchHost(process.argv[2],[process.argv[3]],fd); closeSync(fd);
    await once(p,"message"); console.log("ready"); p.disconnect(); p.unref();`);
  const r=await exec(process.execPath,[client,child,stop,join(dir,"host.log")],{timeout:4000});
  assert.equal(r.stdout.trim(),"ready");
  assert.equal(await stat(stop).then(()=>true,()=>false),false,"open must not wait for detached host stdout");
  for(let i=0;i<80 && !(await stat(stop).then(()=>true,()=>false));i++) await delay(25);
  assert.equal(await readFile(stop,"utf8"),"done");
});

const png = shade => {
  const p=new PNG({width:4,height:3}); p.data.fill(shade);
  return PNG.sync.write(p);
};

test("observe persists one validated PNG + fresh snapshot; never reports fake success",async t=>{
  const dir=await tmp(t), meta={id:"test",head:"a",dirty:false,target:"unit-fixture",artifacts:dir};
  const calls=[];
  const result=await collect(parse(["click","e1"]),meta,{},{
    sendAction:async(name,args)=>{
      calls.push(name);
      if(name==="screenshot") await writeFile(args.path,png(120));
      return {text:"button [ref=e4]"};
    },
  });
  assert.deepEqual(calls,["click","screenshot","snapshot"]);
  const m=JSON.parse(await readFile(result.manifest));
  assert.deepEqual([m.status,m.frames.length,m.frames[0].width,m.frames[0].height],["complete",1,4,3]);
  assert.match(await readFile(join(result.manifest,"../snapshot.txt"),"utf8"),/ref=e4/);
  const noop=async(name,args)=>{if(name==="click")throw Error("stale ref");if(name==="screenshot")await writeFile(args.path,png(23));return {text:"refreshed"};};
  await assert.rejects(collect(parse(["click","e1"]),meta,{}, {sendAction:noop}),/did not confirm the click action.*\nInspect evidence/);
  const files=await readdir(dir);
  const failed=(await Promise.all(files.map(f=>readFile(join(dir,f,"manifest.json"),"utf8").then(JSON.parse)))).find(x=>x.status==="incomplete");
  assert.equal(failed.action.status,"unknown");
  assert.equal(failed.evidenceStatus,"complete");
});

function resizeFixture({ applied, missingOuter = false, missingViewport = false, resizeFailure = false } = {}) {
  const calls = [], nativeSizes = [];
  let size = { width: 1024, height: 768 };
  let viewportReads = 0;
  const window = {
    get innerWidth() {
      // The first WebView observation can precede native layout settlement.
      return viewportReads++ === 0 ? 1024 : size.width;
    },
    get innerHeight() { return size.height - 28; },
    devicePixelRatio: 2,
  };
  return {
    calls, nativeSizes,
    async sendAction(name, args) {
      calls.push(name);
      if (name === "screenshot") await writeFile(args.path, png(135));
      if (name !== "exec") return { text: 'button "Settings" [ref=e4]' };
      assert.equal(args.history, false);
      const value = await runInNewContext(`(async () => { ${args.code} })()`, {
        window,
        setTimeout: resolve => resolve(),
        browser: {
          async setWindowSize(width, height) {
            nativeSizes.push({ width, height });
            if (resizeFailure) throw Error("Driver does not support resizing");
            size = applied ?? { width, height };
          },
          async getWindowSize() {
            if (missingOuter) throw Error("No native window");
            return size;
          },
          async execute(measure) {
            if (missingViewport) throw Error("WebView is unavailable");
            return measure();
          },
        },
      });
      return { data: { value } };
    },
  };
}

test("resize dispatches once on the same session and separates logical window, CSS viewport, and PNG dimensions", async t => {
  const artifacts = await tmp(t);
  const actor = resizeFixture({ applied: { width: 819, height: 680 } });
  const result = await collect(parse(["resize","820","680"]), {
    id:"test", head:"x", dirty:false, target:"fixture", artifacts,
  }, {}, actor);
  assert.deepEqual(actor.nativeSizes, [{ width:820, height:680 }]);
  assert.deepEqual(actor.calls, ["exec","exec","screenshot","snapshot"]);
  const manifest = JSON.parse(await readFile(result.manifest, "utf8"));
  assert.equal(manifest.status, "complete");
  assert.deepEqual(result.window, manifest.window);
  assert.equal(manifest.action.width, 820);
  assert.equal(manifest.action.height, 680);
  assert.equal(manifest.action.status, "ok");
  assert.deepEqual(manifest.window.outer, { width:819, height:680 });
  assert.deepEqual(manifest.window.viewport, { width:819, height:652, devicePixelRatio:2 });
  assert.ok(manifest.frames[0].startMs >= manifest.window.measuredMs);
  assert.deepEqual([manifest.frames[0].width, manifest.frames[0].height], [4,3]);
});

test("clamped, unsupported and unconfirmed resizes return a failure with available evidence and no retry", async t => {
  for (const [fixture, error, outer, viewport, outcome] of [
    [{ applied:{ width:900, height:700 } }, /read back 900×700/, { width:900,height:700 }, { width:900,height:672,devicePixelRatio:2 }, "rejected"],
    [{ missingOuter:true }, /outer window size unavailable/, null, { width:820,height:652,devicePixelRatio:2 }, "unknown"],
    [{ missingViewport:true }, /WebView geometry unavailable/, { width:820,height:680 }, null, "unknown"],
    [{ resizeFailure:true }, /did not confirm the resize action/, { width:1024,height:768 }, { width:1024,height:740,devicePixelRatio:2 }, "unknown"],
  ]) {
    const artifacts = await tmp(t);
    const actor = resizeFixture(fixture);
    await assert.rejects(collect(parse(["resize","820","680"]), {
      id:"test", head:"x", dirty:false, target:"fixture", artifacts,
    }, {}, actor), error);
    const [dir] = await readdir(artifacts);
    const manifest = JSON.parse(await readFile(join(artifacts,dir,"manifest.json"),"utf8"));
    assert.equal(manifest.status, "incomplete");
    assert.equal(manifest.action.status, outcome);
    assert.deepEqual(manifest.window.outer, outer);
    assert.deepEqual(manifest.window.viewport, viewport);
    assert.equal(manifest.frames.length, 1);
    assert.ok(manifest.snapshot);
    assert.equal(actor.nativeSizes.length, 1);
  }
});

test("burst on one driver session links baseline, action, intermediate frames and final result",async t=>{
  const dir=await tmp(t);
  let state=10;
  const server=createServer((req,res)=>{
    assert.equal(req.url,"/session/test-id/screenshot");
    res.writeHead(200,{"content-type":"application/json"}).end(JSON.stringify({value:png(state).toString("base64")}));
  });
  server.listen(0,"127.0.0.1"); await once(server,"listening");
  t.after(()=>new Promise(r=>server.close(r)));
  const result=await collect(parse(["capture","--frames","4","--interval-ms","100","--","click","e2"]),{
    id:"unit",head:"x",dirty:false,target:"fixture",artifacts:dir,
  },{port:server.address().port,sessionId:"test-id"},{
    sendAction:async name=>{
      if(name==="click"){await delay(40);state=80;await delay(120);state=160;}
      return {text:"button [ref=e3]"};
    },
  });
  const m=JSON.parse(await readFile(result.manifest));
  assert.equal(m.status,"complete"); assert.equal(m.frames.length,4);
  assert.deepEqual(m.frames.map(f=>f.phase),["before","sample","sample","after"]);
  assert.notEqual(m.frames[0].sha256,m.frames.at(-1).sha256);
  assert.ok(m.frames.at(-1).startMs>=m.action.settledMs);
  assert.ok(m.frames.every((f,i)=>f.endMs>=f.startMs && (!i || f.startMs>=m.frames[i-1].endMs)));
});

test("packaged CLI fails closed on unsupported host or ambiguous target",async()=>{
  await assert.rejects(exec(process.execPath,[join(harness,"session.mjs"),"open","--app","x"]),/invalid open option/);
  if(process.platform!=="darwin" || process.arch!=="arm64"){
    await assert.rejects(exec(process.execPath,[join(harness,"session.mjs"),"open"]),/requires macOS arm64/);
  }
});

test("interactive fixture is separate from developer Home and node_modules; picker and model data are synthetic",async t=>{
  const {createWorkspace}=await import("../support/workspace.mjs");
  const artifacts=await tmp(t), w=await createWorkspace(artifacts,{linkDependencies:false});
  t.after(()=>rm(w.root,{recursive:true,force:true}));
  assert.equal(w.home,join(w.root,"home"));
  assert.notEqual(w.home,process.env.HOME);
  assert.ok(w.projectB.startsWith(w.root+"/"));
  assert.ok((await readFile(join(w.projectB,"packages/runtime/src/value.ts"),"utf8")).includes("export function value"));
  const scenario=JSON.parse(await readFile(w.scenarioPath,"utf8"));
  assert.ok(scenario.goals.find(g=>g.intent==="Harness project B goal"));
  await assert.rejects(stat(join(w.projectB,"node_modules")),{code:"ENOENT"});
});

test("interactive model preload blocks external HTTP instead of falling through to a provider",async()=>{
  const path=join(harness,"support/session-offline.cjs");
  const test='globalThis.fetch=(u)=>Promise.resolve(String(u));require(process.argv[1]);'
    +'Promise.all([fetch("https://example.invalid/test").then(()=>process.exit(2),e=>console.log(e.message)),'
    +'fetch("http://127.0.0.1:9/v1/models").then(console.log)]);';
  const {stdout}=await exec(process.execPath,["-e",test,path]);
  assert.match(stdout,/external network request blocked/);
  assert.match(stdout,/127\.0\.0\.1:9/);
});
