import {tsImport} from "tsx/esm/api";
import {execFileSync} from "node:child_process";
import assert from "node:assert/strict";
import { writeFile } from "node:fs/promises";
import { join } from "node:path";
import { portClosed, processesContaining, waitFor, waitForProcessesGone } from "../support/processes.mjs";
import { required } from "../support/env.mjs";
import { waitForDisplayed, waitForText, click, saveViewportScreenshot, quitApp } from "../support/ui.mjs";

const artifacts = required("UI_HARNESS_ARTIFACTS");
const appBinary = required("UI_HARNESS_APP_BINARY");
const sidecarDirectory = required("UI_HARNESS_SIDECAR_DIRECTORY");
const port = Number(required("UI_HARNESS_EMBEDDED_PORT"));
const projectA = required("UI_HARNESS_PROJECT_A");
const projectB = required("UI_HARNESS_PROJECT_B");
const picker = '[aria-label="Environment"]';
const field=name=>'[name="'+name+'"]';
const button=text=>'//button[normalize-space(.)="'+text+'"]';
async function fill(name,value){
    const element=await waitForDisplayed(field(name));
    await element.setValue(value);
}
async function register(folder,name){
    execFileSync("/usr/bin/git",["-C",folder,"init","-q"]);
    await writeFile(join(folder,"README.md"),name+" fixture context");
    execFileSync("/usr/bin/git",["-C",folder,"add","README.md"]);
    execFileSync("/usr/bin/git",["-C",folder,"-c","user.name=Test","-c","user.email=fixture@example.invalid","commit","-qm","initial","--allow-empty"]);
    await writeFile(required("UI_HARNESS_PROJECT_FILE"),folder);
    await fill("name",name);
    await click(button("Choose folder…"));
    for(const role of ["assistant","supervisor","worker","verifier"])await fill(role+"Model","local-fixture");
    await click(button("Create environment"));
    await waitForDisplayed(field("message"));
    return (await browser.$(picker)).getValue();
}
async function draft(name){
    await fill("message","Prepare "+name+" report");
    await click(button("Send"));
    if(name==="Alpha"){
        await waitForText("article","README.md");
        await click(button("Allow read"));
    }
    await waitForDisplayed(button("Confirm and start"));
}
async function choose(selector,value){
    await browser.execute((selector,value)=>{
        const select=document.querySelector(selector);
        if(!(select instanceof HTMLSelectElement))throw Error("Missing select");
        const setter=Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,"value").set;
        setter.call(select,value);
        select.dispatchEvent(new Event("change",{bubbles:true}));
    },selector,value);
}

describe("Desktop supervision",()=>{
  const cleanups=[];
  after(async()=>{for(const cleanup of cleanups)await cleanup();});
  it("restores isolated conversations and verifies a reworked candidate through the native UI",async function(){
    this.timeout(240000);
    await waitForText("h1","LazyGoal");
    await waitForDisplayed(field("endpoint"));
    await saveViewportScreenshot(join(artifacts,"01-connections.png"));
    await fill("name","Fixture");
    const {responsesFixture,fileExistsCheck}=await tsImport("../../../goal-server/test/helpers/supervision-responses.ts",import.meta.url);
    const {reviewScript}=await tsImport("../../../goal-server/test/helpers/review-script.ts",import.meta.url);
    let alphaRead = "";
    const fixture=await responsesFixture({after:fn=>cleanups.push(fn)},request=>{
        const {tools,prompt,outputs}=request;
        if(!tools.includes("propose_goal"))return reviewScript(request);
        const ctx=JSON.parse(prompt.split("Context: ").at(-1));
        const last=ctx.messages.at(-1);
        if(last==="Discuss options")return outputs.length?undefined:{name:"suggest_goal",args:{text:"We can discuss first."}};
        if(last==="What is the current status?"){
            if(!outputs.length)return {name:"goal_status",args:{}};
            if(outputs.length===1)return {name:"suggest_goal",args:{text:"Current goal: "+ctx.goal.id}};
            return;
        }
        if(last?.includes("Prepare Beta"))return outputs.length?undefined:{name:"propose_goal",args:{brief:{objective:"Beta report",files:["report.md"],maxTurns:1,
            checks:[fileExistsCheck("Beta criterion","report.md")]}}};
        if(last?.includes("Prepare Alpha") && !ctx.approvedFiles?.length)
            return outputs.length?undefined:{name:"request_exploration",args:{paths:["README.md"],reason:"Read the task context"}};
        const revised=last==="Require greeting content";
        if(!revised && !outputs.length)return {name:"read_baseline",args:{path:"README.md"}};
        if(!revised && outputs.length===1)alphaRead=outputs[0];
        if(outputs.length===(revised?0:1))
            return {name:"propose_goal",args:{brief:{objective:"Alpha report",files:["target","other"],maxTurns:6,checks:[
                {criterion:revised?"Greeting must match":"Alpha criterion",executable:"/usr/bin/grep",args:["hello","target"]}]}}};
    });
    await fill("endpoint",fixture.endpoints[0].endpoint);
    await fill("secret","synthetic");
    await click(button("Save connection"));
    await waitForDisplayed(field("workerModel"));
    const alpha=await register(projectA,"Alpha");
    await writeFile(join(projectA,"README.md"),"Uncommitted Alpha context");
    await fill("message","Discuss options");await click(button("Send"));await waitForText("p","We can discuss first.");
    assert.equal((await browser.$$(button("Ask about this goal"))).length,0);
    await draft("Alpha");
    assert.match(alphaRead,/Alpha fixture context/);
    assert.doesNotMatch(alphaRead,/Uncommitted Alpha context/);
    await click(button("New environment"));
    await waitForDisplayed(field("workerModel"));
    const beta=await register(projectB,"Beta");
    assert.notEqual(alpha,beta);
    // Deliver a successful but old Alpha/Beta snapshot after a newer Beta proposal is visible.
    await browser.execute(()=>{
        const live=window.fetch.bind(window);
        window.__race={hold:true,release:null,offline:false};
        window.fetch=async(input,init={})=>{
            if(!String(input).endsWith("/api/supervision") || init.method==="POST")return live(input,init);
            const state=window.__race;
            if(state.offline)throw Error("Fixture: offline");
            if(!state.hold)return live(input,init);
            state.hold=false;
            const res=await live(input,init);const body=await res.text();
            return new Promise(done=>state.release=()=>done(new Response(body,{headers:{"Content-Type":"application/json"}})));
        };
    });
    await browser.waitUntil(async()=>await browser.execute(()=>!!window.__race.release));
    await choose(picker,alpha);await waitForText('[aria-label="Goal proposal"]',"Alpha criterion");
    await choose(picker,beta);
    await draft("Beta");
    await browser.execute(()=>window.__race.release());
    await waitForText('[aria-label="Goal proposal"]',"Beta criterion");
    assert.equal(await browser.execute(()=>document.body.innerText.includes("Alpha criterion")),false);
    await browser.execute(()=>window.__race.offline=true);
    await waitForText('[role="status"]',"Showing the last snapshot.");
    assert.equal(await (await browser.$(button("Confirm and start"))).isEnabled(),false);
    await browser.execute(()=>window.__race.offline=false);
    await browser.waitUntil(async()=>await (await browser.$(button("Confirm and start"))).isEnabled());
    await choose(picker,alpha);
    await waitForText('[aria-label="Goal proposal"]',"Alpha criterion");
    await choose(picker,beta);
    await waitForText('[aria-label="Goal proposal"]',"Beta criterion");
    await saveViewportScreenshot(join(artifacts,"02-assistant-beta.png"));
    await browser.refresh();
    await waitForText('[aria-label="Goal proposal"]',"Beta criterion");
    assert.equal(await (await browser.$(picker)).getValue(),beta);
    assert.equal(await browser.execute(()=>document.body.innerText.includes("Alpha criterion")),false);
    await choose(picker,alpha);
    await waitForText('[aria-label="Goal proposal"]',"Alpha criterion");
    await click(button("Revise"));
    assert.equal(await browser.execute(()=>document.activeElement?.getAttribute("name")),"message");
    await fill("message","Require greeting content");await click(button("Send"));
    await waitForText('[aria-label="Goal proposal"]',"Greeting must match");
    const base=execFileSync("/usr/bin/git",["-C",projectA,"rev-parse","HEAD"],{encoding:"utf8"}).trim();
    await click(button("Confirm and start"));
    await click(button("Ask about this goal"));
    await fill("message","What is the current status?");await click(button("Send"));await waitForText("p","Current goal:");
    await waitForDisplayed(button("Approve"));
    await browser.refresh();
    await waitForDisplayed(button("Approve"));
    await saveViewportScreenshot(join(artifacts,"03-restored-decision.png"));
    // Each increment is a distinct human decision. Never use chat to approve it.
    for(let i=0;i<8;i++){
        await browser.waitUntil(async()=>await browser.execute(()=>document.body.innerText.includes("Independently verified and accepted.")) ||
            (await browser.$$(button("Approve"))).length>0,{timeout:45000});
        if(await browser.execute(()=>document.body.innerText.includes("Independently verified and accepted.")))break;
        await click(button("Approve"));
    }
    await waitForText("p","returned for rework");await waitForText("p","Independently verified and accepted.");
    await waitForText("p","Your branch was not updated.");
    assert.equal(execFileSync("/usr/bin/git",["-C",projectA,"rev-parse","HEAD"],{encoding:"utf8"}).trim(),base);
    await browser.refresh();await waitForText("p","Independently verified and accepted.");
    assert.equal(await browser.execute(()=>[...document.querySelectorAll("p")].filter(e=>e.textContent.includes("Independently verified and accepted.")).length),1);
    await saveViewportScreenshot(join(artifacts,"04-accepted.png"));
    await browser.setWindowSize(480,760);
    await browser.waitUntil(async()=>await browser.execute(()=>innerWidth<=600 && document.documentElement.scrollWidth<=innerWidth));
    await click(button("Ask about this goal"));
    await browser.keys(["H","i"]);
    assert.match(await (await browser.$(field("message"))).getValue(),/hi/i);
    await saveViewportScreenshot(join(artifacts,"05-accepted-narrow.png"));
    assert.ok(processesContaining(appBinary).length > 0);
    assert.ok(processesContaining(sidecarDirectory).length > 0);
    await quitApp();
    await waitForProcessesGone(appBinary);
    await waitForProcessesGone(sidecarDirectory);
    await waitFor(() => portClosed(port), { timeoutMs: 10_000, message: "WebDriver port stayed open" });
  });
});
