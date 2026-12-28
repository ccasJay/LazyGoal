import {randomUUID} from "node:crypto";

// 同一环境只有一个可见对话。内部 topic 标识一项委托，而不是第二条聊天线程。
export function conversation(db, writer, desk, saveDesk, projectGoal, createGoal) {
    if (writer) db.exec(`
        CREATE TABLE IF NOT EXISTS assistant_topics (
            env TEXT NOT NULL REFERENCES environments(id), id TEXT NOT NULL, turn TEXT NOT NULL,
            goal TEXT REFERENCES goals(id), PRIMARY KEY(env,id));
        CREATE TABLE IF NOT EXISTS assistant_reply_receipts (
            env TEXT NOT NULL,attempt TEXT NOT NULL,PRIMARY KEY(env,attempt));
        CREATE TABLE IF NOT EXISTS assistant_status_reads (env TEXT NOT NULL,attempt TEXT NOT NULL,goal TEXT NOT NULL REFERENCES goals(id),PRIMARY KEY(env,attempt));
        CREATE TABLE IF NOT EXISTS assistant_replacements (
            env TEXT NOT NULL, source TEXT NOT NULL, topic TEXT NOT NULL UNIQUE, original TEXT NOT NULL REFERENCES goals(id),
            choice TEXT, proposalRevision INTEGER, goalRevision INTEGER,
            PRIMARY KEY(env,source));
        CREATE TABLE IF NOT EXISTS assistant_guidance (
            env TEXT NOT NULL, message TEXT NOT NULL, topic TEXT NOT NULL, goal TEXT NOT NULL REFERENCES goals(id),
            fact INTEGER NOT NULL UNIQUE, state TEXT NOT NULL, receipt TEXT,
            PRIMARY KEY(env,message));
        CREATE TABLE IF NOT EXISTS assistant_events (
            env TEXT NOT NULL,goal TEXT NOT NULL REFERENCES goals(id),event TEXT NOT NULL,
            PRIMARY KEY(env,goal,event));
        CREATE TABLE IF NOT EXISTS assistant_proposals (
            env TEXT NOT NULL, topic TEXT NOT NULL, id TEXT UNIQUE NOT NULL, body TEXT NOT NULL,
            PRIMARY KEY(env,topic), FOREIGN KEY(env,topic) REFERENCES assistant_topics(env,id));
        CREATE TABLE IF NOT EXISTS assistant_reads (env TEXT NOT NULL, attempt TEXT NOT NULL, grant TEXT NOT NULL, PRIMARY KEY(env,attempt));
        CREATE TABLE IF NOT EXISTS assistant_grants (
            env TEXT NOT NULL, topic TEXT NOT NULL, id TEXT UNIQUE NOT NULL, body TEXT NOT NULL,
            PRIMARY KEY(env,topic), FOREIGN KEY(env,topic) REFERENCES assistant_topics(env,id));
        CREATE TABLE IF NOT EXISTS assistant_inputs (
            env TEXT NOT NULL, id TEXT NOT NULL, topic TEXT NOT NULL, payload TEXT NOT NULL,
            PRIMARY KEY(env,id), FOREIGN KEY(env,topic) REFERENCES assistant_topics(env,id));
    `);
    const proposals=env=>db.prepare("SELECT body FROM assistant_proposals WHERE env=? ORDER BY rowid").all(env).map(row=>JSON.parse(row.body));
    const proposal=(env,topicId)=>{const row=db.prepare("SELECT body FROM assistant_proposals WHERE env=? AND topic=?").get(env,topicId);return row?JSON.parse(row.body):null;};
    function saveProposal(env,p){
        db.prepare("INSERT INTO assistant_proposals VALUES(?,?,?,?) ON CONFLICT(env,topic) DO UPDATE SET body=excluded.body")
            .run(env,p.topicId,p.id,JSON.stringify(p));
    }
    const grants=(env)=>db.prepare("SELECT body FROM assistant_grants WHERE env=? ORDER BY rowid").all(env).map(row=>JSON.parse(row.body));
    const grant=(env,id)=>{const row=db.prepare("SELECT body FROM assistant_grants WHERE env=? AND topic=?").get(env,id);return row?JSON.parse(row.body):null;};
    const topic = (env,id) => db.prepare("SELECT * FROM assistant_topics WHERE env=? AND id=?").get(env,id);
    const append = (env,speaker,text,topicId,goalId,id=randomUUID()) => {
        const current=desk(env);
        current.messages.push({id,topicId,...(goalId?{goalId}:{}),speaker,text});
        saveDesk(env,current);
    };
    function active(call) {
        const {identity:x,threadId,turnId}=call;
        const run=db.prepare("SELECT * FROM codex_runs WHERE env=? AND attempt=? AND generation=?")
            .get(x.environmentId,x.attemptId,x.generation);
        const t=topic(x.environmentId,x.generation);
        if(!t || t.turn!==x.attemptId || run?.phase!=="running" || run.role!=="assistant" ||
            run.threadId!==threadId || run.turnId!==turnId || run.goal!==null) throw Error("Stale reply");
        return t;
    }
    function unconfirmedReplacement(env,topicId){
        const t=topic(env,topicId);
        if(!t || t.goal)return null;
        return db.prepare("SELECT original FROM assistant_replacements WHERE env=? AND topic=?").get(env,topicId)?.original??null;
    }
    function userMessages(env,topicId){
        const from=db.prepare("SELECT source FROM assistant_replacements WHERE env=? AND topic=?").get(env,topicId);
        return desk(env).messages.filter(m=>m.speaker==="user" && (m.topicId===topicId || m.id===from?.source)).slice(-12).map(m=>m.text);
    }
    function message(command) {
        const env=command.environmentId;
        const id=command.messageId??randomUUID();
        const payload=JSON.stringify([command.message,command.topicId??null,command.goalId??null,command.revise??null]);
        const old=db.prepare("SELECT payload FROM assistant_inputs WHERE env=? AND id=?").get(env,id);
        if(old){if(old.payload!==payload)throw Error("Message conflict");return null;}
        let t=command.topicId?topic(env,command.topicId):null;
        if(command.topicId && !t)throw Error("Unknown delegation");
        if(command.goalId){
            if(!db.prepare("SELECT id FROM goals WHERE env=? AND id=?").get(env,command.goalId))throw Error("Unknown goal");
            if(t && t.goal!==command.goalId)throw Error("Goal changed");
            t??=db.prepare("SELECT * FROM assistant_topics WHERE env=? AND goal=?").get(env,command.goalId);
        }
        const topicId=t?.id??randomUUID();
        const goalId=t?.goal??command.goalId??null;
        const previous=proposal(env,topicId);
        if(command.revise){
            if(!previous || previous.id!==command.revise.id || previous.revision!==command.revise.revision || previous.state!=="pending")
                throw Error("Proposal changed");
            previous.state="revising";
            saveProposal(env,previous);
        }
        if(!t)db.prepare("INSERT INTO assistant_topics VALUES(?,?,?,?)").run(env,topicId,id,goalId);
        else db.prepare("UPDATE assistant_topics SET turn=? WHERE env=? AND id=?").run(id,env,topicId);
        db.prepare("INSERT INTO assistant_inputs VALUES(?,?,?,?)").run(env,id,topicId,payload);
        append(env,"user",command.message,topicId,goalId,id);
        // 不向新委托发送其他委托中的模型输出或探索材料。保留来源明确的本项用户指令。
        const transcript=desk(env).messages;
        const messages=userMessages(env,topicId);
        // 普通讨论可以延续，但受目标、提案或探索约束的材料不能借助历史回复进入其他委托。
        const publicTopics=new Set(db.prepare(`SELECT t.id FROM assistant_topics t WHERE t.env=? AND t.goal IS NULL
            AND NOT EXISTS(SELECT 1 FROM assistant_replacements x WHERE x.env=t.env AND x.topic=t.id)
            AND NOT EXISTS(SELECT 1 FROM assistant_grants g WHERE g.env=t.env AND g.topic=t.id)
            AND NOT EXISTS(SELECT 1 FROM assistant_proposals p WHERE p.env=t.env AND p.topic=t.id)
            AND NOT EXISTS(SELECT 1 FROM assistant_status_reads s WHERE s.env=t.env AND (s.attempt=t.turn OR EXISTS
                (SELECT 1 FROM assistant_inputs i WHERE i.env=t.env AND i.id=s.attempt AND i.topic=t.id)))`).all(env).map(t=>t.id));
        const discussion=transcript.filter(m=>m.id!==id && !m.goalId && publicTopics.has(m.topicId) &&
            (t?m.topicId===topicId:true) && (m.speaker==="user" || m.speaker==="assistant")).slice(-8)
            .map(m=>({speaker:m.speaker,text:m.text.slice(0,2048)}));
        const goals=db.prepare("SELECT id FROM goals WHERE env=? ORDER BY rowid DESC LIMIT 32").all(env).map(row=>row.id);
        const row=goalId?db.prepare("SELECT body FROM goals WHERE env=? AND id=?").get(env,goalId):null;
        const authorization=grant(env,topicId);
        const includePrevious=previous && ["pending","revising"].includes(previous.state) && (!authorization || authorization.state==="approved");
        if(includePrevious && authorization)db.prepare("INSERT OR IGNORE INTO assistant_reads VALUES(?,?,?)").run(env,id,authorization.id);
        const goal=row?projectGoal(row):null;
        const facts=goal?{id:goal.id,state:goal.state,used:goal.used,reserved:goal.reserved,remaining:goal.remaining,
            candidate:goal.candidate,reason:goal.reason,delegations:goal.delegations.map(d=>({id:d.id,state:d.state,version:d.version})),
            checks:goal.evidence.length}:null;
        const replacementFor=unconfirmedReplacement(env,topicId);
        return {topicId,id,messages,discussion,goals,goal:facts,...(replacementFor?{replacementFor}:{}),
            ...(includePrevious?{previousProposal:previous.brief}:{}),
            ...(authorization?{explorationState:authorization.state,...(authorization.state==="approved"?{approvedFiles:authorization.paths}:{})}:{})};
    }
    function reply(call,t=active(call)){
        const receipt=db.prepare("INSERT OR IGNORE INTO assistant_reply_receipts VALUES(?,?)").run(t.env,t.turn);
        if(!receipt.changes)return;
        const status=db.prepare("SELECT goal FROM assistant_status_reads WHERE env=? AND attempt=?").get(t.env,t.turn);
        append(t.env,"assistant",call.text,t.id,t.goal??status?.goal);
    }
    // A conventional final message is also a valid assistant answer. Commit it
    // with the role outcome, never from deltas or a non-current Turn.
    function finalize(call){
        if(call.phase!=="completed" || typeof call.finalText!=="string" || !call.finalText.trim())return;
        let t;
        try{t=active(call);}catch{return;}
        reply({...call,text:call.finalText},t);
    }
    function scope(env,repository){
        const registered=JSON.parse(db.prepare("SELECT repository FROM environments WHERE id=?").get(env).repository);
        if(repository && Object.keys(registered).some(k=>k!=="baseline" && registered[k]!==repository[k]))
            throw Error("Registered repository identity changed");
        const row=db.prepare("SELECT repository,bindings FROM environments WHERE id=?").get(env);
        const bindings=JSON.parse(row.bindings);
        const destinations=Object.entries(bindings).map(([role,b])=>{
            const c=db.prepare("SELECT revision,endpoint FROM connections WHERE id=?").get(b.connectionId);
            if(c?.revision!==b.revision)throw Error("Connection changed");
            return {role,modelId:b.modelId,connectionId:b.connectionId,revision:b.revision,endpoint:c.endpoint};
        });
        return {repository:repository??registered,bindings,destinations};
    }
    function propose(call){
        const t=active(call);
        if(t.goal)throw Error("Cannot rewrite a confirmed goal");
        const old=proposal(t.env,t.id);
        if(old?.state==="started")throw Error("Goal already confirmed");
        const g=grant(t.env,t.id);
        if(g?.state==="pending")throw Error("Exploration has no decision");
        const previousRepository=old?.repository??g?.repository;
        if(previousRepository && JSON.stringify(previousRepository)!==JSON.stringify(call.repository))
            throw Error("Delegation baseline changed. Start a new delegation from the current baseline.");
        const p={id:old?.id??randomUUID(),topicId:t.id,revision:(old?.revision??0)+1,state:"pending",brief:call.brief,...scope(t.env,call.repository)};
        const origin=db.prepare("SELECT original,choice FROM assistant_replacements WHERE env=? AND topic=?").get(t.env,t.id);
        if(origin)p.original={goalId:origin.original,...(origin.choice?{choice:origin.choice}:{})};
        saveProposal(t.env,p);
    }
    function decideProposal(cmd){
        const row=db.prepare("SELECT body,topic FROM assistant_proposals WHERE env=? AND id=?").get(cmd.environmentId,cmd.proposalId);
        if(!row)throw Error("Unknown proposal");
        const p=JSON.parse(row.body);
        if(p.revision!==cmd.revision)throw Error("Proposal changed");
        if(p.state==="started" && cmd.approve)return p.goalId;
        if(p.state!=="pending")throw Error("Proposal is no longer pending");
        if(!cmd.approve){
            p.state="declined";saveProposal(cmd.environmentId,p);
            db.prepare("UPDATE assistant_topics SET turn='' WHERE env=? AND id=?").run(cmd.environmentId,p.topicId);
            return;
        }
        if(p.original && !p.original.choice)throw Error("Choose how to handle the original goal first");
        let current;
        try{current=scope(cmd.environmentId,p.repository);}catch{ /* A previously visible destination is no longer current. */ }
        if(!cmd.baselineValid || !current || JSON.stringify(current.bindings)!==JSON.stringify(p.bindings) ||
            JSON.stringify(current.destinations)!==JSON.stringify(p.destinations)){
            p.state="expired";saveProposal(cmd.environmentId,p);
            append(cmd.environmentId,"host",!cmd.baselineValid?"Proposal expired: the repository baseline changed. Request a new delegation from the current baseline.":
                "Proposal expired: a role connection changed. Check the environment bindings before requesting a new proposal.",p.topicId,null);
            return "expired";
        }
        p.goalId=createGoal(cmd.environmentId,p.brief,p.id+":"+p.revision,JSON.stringify([p.id,p.revision,p.brief,current]),p.repository);
        p.state="started";saveProposal(cmd.environmentId,p);
        db.prepare("UPDATE assistant_topics SET goal=?,turn='' WHERE env=? AND id=?").run(p.goalId,cmd.environmentId,p.topicId);
        append(cmd.environmentId,"host","Goal started.",p.topicId,p.goalId);
        return p.goalId;
    }
    function requestGrant(call){
        const t=active(call);
        if(t.goal || grant(t.env,t.id))throw Error("Exploration was already decided or requested");
        const row=db.prepare("SELECT repository,bindings FROM environments WHERE id=?").get(t.env);
        const binding=JSON.parse(row.bindings).assistant;
        const connection=db.prepare("SELECT endpoint,revision FROM connections WHERE id=?").get(binding.connectionId);
        if(connection?.revision!==binding.revision)throw Error("Connection changed");
        const previous=proposal(t.env,t.id);
        if(previous && JSON.stringify(previous.repository)!==JSON.stringify(call.repository))
            throw Error("Delegation baseline changed. Start a new delegation.");
        const g={id:randomUUID(),topicId:t.id,revision:1,state:"pending",paths:call.paths,reason:call.reason,
            repository:scope(t.env,call.repository).repository,binding,endpoint:connection.endpoint};
        db.prepare("INSERT INTO assistant_grants VALUES(?,?,?,?)").run(t.env,t.id,g.id,JSON.stringify(g));
    }
    function decideGrant(cmd){
        const row=db.prepare("SELECT * FROM assistant_grants WHERE env=? AND id=?").get(cmd.environmentId,cmd.grantId);
        if(!row)throw Error("Unknown exploration request");
        const g=JSON.parse(row.body);
        if(g.state!=="pending" || g.revision!==cmd.revision)throw Error("Stale exploration request");
        const connection=db.prepare("SELECT revision FROM connections WHERE id=?").get(g.binding.connectionId);
        g.state=!cmd.approve?"declined":cmd.baselineValid && connection?.revision===g.binding.revision?"approved":"expired";
        g.revision++;
        db.prepare("UPDATE assistant_grants SET body=? WHERE env=? AND id=?").run(JSON.stringify(g),row.env,g.id);
        append(row.env,"host",g.state==="approved"?"Exploration allowed.":g.state==="declined"?"Exploration declined. You can continue without repository context.":"Exploration expired. No repository content was sent.",row.topic,null);
        if(g.state!=="approved")return null;
        const id=randomUUID();
        db.prepare("UPDATE assistant_topics SET turn=? WHERE env=? AND id=?").run(id,row.env,row.topic);
        const replacementFor=unconfirmedReplacement(row.env,g.topicId);
        return {id,topicId:g.topicId,messages:userMessages(row.env,g.topicId),approvedFiles:g.paths,...(replacementFor?{replacementFor}:{})};
    }
    function outbound(identity){
        const env=identity.environmentId;
        const t=topic(env,identity.generation);
        if(t){
            const binding=JSON.parse(db.prepare("SELECT bindings FROM environments WHERE id=?").get(env).bindings).assistant;
            if(db.prepare("SELECT revision FROM connections WHERE id=?").get(binding.connectionId)?.revision!==binding.revision)
                throw Error("Assistant connection changed");
        }
        if(!t)return null; // Runtime can also execute standalone, non-conversational role checks.
        if(t.turn!==identity.attemptId)throw Error("Conversation moved on");
        const g=grant(env,t.id);
        if(!g || g.state!=="approved"){
            if(db.prepare("SELECT 1 FROM assistant_reads WHERE env=? AND attempt=?").get(env,identity.attemptId))throw Error("Exploration no longer valid");
            return null;
        }
        const c=db.prepare("SELECT revision,endpoint FROM connections WHERE id=?").get(g.binding.connectionId);
        if(c?.revision!==g.binding.revision || c.endpoint!==g.endpoint)throw Error("Exploration connection changed");
        return g;
    }
    function admitRead(call){
        active(call);
        const g=outbound(call.identity);
        if(!g || !g.paths.includes(call.path))throw Error("File not authorized");
        db.prepare("INSERT OR IGNORE INTO assistant_reads VALUES(?,?,?)").run(call.identity.environmentId,call.identity.attemptId,g.id);
        return g;
    }
    function expireBindings(env){
        for(const p of proposals(env)){
            if(p.state==="pending" || p.state==="revising"){
                p.state="expired";
                saveProposal(env,p);
            }
        }
        for(const g of grants(env)){
            if(g.state!=="approved" && g.state!=="pending")continue;
            g.state="expired";
            g.revision++;
            db.prepare("UPDATE assistant_grants SET body=? WHERE env=? AND id=?").run(JSON.stringify(g),env,g.id);
        }
    }
    function expireGrant({env,id}){
        const row=db.prepare("SELECT body FROM assistant_grants WHERE env=? AND id=?").get(env,id);
        if(!row)return;
        const g=JSON.parse(row.body);
        if(g.state!=="approved")return;
        g.state="expired";g.revision++;
        db.prepare("UPDATE assistant_grants SET body=? WHERE env=? AND id=?").run(JSON.stringify(g),env,id);
        append(env,"host","Exploration expired. Continue without repository context.",g.topicId,null);
    }
    function resolveTarget(t,requested){
        // 独立待确认提案不是原 Goal 的继续。即使仅有原来一个 Goal 也不能推断绑定。
        if(unconfirmedReplacement(t.env,t.id))return null;
        const records=db.prepare("SELECT body FROM goals WHERE env=? ORDER BY rowid").all(t.env).map(projectGoal);
        const input=db.prepare("SELECT payload FROM assistant_inputs WHERE env=? AND id=?").get(t.env,t.turn);
        const words=input?String(JSON.parse(input.payload)[0]).toLowerCase():"";
        const matches=records.filter(g=>words.includes(g.id.toLowerCase()) || words.includes(g.brief.objective.toLowerCase()));
        const allowed=t.goal?records.filter(g=>g.id===t.goal):matches.length?matches:records.length===1?records:[];
        if(allowed.length!==1 || requested && allowed[0].id!==requested)return null;
        return allowed[0];
    }
    function status(call){
        const t=active(call);
        const g=resolveTarget(t,call.goalId);
        if(!g)
            return {clarify:"Choose a goal by its exact name or ID, or select the task in the sidebar. Do not guess."};
        db.prepare("INSERT OR REPLACE INTO assistant_status_reads VALUES(?,?,?)").run(t.env,t.turn,g.id);
        return {id:g.id,state:g.state,reason:g.reason,used:g.used,reserved:g.reserved,remaining:g.remaining,candidate:g.candidate,
            workers:g.delegations.map(d=>({id:d.id,state:d.state,version:d.version})),checkCount:g.evidence.length,
            accepted:g.state==="accepted",userBranchUpdated:false};
    }
    function startReplacement(call){
        const t=active(call);
        if(unconfirmedReplacement(t.env,t.id))
            throw Error("This is already a separate proposal");
        const original=resolveTarget(t,call.goalId);
        if(!original || !["queued","running","reviewing","blocked"].includes(original.state))throw Error("Identify an active goal first");
        if(db.prepare("SELECT 1 FROM assistant_guidance WHERE env=? AND message=?").get(t.env,t.turn))throw Error("Message already sent as guidance");
        const prior=db.prepare("SELECT original FROM assistant_replacements WHERE env=? AND source=?").get(t.env,t.turn);
        if(prior){
            if(prior.original!==original.id)throw Error("Original goal changed");
            return null;
        }
        const source=db.prepare("SELECT payload FROM assistant_inputs WHERE env=? AND id=?").get(t.env,t.turn);
        if(!source)throw Error("Missing user message");
        if(!t.goal)db.prepare("UPDATE assistant_topics SET goal=? WHERE env=? AND id=?").run(original.id,t.env,t.id);
        const id=randomUUID(),topicId=randomUUID();
        db.prepare("INSERT INTO assistant_topics VALUES(?,?,?,NULL)").run(t.env,topicId,id);
        db.prepare("INSERT INTO assistant_replacements(env,source,topic,original) VALUES(?,?,?,?)").run(t.env,t.turn,topicId,original.id);
        append(t.env,"host","Preparing a separate proposal. Original goal "+original.id+" is unchanged.",topicId,null);
        // 独立 Turn 只接收本条用户要求，不复制原任务的探索、候选、数据和批准。
        return {id,topicId,messages:[JSON.parse(source.payload)[0]],replacementFor:original.id};
    }
    function chooseOriginal(cmd,control){
        const env=cmd.environmentId;
        const row=db.prepare("SELECT topic,body FROM assistant_proposals WHERE env=? AND id=?").get(env,cmd.proposalId);
        if(!row)throw Error("Unknown proposal");
        const p=JSON.parse(row.body);
        const origin=db.prepare("SELECT * FROM assistant_replacements WHERE env=? AND topic=?").get(env,row.topic);
        if(!origin || origin.original!==cmd.goalId || p.original?.goalId!==cmd.goalId)throw Error("Wrong original goal");
        if(origin.choice===cmd.choice && origin.proposalRevision===cmd.revision && origin.goalRevision===cmd.goalRevision)return [];
        if(origin.choice || p.state!=="pending" || p.revision!==cmd.revision)throw Error("Proposal changed");
        const g=projectGoal(db.prepare("SELECT body FROM goals WHERE env=? AND id=?").get(env,cmd.goalId));
        if(g.revision!==cmd.goalRevision)throw Error("Original goal changed");
        const tasks=cmd.choice==="cancel"?control({environmentId:env,goalId:g.id,delegationId:null,revision:g.revision,action:"cancel"}):[];
        db.prepare("UPDATE assistant_replacements SET choice=?,proposalRevision=?,goalRevision=? WHERE env=? AND topic=?")
            .run(cmd.choice,cmd.revision,cmd.goalRevision,env,row.topic);
        p.original.choice=cmd.choice;
        p.revision++;
        saveProposal(env,p);
        append(env,"host",cmd.choice==="cancel"?"Cancellation requested for original goal "+g.id+".":"Original goal "+g.id+" left unchanged.",row.topic,null);
        return tasks;
    }
    function guide(call){
        const t=active(call);
        if(unconfirmedReplacement(t.env,t.id))
            return "This is an independent unconfirmed proposal. Continue preparing it; do not send guidance to the original goal.";
        const g=resolveTarget(t,call.goalId);
        if(!g)return "Ask the user to identify the goal before passing guidance.";
        if(db.prepare("SELECT 1 FROM assistant_replacements WHERE env=? AND source=?").get(t.env,t.turn))throw Error("Message already opened a separate delegation");
        const prior=db.prepare("SELECT goal,state FROM assistant_guidance WHERE env=? AND message=?").get(t.env,t.turn);
        if(prior){
            if(prior.goal!==g.id)throw Error("Guidance target changed");
            return "Guidance is "+prior.state+".";
        }
        if(!["queued","running","reviewing","blocked"].includes(g.state))throw Error("Goal does not accept guidance");
        const input=db.prepare("SELECT payload FROM assistant_inputs WHERE env=? AND id=?").get(t.env,t.turn);
        if(!input)throw Error("Missing user message");
        // 使用原用户文本而不是模型转述；指导不改变已确认的目标、权限或检查。
        if(!t.goal)db.prepare("UPDATE assistant_topics SET goal=? WHERE env=? AND id=?").run(g.id,t.env,t.id);
        const detail=JSON.stringify({kind:"user_guidance",messageId:t.turn,text:JSON.parse(input.payload)[0]});
        const fact=db.prepare("INSERT INTO facts(goal,detail) VALUES(?,?)").run(g.id,detail).lastInsertRowid;
        db.prepare("INSERT INTO assistant_guidance VALUES(?,?,?,?,?,'pending',NULL)").run(t.env,t.turn,t.id,g.id,fact);
        append(t.env,"host","Guidance pending delivery to the supervisor.",t.id,g.id);
        return "Pending supervisor delivery; no worker change is confirmed.";
    }
    function includeDeferredGuidance(goalId){
        // 被拒绝预算的 Turn 从未启动。只有其他事实已触发新的调度时才重新携带，不能借此再索要额度。
        db.prepare(`UPDATE facts SET consumed=NULL WHERE goal=? AND consumed IN
            (SELECT id FROM turns WHERE goal=? AND role='supervisor' AND phase='declined')
            AND id IN (SELECT fact FROM assistant_guidance WHERE goal=? AND state='pending')`).run(goalId,goalId,goalId);
    }
    function receiveGuidance(identity,turnId){
        if(identity.role!=="supervisor" || !turnId)return;
        const entries=db.prepare(`SELECT a.* FROM assistant_guidance a JOIN facts f ON f.id=a.fact
            WHERE a.env=? AND a.goal=? AND a.state='pending' AND f.consumed=?`).all(identity.environmentId,identity.goalId,identity.attemptId);
        for(const e of entries){
            db.prepare("UPDATE assistant_guidance SET state='received',receipt=? WHERE env=? AND message=?")
                .run(turnId,e.env,e.message);
            append(e.env,"host","Guidance received by the supervisor. This does not change a running worker.",e.topic,e.goal);
        }
    }
    function observe(env,before,g){
        function emit(key,text,messageId){
            if(!db.prepare("INSERT OR IGNORE INTO assistant_events VALUES(?,?,?)").run(env,g.id,key).changes)return;
            let t=db.prepare("SELECT id FROM assistant_topics WHERE env=? AND goal=?").get(env,g.id);
            if(!t){
                t={id:randomUUID()};
                db.prepare("INSERT INTO assistant_topics VALUES(?,?,?,?)").run(env,t.id,"",g.id);
            }
            append(env,"host",text,t.id,g.id,messageId);
        }
        for(const decision of g.decisions??[]){
            const old=before.decisions?.find(d=>d.id===decision.id);
            if(old?.state===decision.state)continue;
            const pending=decision.state==="pending";
            const text=pending?decision.detail:"Decision "+decision.state+": "+decision.detail;
            emit("decision:"+decision.id+":"+decision.state,text,pending?decision.id:undefined);
        }
        for(const worker of g.delegations){
            const old=before.delegations.find(d=>d.id===worker.id);
            if(worker.state==="published" && worker.version && (old?.state!=="published" || old.version!==worker.version))
                emit("delivery:"+worker.id+":"+worker.version,"Worker delivered "+worker.version+". Goal acceptance is still pending.");
        }
        if(g.reason==="Changes requested" && before.review?.id && !g.review)
            emit("return:"+before.review.id,"Candidate "+before.candidate+" returned for rework. "+before.evidence.join("\n"));
        if(g.state===before.state || !["accepted","cancelled","failed"].includes(g.state))return;
        for(const e of db.prepare("SELECT * FROM assistant_guidance WHERE env=? AND goal=? AND state='pending'").all(env,g.id)){
            db.prepare("UPDATE assistant_guidance SET state='unused' WHERE env=? AND message=?").run(env,e.message);
            append(env,"host","Guidance not adopted: the goal ended before supervisor delivery.",e.topic,g.id);
        }
        const conclusion=g.state==="accepted"?"Independently verified and accepted. Candidate "+g.candidate+". "+g.evidence.join("\n"):
            (g.state==="cancelled"?"Cancelled.":"Failed.")+" Not accepted. "+g.reason;
        emit("terminal:"+g.state,conclusion+" Your branch was not updated.");
    }
    function recoveryScopes(){
        const rows=db.prepare(`SELECT body FROM assistant_proposals WHERE json_extract(body,'$.state') IN ('pending','revising')
            UNION ALL SELECT body FROM assistant_grants WHERE json_extract(body,'$.state') IN ('pending','approved')`).all();
        return [...new Map(rows.map(row=>{
            const repo=JSON.parse(row.body).repository;
            return [JSON.stringify(repo),repo];
        })).values()];
    }
    function recover(invalidRepositories){
        const invalid=new Set(invalidRepositories.map(repo=>JSON.stringify(repo)));
        for(const {env,topic:topicId,body} of db.prepare("SELECT env,topic,body FROM assistant_grants").all()){
            const g=JSON.parse(body);
            if(!["pending","approved"].includes(g.state))continue;
            const c=db.prepare("SELECT revision,endpoint FROM connections WHERE id=?").get(g.binding.connectionId);
            if(!invalid.has(JSON.stringify(g.repository)) && c?.revision===g.binding.revision && c.endpoint===g.endpoint)continue;
            g.state="expired";g.revision++;
            db.prepare("UPDATE assistant_grants SET body=? WHERE env=? AND topic=?").run(JSON.stringify(g),env,topicId);
            append(env,"host","Exploration expired. Its baseline or connection is no longer current.",topicId,null);
        }
        for(const {env,body} of db.prepare("SELECT env,body FROM assistant_proposals").all()){
            const p=JSON.parse(body);
            if(!["pending","revising"].includes(p.state))continue;
            let matches=false;
            try{matches=JSON.stringify(scope(env,p.repository).destinations)===JSON.stringify(p.destinations);}catch{}
            const owner=topic(env,p.topicId);
            const ended=p.state==="revising" && db.prepare("SELECT phase FROM codex_runs WHERE env=? AND generation=? AND attempt=?")
                .get(env,p.topicId,owner.turn)?.phase==="completed";
            if(matches && !ended && !invalid.has(JSON.stringify(p.repository)))continue;
            p.state="expired";
            saveProposal(env,p);
            append(env,"host","Proposal expired. Review a new proposal before starting work.",p.topicId,null);
        }
        // 中断前已提交的提案、决定与消息仍有效；不重放模型输入或用户授权。
        for(const t of db.prepare(`SELECT t.*,r.phase FROM assistant_topics t LEFT JOIN codex_runs r
            ON r.env=t.env AND r.role='assistant' AND r.attempt=t.turn AND r.generation=t.id
            WHERE t.turn!='' AND (r.phase IS NULL OR r.phase!='completed')`).all()){
            const p=proposal(t.env,t.id);
            if(p?.state==="revising"){
                p.state="expired";
                saveProposal(t.env,p);
            }
            db.prepare("UPDATE assistant_topics SET turn='' WHERE env=? AND id=?").run(t.env,t.id);
            append(t.env,"host","Assistant response interrupted. Check the saved conversation before continuing; no request was replayed.",t.id,t.goal);
        }
        db.prepare(`UPDATE codex_runs SET phase='unknown' WHERE role='assistant' AND phase IN ('opening','running')
            AND EXISTS(SELECT 1 FROM assistant_topics t WHERE t.env=codex_runs.env AND t.id=codex_runs.generation)`).run();
    }
    return {expireBindings,recoveryScopes,recover,message,reply,finalize,status,startReplacement,chooseOriginal,guide,includeDeferredGuidance,receiveGuidance,observe,proposals,propose,decideProposal,grants,requestGrant,decideGrant,outbound,admitRead,expireGrant};
}
