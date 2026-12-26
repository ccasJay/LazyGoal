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
const send = 'button[aria-label="Send message"]';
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
    await fill("assistantModel","local-fixture");
    if(name==="Beta"){
        await click("#customize");
        for(const role of ["supervisor","worker","verifier"])await fill(role+"Model","local-fixture");
    }
    await click(button("Create environment"));
    await waitForText(picker,name);
    return (await browser.$(picker)).getText();
}
async function draft(name){
    await fill("message","Prepare "+name+" report");
    await click(send);
    if(name==="Alpha"){
        await waitForText("article","README.md");
        await saveViewportScreenshot(join(artifacts,"01-read.png"));
        await click(button("Allow read"));
    }
    await waitForDisplayed(button("Confirm and start"));
}
async function choose(name){
    await click(picker);
    await click('//button[span/text()="'+name+'"]');
    await waitForText(picker,name);
}
async function checkLayout(){
    const dimensions=await browser.execute(()=>{
        const elements=[document.documentElement,...document.querySelectorAll(".studio, .thread-viewport, .composer, .request, [role=dialog]")];
        return elements.filter(element=>element.scrollWidth>element.clientWidth+1).map(element=>element.className);
    });
    assert.deepEqual(dimensions,[]);
}

async function checkComposerSizing(){
    const height = () => browser.execute(() => document.querySelector('textarea[name="message"]').clientHeight);
    const size = await browser.getWindowSize();
    await browser.setWindowSize(320, 790);
    await browser.waitUntil(async () => await browser.execute(() => innerWidth <= 370));
    await checkLayout();
    assert.ok(await browser.execute(() => Array.from(document.querySelectorAll(".composer button .truncate"))
        .every(label => label.scrollWidth <= label.clientWidth + 1)));
    const empty = await height();
    await fill("message", "Keep the keyboard shortcuts and existing focus order. ".repeat(5));
    assert.ok(await height() > empty);
    await saveViewportScreenshot(join(artifacts, "00-long-message.png"));
    await fill("message", "Discuss options");
    assert.equal(await height(), empty);
    await browser.setWindowSize(size.width, size.height);
}

async function reviewEarlierProposal(){
    await fill("message", "Explain the alternatives");
    await click(send);
    await waitForText("p", "End of discussion.");
    await browser.waitUntil(async () => await browser.execute(() => {
        const card = document.querySelector('[aria-label="Goal proposal"]');
        return card.getBoundingClientRect().bottom < document.querySelector(".thread-viewport").getBoundingClientRect().top;
    }), {timeoutMsg: "The latest reply did not scroll the earlier proposal out of view"});
    await click('[aria-label="LazyGoal home"]');
    await click(button("Review requests"));
    await browser.waitUntil(async () => await browser.execute(() => {
        const card = document.querySelector('[aria-label="Goal proposal"]');
        const viewport = document.querySelector(".thread-viewport").getBoundingClientRect();
        const rect = card?.getBoundingClientRect();
        return !!card && document.activeElement.contains(card) && document.activeElement !== document.body
            && rect.top >= viewport.top && rect.bottom <= viewport.bottom;
    }), {timeoutMsg: "The selected request did not regain focus in the viewport"});
    await saveViewportScreenshot(join(artifacts, "02-review-earlier.png"));
    await click('[aria-label="Scroll to latest"]');
    await browser.waitUntil(async () => await browser.execute(() => {
        const viewport = document.querySelector(".thread-viewport");
        return viewport.scrollHeight - viewport.clientHeight - viewport.scrollTop <= 2;
    }));
}

describe("Desktop supervision",()=>{
  const cleanups=[];
  after(async()=>{for(const cleanup of cleanups)await cleanup();});
  it("restores isolated conversations and verifies a reworked candidate through the native UI",async function(){
    this.timeout(240000);
    await waitForText("h1","What’s the goal?");
    assert.equal(await browser.execute(()=>document.activeElement?.getAttribute("name")),"message");
    await saveViewportScreenshot(join(artifacts,"00-home.png"));
    await checkComposerSizing();
    await browser.execute(()=>{
        const input=document.querySelector('textarea[name="message"]');
        for(const data of [{isComposing:true},{keyCode:229}]){
            input.dispatchEvent(new KeyboardEvent("keydown",{key:"Enter",bubbles:true,cancelable:true,...data}));
        }
    });
    assert.equal((await browser.$$('[role="dialog"]')).length,0);
    await browser.keys(["Enter"]);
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
        if(last==="Explain the alternatives")return outputs.length?undefined:{name:"suggest_goal",args:{
            text:"One option is to keep the report as a plain text file.\n".repeat(42)+"End of discussion.",
        }};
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
    await waitForDisplayed(field("assistantModel"));
    const alpha=await register(projectA,"Alpha");
    await writeFile(join(projectA,"README.md"),"Uncommitted Alpha context");
    assert.equal(await (await browser.$(field("message"))).getValue(),"Discuss options");
    await click(send);
    await waitForText("p","We can discuss first.");
    assert.equal((await browser.$$('[aria-label="Goal progress"]')).length,0);
    await draft("Alpha");
    assert.match(alphaRead,/Alpha fixture context/);
    assert.doesNotMatch(alphaRead,/Uncommitted Alpha context/);
    await click(".read-record summary");
    await waitForText(".read-record","README.md");
    assert.equal((await browser.$$(".read-record button")).length,0);
    await click(".read-record summary");
    await click(picker);
    await click(button("New environment"));
    await waitForDisplayed(field("assistantModel"));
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
    await choose(alpha);await waitForText('[aria-label="Goal proposal"]',"Alpha criterion");
    await choose(beta);
    await draft("Beta");
    await browser.execute(()=>window.__race.release());
    await waitForText('[aria-label="Goal proposal"]',"Beta criterion");
    assert.equal(await browser.execute(()=>document.body.innerText.includes("Alpha criterion")),false);
    await browser.execute(()=>window.__race.offline=true);
    await waitForText('[role="status"]',"Showing the last snapshot.");
    assert.equal(await (await browser.$(button("Confirm and start"))).isEnabled(),false);
    await browser.execute(()=>window.__race.offline=false);
    await browser.waitUntil(async()=>await (await browser.$(button("Confirm and start"))).isEnabled());
    await choose(alpha);
    await waitForText('[aria-label="Goal proposal"]',"Alpha criterion");
    await choose(beta);
    await waitForText('[aria-label="Goal proposal"]',"Beta criterion");
    await saveViewportScreenshot(join(artifacts,"02-assistant-beta.png"));
    await browser.refresh();
    await waitForText('[aria-label="Goal proposal"]',"Beta criterion");
    assert.equal(await (await browser.$(picker)).getText(),beta);
    assert.equal(await browser.execute(()=>document.body.innerText.includes("Alpha criterion")),false);
    await reviewEarlierProposal();
    await choose(alpha);
    await waitForText('[aria-label="Goal proposal"]',"Alpha criterion");
    await click(button("Revise"));
    assert.equal(await browser.execute(()=>document.activeElement?.getAttribute("name")),"message");
    await fill("message","Require greeting content");await click(send);
    await waitForText('[aria-label="Goal proposal"]',"Greeting must match");
    const base=execFileSync("/usr/bin/git",["-C",projectA,"rev-parse","HEAD"],{encoding:"utf8"}).trim();
    await click(".permissions summary");
    await waitForText(".permissions",base);
    await waitForText(".permissions",'/usr/bin/grep');
    await click(".permissions summary");
    await click(button("Confirm and start"));
    await waitForText(".thread-name","Alpha report");
    await waitForDisplayed('[aria-label="Goal progress"]');
    await fill("message","What is the current status?");
    await saveViewportScreenshot(join(artifacts,"02-progress.png"));
    await browser.keys(["Enter"]);
    await waitForText("p","Current goal:");
    await waitForDisplayed(button("Approve"));
    await browser.refresh();
    await waitForDisplayed(button("Approve"));
    await checkLayout();
    await saveViewportScreenshot(join(artifacts,"03-restored-decision.png"));
    // Each increment is a distinct human decision. Never use chat to approve it.
    for(let i=0;i<8;i++){
        await browser.waitUntil(async()=>await browser.execute(()=>document.body.innerText.includes("View evidence")) ||
            (await browser.$$(button("Approve"))).length>0,{timeout:45000});
        if(await browser.execute(()=>document.body.innerText.includes("View evidence")))break;
        await click(button("Approve"));
    }
    await waitForDisplayed(button("View evidence"));
    await click('[aria-label="Goal activity"] summary');
    await waitForText("p","returned for rework");await waitForText("p","Independently verified and accepted.");
    await waitForText("p","Your branch was not updated.");
    assert.equal(execFileSync("/usr/bin/git",["-C",projectA,"rev-parse","HEAD"],{encoding:"utf8"}).trim(),base);
    await browser.refresh();
    await waitForText(".goal-progress","Your branch was not updated.");
    assert.equal(await browser.execute(()=>[...document.querySelectorAll("p")].filter(e=>e.textContent.includes("Independently verified and accepted.")).length),1);
    await saveViewportScreenshot(join(artifacts,"04-accepted.png"));
    await click(button("View evidence"));
    await waitForText('[role="dialog"]',"exit 0");
    await checkLayout();
    await saveViewportScreenshot(join(artifacts,"04-evidence.png"));
    await browser.keys(["Escape"]);
    await click('[aria-label="LazyGoal home"]');
    await waitForText('[aria-label="Recent goals"]',"Accepted");
    await checkLayout();
    await saveViewportScreenshot(join(artifacts,"04-recent.png"));
    await click(button("View all"));
    await click('[role="dialog"] .goal-row');
    await waitForText(".thread-name","Alpha report");
    await click(".thread-name");
    await click('[role="dialog"] .studio-choice');
    await browser.setWindowSize(480,760);
    await browser.waitUntil(async()=>await browser.execute(()=>innerWidth<=600 && document.documentElement.scrollWidth<=innerWidth));
    await click(button("Ask about this goal"));
    await browser.keys(["H","i"]);
    assert.match(await (await browser.$(field("message"))).getValue(),/hi/i);
    await checkLayout();
    await saveViewportScreenshot(join(artifacts,"05-accepted-narrow.png"));
    assert.ok(processesContaining(appBinary).length > 0);
    assert.ok(processesContaining(sidecarDirectory).length > 0);
    await quitApp();
    await waitForProcessesGone(appBinary);
    await waitForProcessesGone(sidecarDirectory);
    await waitFor(() => portClosed(port), { timeoutMs: 10_000, message: "WebDriver port stayed open" });
  });
});
