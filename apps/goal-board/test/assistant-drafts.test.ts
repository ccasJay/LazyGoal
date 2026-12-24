import assert from "node:assert/strict";
import { test } from "node:test";
import { createAssistantDrafts } from "../src/assistant/assistant-drafts";
test("switching environments preserves each draft and stale acknowledgements cannot erase edits",()=>{
    const session=createAssistantDrafts();
    session.edit("alpha",{objective:"A",criteria:"checks pass",budget:"3"});
    const prior=session.get("alpha").requestId;
    session.edit("beta",{objective:"B"});
    assert.equal(session.get("alpha").objective,"A");
    session.edit("alpha",{criteria:"new check"}); session.submitted("alpha",prior);
    assert.equal(session.get("alpha").criteria,"new check");
    session.submitted("alpha",session.get("alpha").requestId);
    assert.equal(session.get("alpha").objective,""); assert.equal(session.get("beta").objective,"B");
});

test("an unsubmitted file observation reconnects only to the same environment and operation",()=>{
  const drafts=createAssistantDrafts();
  const first=drafts.observation("a","g","r","gen","op");first.edit("file has one line");
  assert.equal(drafts.observation("b","g","r","gen","op").read(),"");
  assert.equal(drafts.observation("a","g","r","gen-next","op").read(),"");
  const restored=drafts.observation("a","g","r","gen","op");assert.equal(restored.read(),"file has one line");
  restored.edit("file has two lines");first.submitted("file has one line");assert.equal(restored.read(),"file has two lines");
  restored.submitted("file has two lines");assert.equal(first.read(),"");
});

test("check authorization stays with its own draft and changes the submission identity",()=>{
  const drafts=createAssistantDrafts();
  drafts.edit("a",{authorizeChecks:true,checks:[{criterion:"correct",executable:"/usr/bin/grep",argumentsText:"ok"}]});
  const captured=drafts.get("a").requestId;
  assert.equal(drafts.get("b").authorizeChecks,false);
  drafts.edit("a",{checks:[{criterion:"correct",executable:"/usr/bin/grep",argumentsText:"fixed"}]});
  drafts.submitted("a",captured);
  assert.equal(drafts.get("a").checks[0]?.argumentsText,"fixed");
});
