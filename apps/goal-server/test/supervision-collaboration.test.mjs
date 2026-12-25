import {test} from "node:test";
import assert from "node:assert/strict";
import {coordinate,invalidate,versions} from "../src/supervision/collaboration.mjs";

test("claims and release compete on the invitation revision, broadcasts do not wake peers",()=>{
    const g={delegations:["a","b","c"].map(id=>({id,state:"running",version:""}))};
    const notices=[];
    const act=(delegation,action,target,revision)=>coordinate(g,{role:delegation?"worker":"supervisor",delegation},
        {action,target,revision,text:"Review"},d=>notices.push(d.id));
    const req=act("a","request","b");
    assert.throws(()=>act("c","claim",req.id,1));
    act(null,"release",req.id,1);
    assert.throws(()=>act("b","claim",req.id,1));
    act("c","claim",req.id,2);
    assert.throws(()=>act("b","claim",req.id,2));
    assert.equal(req.owner,"c");
    act("a","broadcast");
    assert.deepEqual(notices,["b"]);
    assert.deepEqual(g.delegations[1].inbox,["Review"]);
});

test("subscriptions read existing versions, reject cycles and invalidate downstream evidence transitively",()=>{
    const [a,b,c]=["a","b","c"].map(id=>({id,state:"running",version:""}));
    const g={delegations:[c,b,a],evidence:["pass"]};
    const subscribe=(from,to)=>coordinate(g,{role:"worker",delegation:from.id},{action:"subscribe",target:to.id});
    a.version="v1";
    assert.equal(subscribe(b,a).version,"v1");
    b.version="v2";
    subscribe(c,b);
    c.version="v3";
    const clone=structuredClone(g);
    assert.throws(()=>coordinate(clone,{role:"worker",delegation:"a"},{action:"subscribe",target:"c"}),/cycle/);
    for(const d of g.delegations)d.state="published";
    assert.deepEqual(versions(g).map(x=>x.id),["a","b","c"]);
    a.version="v4";
    assert.throws(()=>versions(g),/Obsolete/);
    invalidate(g,"a");
    assert.deepEqual([b.state,c.state],["stale","stale"]);
    assert.deepEqual(g.evidence,[]);
});
