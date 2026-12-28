import {isDeepStrictEqual} from "node:util";
import {conversation} from "./conversation.mjs";
import {ledger,decisionState} from "./ledger.mjs";
import { DatabaseSync } from "node:sqlite";
import { parentPort, workerData } from "node:worker_threads";
import { randomUUID } from "node:crypto";

const applicationId = 0x4c475350;
const { path, role } = workerData;
if (!parentPort || !["reader", "writer"].includes(role)) throw Error("Invalid database worker");
// 两条连接各持独立的 OS 文件锁。写线程故障后，读线程在宿主完成回调收尾前仍保留执行租约。
const lease = new DatabaseSync(path+"."+role+".lease");
try { lease.exec("BEGIN EXCLUSIVE"); }
catch { throw Error("Another supervision owner is active"); }
const db = new DatabaseSync(path, { readOnly: role === "reader" });
db.exec("PRAGMA busy_timeout=3500; PRAGMA foreign_keys=ON;");
const id = db.prepare("PRAGMA application_id").get().application_id;
const version = db.prepare("PRAGMA user_version").get().user_version;
const present = db.prepare("SELECT count(*) AS n FROM sqlite_schema").get().n;
if (!(id === applicationId && version === 1) && !(role === "writer" && !present && !id && !version)) {
    throw Error("Unsupported supervision database format");
}
if (role === "writer") {
    db.exec("PRAGMA journal_mode=WAL");
    db.exec(`BEGIN IMMEDIATE;
        CREATE TABLE IF NOT EXISTS connections(id TEXT PRIMARY KEY, label TEXT NOT NULL, endpoint TEXT NOT NULL, secret TEXT NOT NULL, revision INTEGER NOT NULL);
        CREATE TABLE IF NOT EXISTS environments(id TEXT PRIMARY KEY, supervisor TEXT UNIQUE NOT NULL, name TEXT NOT NULL, repository TEXT NOT NULL, bindings TEXT NOT NULL, workers INTEGER NOT NULL);
        CREATE TABLE IF NOT EXISTS desks(env TEXT PRIMARY KEY REFERENCES environments(id), body TEXT NOT NULL);
        CREATE TABLE IF NOT EXISTS goals(id TEXT PRIMARY KEY, env TEXT NOT NULL REFERENCES environments(id), request TEXT UNIQUE NOT NULL,
            confirmation TEXT NOT NULL, body TEXT NOT NULL);
        CREATE TABLE IF NOT EXISTS facts(id INTEGER PRIMARY KEY, goal TEXT NOT NULL REFERENCES goals(id), detail TEXT NOT NULL, consumed TEXT);
        CREATE TABLE IF NOT EXISTS dispatches(env TEXT NOT NULL,owner TEXT NOT NULL,key TEXT NOT NULL,digest TEXT NOT NULL,work TEXT NOT NULL,
          messageId TEXT NOT NULL,contextId TEXT NOT NULL,taskId TEXT UNIQUE,wire TEXT,state INTEGER NOT NULL DEFAULT 0, PRIMARY KEY(env,owner,key));
        CREATE TABLE IF NOT EXISTS login_models(model TEXT PRIMARY KEY);
        CREATE TABLE IF NOT EXISTS codex_runs(env TEXT NOT NULL, role TEXT NOT NULL, goal TEXT, delegation TEXT, attempt TEXT NOT NULL,
          generation TEXT NOT NULL, connection TEXT NOT NULL, model TEXT NOT NULL, revision INTEGER NOT NULL,cwd TEXT NOT NULL,phase TEXT NOT NULL,
          threadId TEXT,turnId TEXT,processGeneration TEXT,PRIMARY KEY(env,attempt,generation));
        CREATE UNIQUE INDEX IF NOT EXISTS one_open_worker ON codex_runs(env,delegation) WHERE role='worker' AND phase IN ('opening','running','unknown');
        PRAGMA application_id=${applicationId}; PRAGMA user_version=1; COMMIT`);
}
function checkBindings(bindings) {
    for (const role of ["assistant", "supervisor", "worker", "verifier"]) {
        const binding = bindings[role];
        const row = db.prepare("SELECT revision FROM connections WHERE id=?").get(binding.connectionId);
        if (!row || row.revision !== binding.revision || binding.connectionId==="codex-login" && !read.loginModels().includes(binding.modelId)) throw Error("Connection changed");
    }
}
function desk(env) {
    const row = db.prepare("SELECT body FROM desks WHERE env=?").get(env);
    return row ? JSON.parse(row.body) : {revision:0, messages:[]};
}
function saveDesk(env, value) {
    db.prepare("INSERT INTO desks VALUES(?,?) ON CONFLICT(env) DO UPDATE SET body=excluded.body").run(env, JSON.stringify(value));
}
function projectDesk(env) {
    const current = desk(env);
    const replies = db.prepare(`
        SELECT t.turn, d.state
        FROM assistant_topics t
        JOIN dispatches d ON d.env=t.env AND d.owner='lazygoal-host:assistant' AND d.key=t.turn
        WHERE t.env=? AND t.turn!='' AND d.state IN (1,2,4,5,7)
    `).all(env);
    if (!replies.length) return current;

    // A2A 的提交和运行都表示仍在等待，取消与失败需要分别提示。
    const states = new Map(replies.map(row => [row.turn, row.state]));
    for (const message of current.messages) {
        if (message.speaker !== "user") continue;
        const state = states.get(message.id);
        if (state === 1 || state === 2) message.replyState = "pending";
        if (state === 5) message.replyState = "interrupted";
        if (state === 4 || state === 7) message.replyState = "failed";
    }
    return current;
}
function projectGoal(row) {
    const g=JSON.parse(row.body);
    const {id, brief, revision, state, used, reserved, reason, decisions, delegations, candidate, evidence} = g;
    return {id, createdAt:g.createdAt, brief, revision, state, used, reserved, remaining:brief.maxTurns-used-reserved, reason, candidate, evidence,
        decisions:decisions.map(d=>({id:d.id,revision:d.revision,detail:d.detail,state:decisionState(db,g,d)})),
        delegations:delegations.map(({id,instruction,files,state,version,revision})=>({id,instruction,files,state,version,revision}))};
}
function createGoal(env,brief,requestId,confirmation,repository=JSON.parse(db.prepare("SELECT repository FROM environments WHERE id=?").get(env).repository)){
    const id=randomUUID();
    const goal={id,createdAt:Date.now(),brief,repository,revision:1,state:"queued",used:0,reserved:0,reason:"",decisions:[],delegations:[],candidate:"",evidence:[]};
    db.prepare("INSERT INTO goals VALUES(?,?,?,?,?)").run(id,env,requestId,confirmation,JSON.stringify(goal));
    db.prepare("INSERT INTO facts(goal,detail) VALUES(?,?)").run(id,"Goal confirmed");
    return id;
}
const chat=conversation(db,role==="writer",desk,saveDesk,projectGoal,createGoal);
const read = {
    recoveryScopes:chat.recoveryScopes,
    chatOutbound:chat.outbound,
    reviewTarget({environmentId,goalId}){
        const row=db.prepare("SELECT repository,body FROM environments e JOIN goals g ON g.env=e.id WHERE e.id=? AND g.id=?").get(environmentId,goalId);
        return {root:JSON.parse(row.repository).root,candidate:JSON.parse(row.body).candidate};
    },
    detail({environmentId,goalId,workerId}){
        const row=db.prepare("SELECT body FROM goals WHERE env=? AND id=?").get(environmentId,goalId);
        if(!row)throw Error("Unknown goal");
        const goal=JSON.parse(row.body);
        if(!workerId){
            if(goal.state!=="accepted")throw Error("Candidate has not been accepted");
            return {repository:goal.repository,candidate:goal.candidate,paths:[...new Set(goal.delegations.flatMap(d=>d.files))]};
        }
        if(!goal.delegations.some(d=>d.id===workerId))throw Error("Unknown worker");
        const events=db.prepare(`SELECT e.id,e.at,e.kind,e.title,e.text,e.peer,e.incoming FROM worker_events e
            JOIN turns t ON e.attempt=t.id WHERE e.delegation=? AND t.env=? AND t.goal=? ORDER BY e.id`)
            .all(workerId,environmentId,goalId).map(event=>({...event,incoming:!!event.incoming}));
        return {kind:"timeline",events};
    },
    pendingRefs(){
        return db.prepare(`SELECT e.id,e.intent,e.kind,t.env,t.goal,t.id AS attempt FROM effects e
            JOIN turns t ON t.id=e.attempt WHERE proof IS NULL AND kind IN ('integrate','publish') ORDER BY e.rowid`)
            .all().map(row=>({...row,intent:JSON.parse(row.intent)})).filter(row=>row.intent.version);
    },
    loginModels(){return db.prepare("SELECT model FROM login_models ORDER BY model").all().map(x=>x.model);},
    codexRun({environmentId,attemptId,generation}) {
        return db.prepare("SELECT * FROM codex_runs WHERE env=? AND attempt=? AND generation=?").get(environmentId,attemptId,generation) ?? null;
    },
    taskById({env,owner,id}) {
        return db.prepare("SELECT * FROM dispatches WHERE env=? AND owner=? AND taskId=?").get(env,owner,id) ?? null;
    },
    snapshot() {
        return {
            connections: db.prepare("SELECT id, label, endpoint, revision FROM connections WHERE id!='codex-login' OR EXISTS(SELECT 1 FROM login_models) ORDER BY rowid").all(),
            environments: db.prepare("SELECT * FROM environments ORDER BY rowid").all().map(row => ({
                ...row, desk:{...projectDesk(row.id), explorations:chat.grants(row.id),proposals:chat.proposals(row.id),goals:db.prepare("SELECT body FROM goals WHERE env=? ORDER BY rowid DESC").all(row.id).map(projectGoal)}, repository: JSON.parse(row.repository), bindings: JSON.parse(row.bindings),
            })),
        };
    },
    connection({ id }) { return db.prepare("SELECT * FROM connections WHERE id=?").get(id) ?? null; },
};
const turns=ledger(db,role==="writer",chat.observe,chat.includeDeferredGuidance);
const write = {
    ...turns.commands,
    recover({invalidRepositories=[]}={}){
        turns.commands.recover();
        chat.recover(invalidRepositories);
    },
    chatMessage: chat.message,
    chatStatus:chat.status,
    chatGuide:chat.guide,
    startReplacement:chat.startReplacement,
    chooseOriginal:cmd=>chat.chooseOriginal(cmd,turns.commands.control),
    propose:chat.propose,
    decideProposal:chat.decideProposal,
    chatReply: chat.reply,
    requestGrant:chat.requestGrant,
    admitRead:chat.admitRead,
    expireGrant:chat.expireGrant,
    decideGrant:chat.decideGrant,
    deskCommand(command) {
        const {kind,environmentId:env,revision,brief,requestId} = command;
        const current = desk(env);
        if(kind==="confirm"){
            const receipt=db.prepare("SELECT id, confirmation FROM goals WHERE request=?").get(requestId);
            if(receipt){
                if(receipt.confirmation!==JSON.stringify(command))throw Error("Confirmation conflict");
                return receipt.id;
            }
        }
        if(current.revision!==revision)throw Error("Draft changed");
        current.revision++;
        if(kind==="draft")current.draft=brief;
        else if(kind==="ask"){
            current.messages.push({speaker:"user",text:command.message});
            saveDesk(env,current);
            return {revision:current.revision, messages:current.messages.slice(-8), draft:current.draft};
        } else if(kind==="confirm"){
            if(!brief || JSON.stringify(current.draft)!==JSON.stringify(brief))throw Error("Draft changed");
            const id=createGoal(env,brief,requestId,JSON.stringify(command));
            delete current.draft;
            saveDesk(env,current);
            return id;
        } else throw Error("Unexpected command");
        saveDesk(env,current);
    },
    assistantReply({identity,threadId,turnId,text,revision}) {
        const run=read.codexRun(identity);
        const current=desk(identity.environmentId);
        if(run?.phase!=="running" || run.role!=="assistant" || run.goal!==null || run.threadId!==threadId ||
            run.turnId!==turnId || current.revision!==revision)throw Error("Stale reply");
        current.messages.push({speaker:"assistant",text});
        saveDesk(identity.environmentId,current);
    },
    loginModels({models}) {
        const had=read.loginModels().length>0;
        db.exec("DELETE FROM login_models");
        for(const id of models??[])db.prepare("INSERT INTO login_models(model) VALUES(?)").run(id);
        if(models?.length)db.prepare("INSERT OR IGNORE INTO connections VALUES('codex-login','ChatGPT','https://api.openai.com/v1','',1)").run();
        if(had!==!!models?.length && had)db.prepare("UPDATE connections SET revision=revision+1 WHERE id='codex-login'").run();
    },
    reserveRun({identity:x,connectionId,modelId,revision,cwd}) {
        turns.admission(x);
        const prior=x.role==="worker" && db.prepare("SELECT * FROM codex_runs WHERE env=? AND role='worker' AND delegation=? ORDER BY rowid DESC LIMIT 1").get(x.environmentId,x.delegationId);
        if(prior && (prior.phase!=="completed" && prior.phase!=="interrupted" || prior.goal!==x.goalId || prior.connection!==connectionId || prior.model!==modelId || prior.revision!==revision || prior.cwd!==cwd || !prior.threadId))throw Error("Worker reconciliation required");
        db.prepare("INSERT INTO codex_runs(env,role,goal,delegation,attempt,generation,connection,model,revision,cwd,phase) VALUES(?,?,?,?,?,?,?,?,?,?,'opening')")
          .run(x.environmentId,x.role,x.goalId,x.delegationId,x.attemptId,x.generation,connectionId,modelId,revision,cwd);
        return prior?.threadId ?? null;
    },
    bindRun({identity:x,threadId,turnId,processGeneration}) {
        turns.bind(x,turnId);
        const r=read.codexRun(x);
        if(!r || r.phase!=="opening" || r.threadId && r.threadId!==threadId || r.processGeneration && r.processGeneration!==processGeneration) throw Error("Role binding changed");
        db.prepare("UPDATE codex_runs SET threadId=?,turnId=?,processGeneration=?,phase=? WHERE env=? AND attempt=? AND generation=?")
          .run(threadId,turnId??null,processGeneration,turnId?"running":"opening",x.environmentId,x.attemptId,x.generation);
    },
    receiveGuidance({identity:x,threadId,turnId,processGeneration}) {
        const r=read.codexRun(x);
        if(!r || x.role!=="supervisor" || r.role!==x.role || r.goal!==x.goalId || r.delegation!==x.delegationId ||
            r.threadId!==threadId || r.turnId!==turnId || r.processGeneration!==processGeneration ||
            r.phase!=="running" || !turnId)return;
        const t=db.prepare("SELECT * FROM turns WHERE id=?").get(x.attemptId);
        if(!t || t.env!==x.environmentId || t.generation!==x.generation || t.role!==x.role ||
            t.goal!==x.goalId || t.delegation!==x.delegationId || t.phase!=="running")return;
        chat.receiveGuidance(x,turnId);
    },
    finishRun({identity:x,phase,threadId,turnId,processGeneration,finalText}) {
        const receipt={};
        if(threadId!==undefined)receipt.threadId=threadId;
        if(turnId!==undefined)receipt.turnId=turnId;
        if(processGeneration!==undefined)receipt.processGeneration=processGeneration;
        const settled=turns.finish(x,phase,receipt);
        if(!["completed","interrupted","unknown"].includes(phase))throw Error("Unknown role outcome");
        if(settled && x.role==="assistant")chat.finalize({identity:x,phase,threadId,turnId,finalText});
        if(settled)db.prepare("UPDATE codex_runs SET phase=? WHERE env=? AND attempt=? AND generation=? AND phase IN ('opening','running','unknown')")
          .run(phase,x.environmentId,x.attemptId,x.generation);
    },
    intent({env,owner,key,digest,work,messageId,contextId}) {
        const old=db.prepare("SELECT * FROM dispatches WHERE env=? AND owner=? AND key=?").get(env,owner,key);
        if(old){if(old.digest!==digest)throw Error("Dispatch conflict");return {messageId:old.messageId,contextId:old.contextId};}
        db.prepare("INSERT INTO dispatches (env,owner,key,digest,work,messageId,contextId) VALUES(?,?,?,?,?,?,?)").run(env,owner,key,digest,work,messageId,contextId);
        return {messageId,contextId};
    },
    claimTask({env,owner,key,prompt,id,contextId}) {
        const row=db.prepare("SELECT * FROM dispatches WHERE env=? AND owner=? AND key=?").get(env,owner,key);
        if(!row || JSON.parse(row.work).prompt!==prompt || row.messageId!==id || row.contextId!==contextId)throw Error("Dispatch conflict");
        if(row.taskId)return {created:false,row};
        const taskId=randomUUID();
        const wire=JSON.stringify({id:taskId,contextId:row.contextId,status:{state:"TASK_STATE_SUBMITTED"}});
        db.prepare("UPDATE dispatches SET taskId=?,wire=?,state=1 WHERE env=? AND owner=? AND key=?").run(taskId,wire,env,owner,key);
        if(owner==="lazygoal-host:worker"){
            const turn=db.prepare("SELECT * FROM turns WHERE env=? AND id=? AND role='worker'").get(env,key);
            if(turn){
                const goal=JSON.parse(db.prepare("SELECT body FROM goals WHERE id=?").get(turn.goal).body);
                const worker=goal.delegations.find(d=>d.id===turn.delegation);
                let text=turn.prompt;
                if(text.startsWith("{")){
                    const message=JSON.parse(text);
                    text=message.rework?[message.rework,...message.feedback].join("\n"):
                        message.instruction??message.resume??message.text??worker.instruction;
                }
                db.prepare(`INSERT INTO worker_events(attempt,delegation,at,kind,title,text,incoming)
                    VALUES(?,?,?,'dispatch',?,?,1)`).run(key,turn.delegation,Date.now(),taskId,text);
            }
        }
        return {created:true,row:{...row,wire,taskId}};
    },
    taskUpdate({env,owner,id,wire,state}) {
        const old=db.prepare("SELECT state FROM dispatches WHERE env=? AND owner=? AND taskId=?").get(env,owner,id);
        if(!old)throw Error("Unknown task");
        if(old.state===2 && state===1 || [3,4,5,7].includes(old.state) && old.state!==state)throw Error("Terminal task cannot change state");
        db.prepare("UPDATE dispatches SET wire=?,state=? WHERE env=? AND owner=? AND taskId=?").run(wire,state,env,owner,id);
    },
    connection({ label, endpoint, secret, id, revision }) {
        if(id==="codex-login")throw Error("Managed connection");
        if (id == null) {
            const key = randomUUID();
            db.prepare("INSERT INTO connections VALUES(?,?,?,?,1)").run(key, label, endpoint, secret);
            return key;
        }
        if (db.prepare("UPDATE connections SET label=?, endpoint=?, secret=?, revision=revision+1 WHERE id=? AND revision=?")
            .run(label, endpoint, secret, id, revision).changes !== 1) throw Error("Connection changed");
        return id;
    },
    models({id,previous,bindings}) {
        const row=db.prepare("SELECT bindings FROM environments WHERE id=?").get(id);
        if(!row || !isDeepStrictEqual(JSON.parse(row.bindings),previous))throw Error("Connection changed");
        checkBindings(bindings);
        if(isDeepStrictEqual(previous,bindings))return;
        const busy=db.prepare(`SELECT 1 FROM goals WHERE env=? AND json_extract(body,'$.state') NOT IN ('accepted','failed','cancelled')
            UNION ALL SELECT 1 FROM dispatches d JOIN assistant_topics t ON t.env=d.env AND t.turn=d.key
            WHERE d.env=? AND d.owner='lazygoal-host:assistant' AND d.state IN (1,2)
            UNION ALL SELECT 1 FROM codex_runs WHERE env=? AND phase IN ('opening','running') LIMIT 1`).get(id,id,id);
        if(busy)throw Error("Environment busy");
        chat.expireBindings(id);
        db.prepare("UPDATE environments SET bindings=? WHERE id=?").run(JSON.stringify(bindings),id);
    },
    environment({ name, repository, bindings, workers }) {
        checkBindings(bindings);
        const key = randomUUID();
        db.prepare("INSERT INTO environments VALUES(?,?,?,?,?,?)").run(key, randomUUID(), name, JSON.stringify(repository), JSON.stringify(bindings), workers);
        return key;
    },
};
parentPort.on("message", request => {
    if (typeof request?.id !== "number" || !Object.hasOwn(role === "reader" ? read : write,request.method)) {
        throw Error("Invalid database request");
    }
    try {
        db.exec(role === "writer" ? "BEGIN IMMEDIATE" : "BEGIN");
        const result = (role === "reader" ? read : write)[request.method](request.input);
        db.exec("COMMIT");
        parentPort.postMessage({ id: request.id, ok: true, result });
    } catch (error) {
        if (db.isTransaction) db.exec("ROLLBACK");
        parentPort.postMessage({ id: request.id, ok: false, error: ["Environment busy","Connection changed","Dispatch conflict","Proposal changed","Proposal is no longer pending","Stale exploration request","Stale decision","Decision closed","Decision unavailable"].includes(error.message) ? error.message : "Database command failed" });
    }
});
parentPort.postMessage({ready:true});
