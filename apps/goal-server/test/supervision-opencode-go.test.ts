import assert from "node:assert/strict";
import {test} from "node:test";
import {mkdtemp, realpath, mkdir, rm} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {execFileSync} from "node:child_process";
import {setTimeout as delay} from "node:timers/promises";
import {createDesktopHttpServer} from "../src/desktop-http";
import {packageCodex} from "../scripts/package-codex";
import {responsesFixture} from "./helpers/supervision-responses";
import {OPENCODE_GO_RESPONSES_BASE_URL} from "../../../packages/web-contracts/src/index";
import type {SupervisionSnapshot} from "../../../packages/web-contracts/src/wire";

const catalogURL = "https://opencode.ai/inference/go/v1/models";
const modelId = "deepseek-v4.1-flash";
const model = {
    id: modelId, type: "chat", name: "DeepSeek V4.1 Flash 1214",
    capabilities: {tools: {supported: true}}, modalities: {input: ["text"], output: ["text"]},
    api: {"chat-completions": {base_url: OPENCODE_GO_RESPONSES_BASE_URL}},
};
const key = "synthetic-go-key";
const roles = ["assistant","supervisor","worker","verifier"] as const;

test("Desktop authenticates Go model discovery, freezes selected IDs and sends a real Codex tool round-trip over the official Responses path",
    {timeout: 90_000}, async t => {
    const home = await mkdtemp(join(await realpath(tmpdir()), "lg-go-"));
    t.after(()=>rm(home,{recursive:true,force:true}));
    const root = join(home,"repo");
    await mkdir(root);
    execFileSync("git",["init","-q",root]);
    execFileSync("git",["-C",root,"-c","user.name=Test","-c","user.email=test@example.invalid","commit","--allow-empty","-qm","initial"]);
    await packageCodex(join(home,"bundle"));

    const fixture = await responsesFixture(t, ({tools, outputs}) => tools.includes("suggest_goal") && !outputs.length
        ? {name:"suggest_goal",args:{text:"Create a greeting."}} : undefined);
    const nativeFetch = globalThis.fetch;
    let catalogs = 0;
    const sessions: string[] = [];
    t.mock.method(globalThis,"fetch",async (input: Parameters<typeof nativeFetch>[0], init?: RequestInit) => {
        if (String(input) === catalogURL) {
            catalogs++;
            const headers = new Headers(init?.headers);
            assert.equal(init?.redirect,"error");
            if (headers.get("authorization") !== "Bearer " + key) return new Response("private error", {status:403});
            return Response.json({object:"list",data:[
                model,
                {...model,id:"gpt-6-luna",name:"GPT-6 Luna",api:{responses:{base_url:OPENCODE_GO_RESPONSES_BASE_URL}}},
                {...model,id:"no-tools",capabilities:{tools:{supported:false}}},
                {...model,id:"embedding",type:"embedding"},
                {...model,id:"no-text",modalities:{input:["image/png"],output:["image/png"]}},
                {id:"metadata-missing",object:"model"},
            ]});
        }
        if (String(input) === OPENCODE_GO_RESPONSES_BASE_URL + "/responses") {
            const headers = new Headers(init?.headers);
            assert.equal(headers.get("authorization"),"Bearer " + key);
            assert.equal(init?.redirect,"error");
            const thread = headers.get("thread-id");
            assert.ok(thread);
            assert.equal(headers.get("x-opencode-session"),thread);
            sessions.push(thread);
            const body = JSON.parse(String(init?.body));
            assert.equal(body.model,modelId);
            assert.equal(body.stream,true);
            assert.deepEqual(body.tools.map((tool:{name:string})=>tool.name).sort(),["goal_status","guide_goal","propose_goal","read_baseline","request_exploration","show_status","start_replacement","suggest_goal"]);
            return nativeFetch(fixture.endpoints[0]!.endpoint + "/responses",init);
        }
        if (!String(input).startsWith("http://127.0.0.1:")) throw Error("Unexpected upstream URL");
        return nativeFetch(input,init);
    });

    const server = createDesktopHttpServer({token:"desktop-test",env:{LAZYGOAL_HOME:home},
        supervisionBinary:join(home,"bundle/codex/bin/codex")});
    t.after(()=>server.close());
    const {origin} = await server.start();
    const headers = {authorization:"Bearer desktop-test","content-type":"application/json"};
    const request = async (command?:unknown,status=200) => {
        const response = await nativeFetch(origin+"/api/supervision",{headers,method:command?"POST":"GET",
            ...(command?{body:JSON.stringify(command)}:{})});
        assert.equal(response.status,status);
        const raw = await response.text();
        assert.ok(!raw.includes(key) && !raw.includes("private error"));
        return JSON.parse(raw);
    };

    const connection = {kind:"connection",protocol:"responses",label:"OpenCode Go",
        endpoint:OPENCODE_GO_RESPONSES_BASE_URL,secret:key};
    assert.equal((await request({...connection,secret:"bad-key"},409)).error,"opencode_go_key_rejected");
    assert.equal((await request()).connections.length,0);
    const added = (await request(connection)).connections[0];
    const catalogPath = origin+"/api/supervision/opencode-go/models?connectionId="+added.id+"&revision=1";
    assert.equal((await nativeFetch(catalogPath)).status,401);
    assert.equal(catalogs,2);
    const read = await nativeFetch(catalogPath,{headers});
    assert.equal(read.status,200);
    assert.deepEqual(await read.json(),{connectionId:added.id,revision:1,models:[
        {id:modelId,name:model.name},{id:"gpt-6-luna",name:"GPT-6 Luna"},
    ]});
    assert.equal((await nativeFetch(catalogPath.replace("revision=1","revision=2"),{headers})).status,409);
    assert.equal(catalogs,3);

    const bindings = Object.fromEntries(roles.map(role=>[role,{runtimeId:"codex",profileId:role,
        connectionId:added.id,revision:1,modelId}]));
    const env = {kind:"environment",name:"Go environment",root,workers:1,bindings};
    assert.equal((await request({...env,bindings:{...bindings,worker:{...bindings.worker,modelId:"no-tools"}}},409)).error,
        "opencode_go_model_unavailable");
    assert.equal((await request()).environments.length,0);
    const snapshot = await request(env) as SupervisionSnapshot;
    const environmentId = snapshot.environments[0]!.id;
    assert.equal(catalogs,5); // Each environment validates a selected connection once, not once per role.
    await request({kind:"ask",environmentId,revision:0,message:"Suggest a greeting."});
    for (let i=0;i<150 && (sessions.length < 2 || (await request()).environments[0].desk.messages.length < 2);i++) await delay(100);
    assert.equal((await request()).environments[0].desk.messages[1]?.text,"Create a greeting.");
    assert.equal(sessions.length,2);
    assert.equal(new Set(sessions).size,1);
    assert.ok(fixture.received.every(row=>row.model===modelId));

    for(let i=0;i<100 && (await request()).environments[0].desk.messages[0].replyState==="pending";i++)await delay(50);
    const previous=snapshot.environments[0]!.bindings;
    const change={kind:"models",id:environmentId,previous};
    const switchTo=(modelId:string)=>({...change,bindings:{...previous,assistant:{...previous.assistant,modelId}}});
    assert.equal((await request(switchTo("no-tools"),409)).error,"opencode_go_model_unavailable");
    const updated=(await request(switchTo("gpt-6-luna"))).environments[0];
    assert.equal(updated.bindings.assistant.modelId,"gpt-6-luna");
    assert.equal(updated.bindings.worker.modelId,modelId);
    assert.equal(updated.desk.messages[1].text,"Create a greeting.");

    const custom = (await request({...connection,label:"Other",endpoint:fixture.endpoints[1]!.endpoint})).connections[1];
    const before = catalogs;
    assert.equal((await nativeFetch(origin+"/api/supervision/opencode-go/models?connectionId="+custom.id+"&revision=1",{headers})).status,409);
    assert.equal(catalogs,before);
});
