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
    execFileSync("/usr/bin/git",["-C",folder,"-c","user.name=Test","-c","user.email=fixture@example.invalid","commit","-qm","initial","--allow-empty"]);
    await writeFile(required("UI_HARNESS_PROJECT_FILE"),folder);
    await fill("name",name);
    await click(button("Choose folder…"));
    for(const role of ["assistant","supervisor","worker","verifier"])await fill(role+"Model","local-fixture");
    await click(button("Create environment"));
    await waitForDisplayed(field("objective"));
    return (await browser.$(picker)).getValue();
}
async function draft(name){
    await fill("objective",name+" draft");
    await fill("files","target");
    await fill("criterion0",name+" criterion");
    await fill("command0","/usr/bin/true");
    await click(button("Save draft"));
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
  it("registers two environments, restores drafts and releases processes on quit",async()=>{
    await waitForText("h1","LazyGoal");
    await waitForDisplayed(field("endpoint"));
    await saveViewportScreenshot(join(artifacts,"01-connections.png"));
    await fill("name","Fixture");
    await fill("endpoint","http://127.0.0.1:9999/v1");
    await fill("secret","synthetic");
    await click(button("Save connection"));
    await waitForDisplayed(field("workerModel"));
    const alpha=await register(projectA,"Alpha");
    await draft("Alpha");
    await click(button("New environment"));
    await waitForDisplayed(field("workerModel"));
    const beta=await register(projectB,"Beta");
    assert.notEqual(alpha,beta);
    await draft("Beta");
    await choose(picker,alpha);
    await browser.waitUntil(async()=>await (await browser.$(field("objective"))).getValue()==="Alpha draft");
    assert.equal(await (await browser.$(field("criterion0"))).getValue(),"Alpha criterion");
    await choose(picker,beta);
    await browser.waitUntil(async()=>await (await browser.$(field("objective"))).getValue()==="Beta draft");
    await saveViewportScreenshot(join(artifacts,"02-assistant-beta.png"));
    assert.ok(processesContaining(appBinary).length > 0);
    assert.ok(processesContaining(sidecarDirectory).length > 0);
    await quitApp();
    await waitForProcessesGone(appBinary);
    await waitForProcessesGone(sidecarDirectory);
    await waitFor(() => portClosed(port), { timeoutMs: 10_000, message: "WebDriver port stayed open" });
  });
});
