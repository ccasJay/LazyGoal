import {randomUUID} from "node:crypto";

// 同一环境只有一个可见对话。内部 topic 标识一项委托，而不是第二条聊天线程。
export function conversation(db, writer, desk, saveDesk, projectGoal) {
    if (writer) db.exec(`
        CREATE TABLE IF NOT EXISTS assistant_topics (
            env TEXT NOT NULL REFERENCES environments(id), id TEXT NOT NULL, turn TEXT NOT NULL,
            goal TEXT REFERENCES goals(id), PRIMARY KEY(env,id));
        CREATE TABLE IF NOT EXISTS assistant_inputs (
            env TEXT NOT NULL, id TEXT NOT NULL, topic TEXT NOT NULL, payload TEXT NOT NULL,
            PRIMARY KEY(env,id), FOREIGN KEY(env,topic) REFERENCES assistant_topics(env,id));
    `);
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
    function message(command) {
        const env=command.environmentId;
        const id=command.messageId??randomUUID();
        const payload=JSON.stringify([command.message,command.topicId??null,command.goalId??null]);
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
        if(!t)db.prepare("INSERT INTO assistant_topics VALUES(?,?,?,?)").run(env,topicId,id,goalId);
        else db.prepare("UPDATE assistant_topics SET turn=? WHERE env=? AND id=?").run(id,env,topicId);
        db.prepare("INSERT INTO assistant_inputs VALUES(?,?,?,?)").run(env,id,topicId,payload);
        append(env,"user",command.message,topicId,goalId,id);
        // 不向新委托发送其他委托中的模型输出或探索材料。保留来源明确的本项用户指令。
        const messages=desk(env).messages.filter(m=>m.topicId===topicId && m.speaker==="user").slice(-12).map(m=>m.text);
        const goals=db.prepare("SELECT id FROM goals WHERE env=? ORDER BY rowid DESC LIMIT 32").all(env).map(row=>row.id);
        const row=goalId?db.prepare("SELECT body FROM goals WHERE env=? AND id=?").get(env,goalId):null;
        return {topicId,id,messages,goals,goal:row?projectGoal(row):null};
    }
    function reply(call){
        const t=active(call);
        append(t.env,"assistant",call.text,t.id,t.goal);
    }
    return {message,reply};
}
