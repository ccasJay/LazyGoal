import {test} from "node:test";
import assert from "node:assert/strict";
import {DatabaseSync} from "node:sqlite";
import {conversation} from "../src/supervision/conversation.mjs";

test("committed goal snapshots produce one offline result with distinct delivery and rework receipts",()=>{
    const db=new DatabaseSync(":memory:");
    try {
        db.exec("CREATE TABLE environments(id TEXT PRIMARY KEY); CREATE TABLE goals(id TEXT PRIMARY KEY); INSERT INTO environments VALUES('env'); INSERT INTO goals VALUES('goal');");
        let desk={messages:[]};
        const chat=conversation(db,true,()=>structuredClone(desk),(_,next)=>desk=next);
        const running={id:"goal",state:"running",reason:"",candidate:"",evidence:[],delegations:[]};
        const delivered={...running,delegations:[{id:"worker",state:"published",version:"first"}]};
        chat.observe("env",running,delivered);
        chat.observe("env",running,delivered);
        const review={...delivered,review:{id:"check"},state:"reviewing",candidate:"first",evidence:["check: exit 1"]};
        chat.observe("env",review,{...running,reason:"Changes requested"});
        chat.observe("env",{...review,candidate:"second"},{...delivered,state:"accepted",candidate:"second",evidence:["check: exit 0"]});
        assert.equal(desk.messages.length,3);
        assert.match(desk.messages[0].text,/delivered first.*pending/);
        assert.match(desk.messages[1].text,/first returned for rework.*exit 1/);
        assert.match(desk.messages[2].text,/accepted.*second.*exit 0.*branch was not updated/);
        assert.ok(desk.messages.every(m=>m.speaker==="host" && m.goalId==="goal"));
        for(const [id,state] of [["aborted","cancelled"],["broken","failed"]]){
            db.prepare("INSERT INTO goals VALUES(?)").run(id);
            const before={...running,id};
            const after={...before,state,reason:"fixture reason"};
            chat.observe("env",before,after);chat.observe("env",before,after);
            const msgs=desk.messages.filter(m=>m.goalId===id);
            assert.equal(msgs.length,1);
            assert.match(msgs[0].text,/Not accepted.*fixture reason.*branch was not updated/);
        }
    }finally{db.close();}
});
