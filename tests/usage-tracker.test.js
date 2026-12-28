const {test}=require("node:test");
const assert=require("node:assert/strict");
const t=require("../usage-tracker.js");
test("local date separation, deduplication, partial metadata and quota snapshot",()=>{
  const ledger={},now=new Date(2026,11,28,12).getTime(),yesterday=new Date(2026,11,27,12).getTime();
  const attempt=(at,extra={})=>({at,provider:"groq",retry:false,outcome:"success",inputTokens:10,outputTokens:4,totalTokens:14,...extra});
  const batch={version:1,id:"a",attempts:[attempt(yesterday),attempt(now,{dailyRequests:{remaining:49,limit:50},model:"model"}),attempt(now,{retry:true,outcome:"error",inputTokens:null,outputTokens:null,totalTokens:null})]};
  assert.equal(t.add(ledger,batch,now),true);
  assert.equal(t.add(ledger,batch,now),false);
  const s=ledger[t.day(now)].providers.groq;
  assert.deepEqual([s.requests,s.retries,s.errors,s.input,s.inputKnown],[2,1,1,10,1]);
  assert.equal(s.quota.remaining,49);assert.equal(ledger[t.day(yesterday)].providers.groq.requests,1);
  assert.deepEqual(t.load("broken"),{});
  assert.equal(t.add(ledger,{version:1,id:"b",attempts:[attempt(now,{provider:"not-real"})]},now),false);
});

test("NVIDIA evaluation usage is kept separately",()=>{
 const ledger={},now=Date.now();assert.equal(t.add(ledger,{version:1,id:"nvidia-test",attempts:[{at:now,provider:"nvidia",outcome:"success",inputTokens:20,outputTokens:10,totalTokens:30}]},now),true);assert.equal(ledger[t.day(now)].providers.nvidia.total,30);
});
