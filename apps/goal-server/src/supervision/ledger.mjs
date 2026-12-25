import {randomUUID} from "node:crypto";

// 所有变更由同一个 BEGIN IMMEDIATE 保护。外部执行只能在事务提交之后发生。
export function ledger(db, writer) {
    if(writer) db.exec(`
        CREATE TABLE IF NOT EXISTS turns(
            id TEXT PRIMARY KEY, env TEXT NOT NULL, goal TEXT NOT NULL REFERENCES goals(id),
            role TEXT NOT NULL, delegation TEXT, generation TEXT NOT NULL,
            phase TEXT NOT NULL, charge TEXT NOT NULL, prompt TEXT NOT NULL, task TEXT);
        CREATE TABLE IF NOT EXISTS operations(
            attempt TEXT NOT NULL REFERENCES turns(id), call TEXT NOT NULL, input TEXT NOT NULL,
            result TEXT, PRIMARY KEY(attempt,call));
    `);
    const row = id=>db.prepare("SELECT * FROM turns WHERE id=?").get(id);
    function goal(env,id) {
        const found=db.prepare("SELECT body FROM goals WHERE id=? AND env=?").get(id,env);
        if(!found) throw Error("Unknown goal");
        return JSON.parse(found.body);
    }
    function save(g) {
        if(g.used+g.reserved>g.brief.maxTurns || g.reserved<0) throw Error("Turn limit exceeded");
        db.prepare("UPDATE goals SET body=? WHERE id=?").run(JSON.stringify(g),g.id);
    }
    function fact(g,detail) {
        db.prepare("INSERT INTO facts(goal,detail) VALUES(?,?)").run(g.id,detail);
    }
    function enqueue(env,g,role,delegation,prompt) {
        const id=randomUUID();
        db.prepare("INSERT INTO turns VALUES(?,?,?,?,?,?,'queued','none',?,NULL)")
            .run(id,env,g.id,role,delegation,randomUUID(),prompt);
        return id;
    }
    function verify(identity) {
        const t=row(identity.attemptId);
        if(!t || t.generation!==identity.generation || t.goal!==identity.goalId || t.role!==identity.role ||
            t.env!==identity.environmentId || t.delegation!==identity.delegationId) throw Error("Wrong turn");
        return t;
    }
    function charge(t,g,to) {
        if(t.charge===to)return;
        if(t.charge==="reserved")g.reserved--;
        else if(t.charge!=="none" || to!=="reserved")throw Error("Closed charge");
        if(to==="reserved")g.reserved++;
        if(to==="used")g.used++;
        db.prepare("UPDATE turns SET charge=? WHERE id=?").run(to,t.id);
    }
    function phase(t,value) {
        db.prepare("UPDATE turns SET phase=? WHERE id=?").run(value,t.id);
    }
    function admission(identity) {
        if(!identity.goalId || !db.prepare("SELECT 1 FROM goals WHERE id=?").get(identity.goalId))return;
        const t=verify(identity);
        if(t.phase!=="admitted" || t.charge!=="reserved")throw Error("No reservation");
        phase(t,"opening");
    }
    function bind(identity,turnId) {
        if(!row(identity.attemptId))return;
        const t=verify(identity);
        if(t.phase!=="opening")throw Error("Turn frozen");
        if(!turnId)return;
        const g=goal(t.env,t.goal);
        charge(t,g,"used");
        phase(t,"running");
        save(g);
    }
    function finish(identity,result) {
        if(!row(identity.attemptId))return;
        const t=verify(identity);
        const g=goal(t.env,t.goal);
        if(!["opening","running","admitted"].includes(t.phase))return;
        if(result==="released")charge(t,g,"released");
        phase(t,result);
        if(["released","unknown"].includes(result)){
            g.reason=result==="unknown"?"Execution outcome unknown":"Role could not start";
            g.state="blocked";
        }
        save(g);
    }
    function nextTurn() {
        for(const {env,body} of db.prepare(`SELECT env,body FROM goals WHERE EXISTS
            (SELECT 1 FROM facts WHERE goal=goals.id AND consumed IS NULL)
            AND NOT EXISTS(SELECT 1 FROM turns WHERE goal=goals.id AND role='supervisor'
            AND phase NOT IN ('completed','interrupted','declined','released'))`).all()){
            const g=JSON.parse(body);
            if(!["queued","running","reviewing"].includes(g.state))continue;
            const facts=db.prepare("SELECT detail FROM facts WHERE goal=? AND consumed IS NULL").all(g.id);
            const id=enqueue(env,g,"supervisor",null,JSON.stringify({facts,goal:g}));
            db.prepare("UPDATE facts SET consumed=? WHERE goal=? AND consumed IS NULL").run(id,g.id);
        }
        for(const t of db.prepare("SELECT * FROM turns WHERE phase IN ('queued','funded') ORDER BY rowid").all()){
            const g=goal(t.env,t.goal);
            if(!["queued","running","reviewing"].includes(g.state))continue;
            if(t.role==="worker"){
                const {workers}=db.prepare("SELECT workers FROM environments WHERE id=?").get(t.env);
                const {n}=db.prepare(`SELECT count(*) AS n FROM turns WHERE env=? AND role='worker'
                    AND phase IN ('admitted','opening','running','unknown','stopping')`).get(t.env);
                if(n>=workers)continue;
            }
            if(t.charge==='none' && g.used+g.reserved===g.brief.maxTurns){
                phase(t,"budget");
                g.decisions.push({id:randomUUID(),revision:g.revision,attempt:t.id,state:"pending",
                    detail:"Allow one extra turn for "+t.role+" "+(t.delegation??t.id)+"?"});
                g.reason="Turn limit reached";
                save(g);
                continue;
            }
            charge(t,g,"reserved");
            phase(t,"admitted");
            if(g.state==="queued")g.state="running";
            save(g);
            return {key:t.id,prompt:t.prompt,identity:{environmentId:t.env,goalId:t.goal,role:t.role,
                delegationId:t.delegation,attemptId:t.id,generation:t.generation}};
        }
        return null;
    }
    function answer({environmentId,goalId,decisionId,revision,approve}){
        const g=goal(environmentId,goalId);
        const d=g.decisions.find(x=>x.id===decisionId);
        if(!d || d.revision!==revision)throw Error("Stale decision");
        const state=approve?"approved":"declined";
        if(d.state===state)return;
        const t=row(d.attempt);
        if(d.state!=="pending" || g.revision!==revision || t.phase!=="budget" ||
            !["running","reviewing"].includes(g.state))throw Error("Decision closed");
        d.state=state;
        if(approve){
            if(!Number.isSafeInteger(++g.brief.maxTurns))throw Error("Invalid limit");
            // 追加的额度直接归属原尝试，不能被另一个排队工作抢走。
            charge(t,g,"reserved");
            phase(t,"funded");
        }else phase(t,"declined");
        g.reason=g.decisions.some(x=>x.state==="pending")?"Decision required":approve?"":"Additional turn declined";
        save(g);
    }
    function operation({identity,threadId,turnId,callId,name,args}){
        const t=verify(identity);
        const run=db.prepare("SELECT * FROM codex_runs WHERE attempt=? AND generation=? AND env=?").get(t.id,t.generation,t.env);
        if(t.phase!=="running" || run?.phase!=="running" || run.threadId!==threadId || run.turnId!==turnId)
            throw Error("Inactive attempt");
        const g=goal(t.env,t.goal);
        if(!["running","reviewing"].includes(g.state))throw Error("Goal frozen");
        const input=JSON.stringify({name,args});
        const old=db.prepare("SELECT * FROM operations WHERE attempt=? AND call=?").get(t.id,callId);
        if(old){
            if(old.input!==input || !old.result)throw Error("Operation conflict");
            return JSON.parse(old.result);
        }
        let result;
        if(name==="delegate" && t.role==="supervisor"){
            if(g.state!=="running" || !args.files.every(path=>g.brief.files.includes(path)))throw Error("Unauthorized files");
            const id=randomUUID();
            g.delegations.push({id,instruction:args.instruction,files:args.files,state:"queued",version:""});
            enqueue(t.env,g,"worker",id,JSON.stringify({objective:g.brief.objective,...args}));
            result={id};
        }else throw Error("Unauthorized operation");
        db.prepare("INSERT INTO operations VALUES(?,?,?,?)").run(t.id,callId,input,JSON.stringify(result));
        save(g);
        return result;
    }
    return {admission,bind,finish,commands:{nextTurn,answer,operation,
        dispatchFailedIfManaged(identity){
            if(row(identity.attemptId))this.dispatchFailed({identity});
        },
        dispatchFailed({identity}){
            const t=verify(identity);
            if(t.phase==="admitted")finish(identity,"released");
        },
        dispatched({identity,task}){
            const t=verify(identity);
            db.prepare("UPDATE turns SET task=? WHERE id=?").run(task,t.id);
        }
    }};
}
