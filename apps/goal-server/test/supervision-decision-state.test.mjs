import {test} from "node:test";
import assert from "node:assert/strict";
import {DatabaseSync} from "node:sqlite";
import {decisionState} from "../src/supervision/ledger.mjs";

test("unavailable decisions retain identity and recover to pending only with current ledger predicates",()=>{
    const db=new DatabaseSync(":memory:");
    try{
        db.exec("CREATE TABLE turns(id TEXT, goal TEXT, stopping INTEGER, role TEXT, delegation TEXT, phase TEXT); INSERT INTO turns VALUES('file-turn','goal',0,'worker','worker','unknown'),('budget-turn','goal',0,'worker','peer','budget')");
        const g={id:"goal",revision:1,state:"blocked",delegations:[{id:"worker",state:"waiting"}]};
        const file={id:"file",attempt:"file-turn",revision:1,path:"extra",state:"pending"};
        const budget={id:"budget",attempt:"budget-turn",revision:1,state:"pending"};
        const read=()=>[decisionState(db,g,file),decisionState(db,g,budget)];
        assert.deepEqual(read(),["unavailable","unavailable"]);
        db.exec("UPDATE turns SET phase='completed' WHERE id='file-turn'");
        assert.deepEqual(read(),["unavailable","unavailable"]);
        g.state="running";assert.deepEqual(read(),["pending","pending"]);
        db.exec("UPDATE turns SET phase='interrupted' WHERE id='file-turn'; UPDATE turns SET phase='funded' WHERE id='budget-turn'");
        assert.deepEqual(read(),["expired","expired"]);
        assert.equal(file.state,"pending");assert.equal(budget.state,"pending");
    }finally{db.close();}
});
