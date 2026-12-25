const {test} = require('node:test');
const assert = require('node:assert/strict');
const path = require.resolve('../api/generate.js');
const source = "Our team provides community education, public outreach, accessible training, practical workshops, resource guides, local support, mentoring and information services.";
const lines = [
"We provide accessible training for members of our community today",
"Our team delivers practical workshops for local community groups",
"We share resource guides to support learning across our community",
"Our mentors offer practical guidance to local community members",
"We provide public outreach services for local community members",
"Our education programs support local people with useful guidance",
"We offer information services for residents in our local community",
"Our workshops provide useful learning opportunities for residents",
"We support community members through accessible resource guides",
"Our local support services connect residents with useful information"
].map(s=>s.slice(0,65).trim());
assert.ok(lines.every(s=>s.length>=60 && s.length<=65),JSON.stringify(lines.map(s=>[s,s.length])));
function setup({llama=true,gemini=true,scenario}){
  delete require.cache[path];
  for(const k of ['LLMA_API_KEY','LLAMA_API_KEY','GEMINI_API_KEY','LLAMA_MODEL','LLMA_MODEL','LLAMA_BASE_URL','LLMA_BASE_URL','LLAMA_API_BASE_URL','GEMINI_MODEL']) delete process.env[k];
  if(llama) {process.env.LLAMA_API_KEY='gsk_mock';}
  if(gemini) process.env.GEMINI_API_KEY='mock';
  const calls=[];
  global.fetch=async(url,opts={})=>{
    url=String(url); const provider=url.includes("googleapis")?"gemini":"llama";
    const discovery=!opts.method;
    calls.push({provider, discovery, url, body:opts.body});
    if(discovery) return Response.json(provider==="gemini"?{models:[
      {name:"models/gemini-pro-paid",supportedGenerationMethods:["generateContent"]},
      {name:"models/gemini-3.5-flash-lite",supportedGenerationMethods:["generateContent"]}
    ]}:{data:[{id:"llama-3.3-70b-versatile"}]});
    const result=scenario({provider,calls,body:JSON.parse(opts.body)});
    if(typeof result==="number") return new Response("private upstream error",{status:result});
    return Response.json(provider==="gemini"?{candidates:[{content:{parts:[{text:result}]}}]}:{choices:[{message:{content:result}}]});
  };
  const handler=require(path);
  async function run(count,previous=[]){let status,body;const res={setHeader(){},status(n){status=n;return this;},json(x){body=x;return this;}};await handler({method:"POST",body:{content:source,count,previous}},res);return {status,body};}
  return {run,calls};
}
test('counts 1–10 are strict and exact, discovery cached',async()=>{
  const {run,calls}=setup({scenario:()=>lines.join("\n")});
  for(let n=1;n<=10;n++){const r=await run(n);assert.equal(r.status,200);assert.equal(r.body.dls.length,n);assert.ok(r.body.dls.every(s=>s.length>=60&&s.length<=65));}
  assert.equal(calls.filter(c=>c.discovery).length,1);
});
test('retain valid lines then repair missing from subsequent calls',async()=>{
  let i=0;const {run}=setup({scenario:()=>++i===1?lines[0]+"\nToo short":lines.slice(1,4).join("\n")});
  const r=await run(3);assert.equal(r.status,200);assert.equal(r.body.dls.length,3);assert.equal(r.body.dls[0],lines[0]);assert.equal(i,2);
});
test('Llama unavailable -> discovered Gemini only, repeat excludes previous',async()=>{
  const {run,calls}=setup({scenario:({provider})=>provider==="llama"?404:lines.join("\n")});
  const r=await run(3);assert.equal(r.status,200);assert.equal(r.body.provider,"gemini");
  const r2=await run(3,r.body.dls);assert.equal(r2.status,200);assert.equal(r2.body.dls.length,3);assert.ok(r2.body.dls.every(s=>!r.body.dls.includes(s)));
  assert.ok(calls.filter(c=>!c.discovery&&c.provider==="gemini").every(c=>c.url.includes("gemini-3.5-flash-lite")));
});
test('quota stops retries and returns readable sanitized error',async()=>{
  const {run,calls}=setup({scenario:()=>429});const r=await run(2);assert.equal(r.status,429);assert.match(r.body.error,/quota/);assert.equal(calls.filter(c=>!c.discovery).length,2);assert.ok(!r.body.error.includes("private"));
});
test('partial result returned rather than losing valid lines',async()=>{
  const {run}=setup({scenario:()=>lines[0]});const r=await run(3);assert.equal(r.status,200);assert.equal(r.body.partial,true);assert.deepEqual(r.body.dls,[lines[0]]);assert.ok(r.body.warnings.length);
});
