const test=require("node:test"),assert=require("node:assert/strict");
const fs=require("node:fs"),vm=require("node:vm");
function setup(offline=false){
  let calls=[];
  async function fetch(url){
    calls.push(url);
    if(offline||url.includes("nasa"))throw Error("offline");
    return {ok:true,json:async()=>({
      hits:[{objectID:"123",title:"Test",points:10},{objectID:"../bad",title:"unsafe"}],
      events:[{year:2000,text:"Test event",pages:[{title:"Example"}]}],
      results:[{question:"How%20many",category:"Math",correct_answer:"1",incorrect_answers:["2","3","4"]}]
    })};
  }
  const ctx={fetch,AbortSignal,module:{}};
  vm.runInNewContext(fs.readFileSync(require.resolve("../api/discover.js"),"utf8"),ctx);
  async function run(method="GET"){
    const res={status(n){this.code=n;return this},end(){},setHeader(){},json(x){this.cards=x.cards}};
    await ctx.module.exports({method,query:{url:"https://example.invalid/"}},res);
    return res;
  }
  return {run,calls};
}
test("feed uses fixed destinations, merges partial results and shares cache",async()=>{
  const {run,calls}=setup();
  const [a,b]=await Promise.all([run(),run()]);
  assert.equal(a.cards.length,3);assert.equal(b.cards[1].title,"How many");
  assert.equal(a.cards[1].choices.length,4);assert.equal(a.cards[2].topic,"History");
  await run();assert.equal(calls.length,4);assert.ok(calls.every(u=>!u.includes("example.invalid")));
});
test("offline feed can fall back and rejects POST",async()=>{
  const {run,calls}=setup(true);assert.equal((await run("POST")).code,405);
  assert.equal(calls.length,0);assert.equal((await run()).cards.length,0);
});
