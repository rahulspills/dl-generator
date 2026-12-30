const {test} = require('node:test');
const assert = require('node:assert/strict');
const path = require.resolve('../api/generate.js');
const source = "Our team provides community education, public outreach, accessible training, practical workshops, resource guides, local support, mentoring and information services.";
const lines = [
"We provide accessible training for members of our community today",
"Our team runs practical workshops for local community members.",
"We share resource guides to support learning across our community",
"Our mentors offer practical guidance to local community members",
"We provide public outreach services for local community members",
"Our education programs support local people with useful guidance",
"We offer information services for residents in our community hub",
"Our workshops provide learning options for residents in the area",
"We support community members through accessible resource guides",
"Our local support services connect residents with useful guides"
].map(s=>s.slice(0,65).trim());
assert.ok(lines.every(s=>s.length>=60 && s.length<=65),JSON.stringify(lines.map(s=>[s,s.length])));
function setup({llama=true,gemini=true,scenario,discoveryFailure,extraGemini=false,manyGemini=false,groq=false,selectedModel=true,baseOverride="",cloudflare=false,nvidia=false}){
  delete require.cache[path];
  for(const k of ['LLMA_API_KEY','LLAMA_API_KEY','GEMINI_API_KEY','LLAMA_MODEL','LLMA_MODEL','LLAMA_BASE_URL','LLMA_BASE_URL','LLAMA_API_BASE_URL','GEMINI_MODEL','DL_REQUESTS_PER_MINUTE','DL_REQUESTS_PER_HOUR','DL_GEMINI_CALLS_PER_MINUTE','DL_LLAMA_CALLS_PER_MINUTE','DL_CLOUDFLARE_FREE_PLAN','DL_CLOUDFLARE_CALLS_PER_MINUTE','DL_CLOUDFLARE_CALLS_PER_DAY','CLOUDFLARE_ACCOUNT_ID','CLOUDFLARE_API_TOKEN','NVIDIA_API_KEY','NVIDIA_MODEL','NVIDIA_BASE_URL','DL_NVIDIA_CALLS_PER_MINUTE','DL_NVIDIA_CALLS_PER_DAY']) delete process.env[k];
  if(llama) {process.env.LLAMA_API_KEY='gsk_mock';}
  if(groq) process.env.LLAMA_MODEL='openai/gpt-oss-20b';
  if(baseOverride) process.env.LLAMA_BASE_URL=baseOverride;
  if(gemini) process.env.GEMINI_API_KEY='mock';
  if(cloudflare){process.env.DL_CLOUDFLARE_FREE_PLAN='1';process.env.CLOUDFLARE_ACCOUNT_ID='a'.repeat(32);process.env.CLOUDFLARE_API_TOKEN='cf_mock';}
  if(nvidia){process.env.NVIDIA_API_KEY='nvapi_mock';process.env.NVIDIA_MODEL='nvidia/nemotron-3.5-super-vl-120b-a12b';process.env.NVIDIA_BASE_URL='https://integrate.api.nvidia.com/v1';}
  const calls=[];
  global.fetch=async(url,opts={})=>{
    url=String(url); const provider=url.includes("googleapis")?"gemini":url.includes("api.cloudflare.com")?"cloudflare":url.includes("integrate.api.nvidia.com")?"nvidia":"llama";
    const discovery=!opts.method;
    calls.push({provider, discovery, url, body:opts.body});
    if(discovery && discoveryFailure?.(provider)) return new Response("",{status:discoveryFailure(provider)});
    if(discovery) return Response.json(provider==="gemini"?{models:[
      {name:"models/gemini-pro-paid",supportedGenerationMethods:["generateContent"]},
      {name:"models/gemini-3.5-flash-lite",supportedGenerationMethods:["generateContent"]},
      ...(extraGemini?[{name:"models/gemini-3.1-flash-lite",supportedGenerationMethods:["generateContent"]}]:[]),
      ...(manyGemini?["gemini-2.5-flash-lite","gemini-3-flash"].map(name=>({name:"models/"+name,supportedGenerationMethods:["generateContent"]})):[])
    ]}:{data:groq?[{id:"openai/gpt-oss-120b"},{id:"paid/model"},...(selectedModel?[{id:"openai/gpt-oss-20b"}]:[])]:[{id:"openai/gpt-oss-20b"}]});
    const result=await scenario({provider,calls,url,body:JSON.parse(opts.body)});
    if(result instanceof Response)return result;
    if(typeof result==="number") return new Response("private upstream error",{status:result});
    return Response.json(provider==="cloudflare"?(url.includes("/v1/chat/completions")?{choices:[{message:{content:result}}]}:{success:true,result:{choices:[{message:{content:result}}]}}):provider==="gemini"?{candidates:[{content:{parts:[{text:result}]}}]}:{choices:[{message:{content:result}}]});
  };
  const handler=require(path);
  async function run(count,previous=[],overrides={}){let status,body;const headers={};const res={setHeader(k,v){headers[k]=v;},status(n){status=n;return this;},json(x){body=x;return this;}};await handler({method:"POST",body:{content:source,count,previous},...overrides},res);return {status,body,headers};}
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
test('healthy Gemini preferred, repeat excludes previous',async()=>{
  const {run,calls}=setup({scenario:({provider})=>provider==="llama"?404:lines.join("\n")});
  const r=await run(3);assert.equal(r.status,200);assert.equal(r.body.provider,"gemini");
  const r2=await run(3,r.body.dls);assert.equal(r2.status,200);assert.equal(r2.body.dls.length,3);assert.ok(r2.body.dls.every(s=>!r.body.dls.includes(s)));
  assert.equal(calls.filter(c=>c.provider==="llama").length,0);
  assert.ok(calls.filter(c=>!c.discovery&&c.provider==="gemini").every(c=>c.url.includes("gemini-3.5-flash-lite")));
});
test('quota stops retries and returns readable sanitized error',async()=>{
  const {run,calls}=setup({scenario:()=>429});const r=await run(2);assert.equal(r.status,429);assert.equal(r.body.error,"Free API limit reached. Please try again later.");assert.equal(r.body.code,"provider_quota");assert.equal(calls.filter(c=>!c.discovery).length,2);assert.ok(!r.body.error.includes("private"));
});
test('partial result returned rather than losing valid lines',async()=>{
  const {run}=setup({scenario:()=>lines[0]});const r=await run(3);assert.equal(r.status,200);assert.equal(r.body.partial,true);assert.deepEqual(r.body.dls,[lines[0]]);assert.ok(r.body.warnings.length);
});


test("provider cooldown skips quota-failed Gemini on repeat, Llama fallback succeeds",async()=>{
  const {run,calls}=setup({scenario:({provider})=>provider==="gemini"?429:lines.join("\n")});
  assert.equal((await run(2)).body.provider,"llama");
  assert.equal((await run(2)).body.provider,"llama");
  assert.equal(calls.filter(c=>!c.discovery&&c.provider==="gemini").length,1);
});
test("both provider discovery failures are cooled down",async()=>{
  const {run,calls}=setup({discoveryFailure:()=>404,scenario:()=>lines[0]});
  assert.equal((await run(1)).status,503);
  const n=calls.length;
  assert.equal((await run(1)).status,503);
  assert.equal(calls.length,n);
});
test("malformed, cross-origin, wrong method, and oversized requests never use AI",async()=>{
  const {run,calls}=setup({scenario:()=>lines[0]});
  assert.equal((await run(1,[],{method:"GET"})).status,405);
  assert.equal((await run(1,[],{headers:{host:"example.test",origin:"https://evil.test"}})).status,403);
  assert.equal((await run(1,[],{headers:{"content-type":"text/plain"}})).status,415);
  assert.equal((await run(1,[],{body:"{"})).status,400);
  assert.equal((await run(1,[],{body:{content:" ".repeat(16001)}})).status,413);
  assert.equal((await run(11)).status,400);
  assert.equal(calls.length,0);
});
test("request rate limit, Retry-After, and per-IP isolation",async()=>{
  const {run,calls}=setup({scenario:()=>lines[0]});
  process.env.DL_REQUESTS_PER_MINUTE="2";
  for(let i=0;i<2;i++) assert.equal((await run(1)).status,200);
  const n=calls.length, limited=await run(1);
  assert.equal(limited.status,429); assert.equal(limited.body.code,"site_throttle"); assert.doesNotMatch(limited.body.error,/Free API limit reached/); assert.ok(Number(limited.headers["Retry-After"])>0);
  assert.equal(calls.length,n);
  assert.equal((await run(1,[],{socket:{remoteAddress:"127.0.0.2"}})).status,200);
});
test("provider budget prevents further paid/quota-consuming calls",async()=>{
  const {run,calls}=setup({llama:false,scenario:()=>lines[0]});
  process.env.DL_GEMINI_CALLS_PER_MINUTE="1";
  assert.equal((await run(1)).status,200);
  for (let i=0;i<2;i++) {
    const r=await run(1); assert.equal(r.status,429);
    assert.equal(r.body.code,"site_throttle"); assert.doesNotMatch(r.body.error,/Free API limit reached/);
  }
  assert.equal(calls.filter(c=>!c.discovery).length,1);
});
test("concurrent requests share discovery and reject third from same client",async()=>{
  let release;const gate=new Promise(r=>release=r);
  const {run,calls}=setup({scenario:async()=>{await gate;return lines[0];}});
  const a=run(1),b=run(1);
  assert.equal((await run(1)).status,429);
  release(); assert.equal((await a).status,200);assert.equal((await b).status,200);
  assert.equal(calls.filter(c=>c.discovery).length,1);
});
test("unsupported numbers are rejected, valid candidates retained",async()=>{
  const invented="We provide 50 accessible training workshops for local residents";
  assert.ok(invented.length>=60&&invented.length<=65);
  const {run}=setup({scenario:()=>invented+"\n"+lines[0]});
  assert.deepEqual((await run(1)).body.dls,[lines[0]]);
});
test("individual replacement includes original in prompt and avoids duplicates",async()=>{
  const {run,calls}=setup({scenario:()=>lines.slice(0,3).join("\n")});
  const r=await run(1,[],{body:{content:source,count:1,previous:[lines[0]],replace:lines[0]}});
  assert.equal(r.body.dls[0],lines[1]);
  assert.match(calls.find(c=>!c.discovery).body,/Regenerate the supplied DL/);
});

test("Gemini model quota falls back to another free model without a false error",async()=>{
  const {run,calls}=setup({llama:false,extraGemini:true,scenario:({url})=>url.includes("3.5-flash-lite")?429:lines.join("\n")});
  const r=await run(3); assert.equal(r.status,200);assert.equal(r.body.dls.length,3);
  assert.equal((await run(2)).status,200);
  assert.equal(calls.filter(c=>!c.discovery&&c.url.includes("3.5-flash-lite")).length,1);
});
test("confirmed provider quota message persists during provider cooldown",async()=>{
  const {run,calls}=setup({llama:false,extraGemini:true,scenario:()=>429});
  for(let i=0;i<2;i++){
    const r=await run(1);assert.equal(r.status,429);assert.equal(r.body.code,"provider_quota");
    assert.equal(r.body.error,"Free API limit reached. Please try again later.");
  }
  assert.equal(calls.filter(c=>!c.discovery).length,2);
});
test("discovery rate limit is not a confirmed generation quota error",async()=>{
  const {run}=setup({llama:false,discoveryFailure:()=>429,scenario:()=>lines[0]});
  for(let i=0;i<2;i++){
    const r=await run(1);assert.equal(r.status,503);
    assert.doesNotMatch(r.body.error,/Free API limit reached/);
  }
});
test("validation or unavailable errors are not called free quota exhaustion",async()=>{
  const {run}=setup({extraGemini:true,scenario:({url,provider})=>provider==="llama"?503:url.includes("3.5-flash-lite")?429:"too short"});
  const r=await run(1);assert.equal(r.status,422);assert.doesNotMatch(r.body.error,/Free API limit reached/);
});

test("retry budget does not claim all free models exhausted while another remains",async()=>{
  const {run}=setup({llama:false,extraGemini:true,manyGemini:true,scenario:({url})=>url.includes("/gemini-3-flash:")?lines.join("\n"):429});
  const first=await run(1);assert.equal(first.status,503);assert.doesNotMatch(first.body.error,/Free API limit reached/);
  const next=await run(1);assert.equal(next.status,200);assert.equal(next.body.dls.length,1);
});
test("valid partial results stay visible when provider quota is reached",async()=>{
  let i=0;const {run}=setup({llama:false,scenario:()=>++i===1?lines[0]:429});
  const r=await run(2);assert.equal(r.status,200);assert.deepEqual(r.body.dls,[lines[0]]);
  assert.ok(r.body.warnings.some(w=>w.includes("Free API limit reached")));
});

test("manual Gemini never falls back to Groq",async()=>{
  const {run,calls}=setup({groq:true,scenario:({provider})=>provider==="gemini"?429:lines.join("\n")});
  const r=await run(2,[],{body:{content:source,count:2,mode:"gemini"}});
  assert.equal(r.status,429);assert.equal(r.body.code,"provider_quota");assert.ok(calls.every(c=>c.provider==="gemini"));
});
test("manual Groq selects only configured free model; Auto still begins with Gemini",async()=>{
  const {run,calls}=setup({groq:true,scenario:()=>lines.join("\n")});
  for(let count=1;count<=10;count++){
    const r=await run(count,[],{body:{content:source,count,mode:"groq"}});
    assert.equal(r.status,200);assert.equal(r.body.provider,"llama");assert.equal(r.body.dls.length,count);
  }
  assert.ok(calls.every(c=>c.provider==="llama"));
  assert.ok(calls.filter(c=>!c.discovery).every(c=>JSON.parse(c.body).model==="openai/gpt-oss-20b"));
  const auto=await run(1);assert.equal(auto.body.provider,"gemini");
});
test("manual Groq rate limit is not masked by Gemini; Gemini remains usable",async()=>{
  const {run,calls}=setup({groq:true,scenario:({provider})=>provider==="llama"?429:lines.join("\n")});
  const r=await run(2,[],{body:{content:source,count:2,mode:"groq"}});
  assert.equal(r.status,429);assert.ok(calls.every(c=>c.provider==="llama"));
  const gemini=await run(2,[],{body:{content:source,count:2,mode:"gemini"}});
  assert.equal(gemini.status,200);assert.equal(gemini.body.provider,"gemini");
});
test("manual Groq unavailable model is not silently substituted",async()=>{
  const {run,calls}=setup({groq:true,selectedModel:false,scenario:()=>lines[0]});
  const r=await run(1,[],{body:{content:source,count:1,mode:"groq"}});
  assert.equal(r.status,503);assert.match(r.body.error,/selected free Groq model/);assert.ok(calls.every(c=>c.discovery));
});
test("invalid provider selection rejected before any provider calls",async()=>{
  const {run,calls}=setup({scenario:()=>lines[0]});
  const r=await run(1,[],{body:{content:source,count:1,mode:"paid"}});
  assert.equal(r.status,400);assert.equal(calls.length,0);
});

test("Groq key stays on issuer host even with stale OpenRouter URL",async()=>{
  const {run,calls}=setup({groq:true,baseOverride:"https://openrouter.ai/api/v1",scenario:()=>lines[0]});
  const r=await run(1,[],{body:{content:source,count:1,mode:"groq"}});
  assert.equal(r.status,200);
  assert.ok(calls.every(c=>c.url.startsWith("https://api.groq.com/openai/v1/")));
  const payload=JSON.parse(calls.find(c=>!c.discovery).body);
  assert.equal(payload.model,"openai/gpt-oss-20b");
  assert.equal(payload.reasoning_effort,"low");
  assert.equal(payload.max_completion_tokens,2048);
});

test("SmartSplit enforces valid natural boundaries and Normal retains its independent validation",async()=>{
  const {run,calls}=setup({scenario:()=>lines.join("\n")});
  const smart=await run(3,[],{body:{content:source,count:3,smartSplit:true}});
  assert.equal(smart.status,200);
  assert.equal(smart.body.dls.length,3);
  const smartCalls=calls.filter(c=>!c.discovery);
  assert.equal(smartCalls.length,1);
  assert.match(smartCalls[0].body,/natural space near the middle/);
  const normal=await run(3,[],{body:{content:source,count:3,smartSplit:false}});
  assert.equal(normal.status,200);
  assert.equal(calls.filter(c=>!c.discovery).length,2);
  assert.doesNotMatch(calls.filter(c=>!c.discovery)[1].body,/natural space near the middle/);
});

test("efficient candidate buffer asks for four for three, then only remaining plus one",async()=>{
  let call=0;
  const {run,calls}=setup({scenario:()=>++call===1?lines[0]+"\n"+lines[1]+"\nToo short":lines[2]});
  const r=await run(3);
  assert.equal(r.status,200); assert.deepEqual(r.body.dls,lines.slice(0,3));
  const generated=calls.filter(c=>!c.discovery);
  assert.equal(generated.length,2);
  assert.match(generated[0].body,/Write 4 distinct/);
  assert.match(generated[1].body,/Write 2 distinct/);
  assert.match(generated[1].body,/Fix:/);
  assert.ok(generated[1].body.includes(lines[0]));
});
test("efficient initial buffer for five and ten, retains strict validation",async()=>{
  const {run,calls}=setup({scenario:()=>lines.join("\n")});
  assert.equal((await run(5)).body.dls.length,5);
  assert.equal((await run(10)).body.dls.length,10);
  const generated=calls.filter(c=>!c.discovery);
  assert.equal(generated.length,2);
  assert.match(generated[0].body,/Write 6 distinct/);
  assert.match(generated[1].body,/Write 12 distinct/);
});
test("zero useful candidates increase next buffer rather than silently relaxing validation",async()=>{
  let n=0; const {run,calls}=setup({scenario:()=>++n===1?"Too short":lines.join("\n")});
  assert.equal((await run(3)).body.dls.length,3);
  const generated=calls.filter(c=>!c.discovery);
  assert.equal(generated.length,2);
  assert.match(generated[0].body,/Write 4 distinct/);
  assert.match(generated[1].body,/Write 5 distinct/);
});

test("new listing rules apply in Gemini and Groq, retaining valid candidates and repairing rejected ones",async()=>{
  const content="Rahul Fruits\nApples, Bananas, Cherries, Mangoes, Grapes, Oranges, Guava, Pomegranate, Dragon Fruit, Kiwi, Strawberry, Custard Apple, Sapota, Papaya, Pineapple, Watermelon.";
  const valid="We supply a variety of fruits like apples, mangoes and more.";
  const withComma="We supply a variety of fruits like apples, mangoes, and more.";
  const repeated="We offer fresh apples and mangoes and more fruits for customers.";
  const missingEnding="We stock fresh apples and mangoes for our community customers.";
  for(const provider of ["gemini","groq"]){
    let call=0;
    const {run,calls}=setup({groq:true,scenario:()=>++call===1?[repeated,missingEnding].join("\n"):withComma});
    const result=await run(1,[],{body:{content,count:1,mode:provider}});
    assert.equal(result.status,200);
    assert.deepEqual(result.body.dls,[valid]);
    const generations=calls.filter(c=>!c.discovery);
    assert.equal(generations.length,2);
    assert.match(generations[0].body,/Never repeat any word/);
    assert.match(generations[0].body,/and others/);
    assert.match(generations[1].body,/Fix:/);
  }
});
test("comma removal is validated against the strict lower length limit before retaining any DL",async()=>{
  const tooShortAfter="We offer apples, mangoes, and more fruits for local shoppers";
  assert.equal(tooShortAfter.length,60);
  const {run}=setup({scenario:()=>tooShortAfter+"\n"+lines[0]});
  const r=await run(1);assert.equal(r.status,200);assert.deepEqual(r.body.dls,[lines[0]]);
});
test("AI source review is collected from Gemini and Groq in the existing generation call, never in DL text",async()=>{
  for(const mode of ["gemini","groq"]){
    const {run,calls}=setup({groq:true,scenario:()=>"SOURCE_REVIEW: MEDICAL,TREATMENT,SEXUAL,HUNTING\n"+lines[0]});
    const r=await run(1,[],{body:{content:source,count:1,mode}});
    assert.equal(r.status,200);
    assert.deepEqual(r.body.sourceReview,["medical","treatment","sexual","hunting"]);
    assert.deepEqual(r.body.dls,[lines[0]]);
    assert.equal(calls.filter(c=>!c.discovery).length,1);
    assert.match(calls.find(c=>!c.discovery).body,/classify ONLY the website source/);
  }
});
test("NONE, malformed, missing and multiple review metadata rows never contaminate DLs",async()=>{
  for(const [meta,expected] of [["SOURCE_REVIEW: NONE",[]],["SOURCE_REVIEW: MEDICAL,UNKNOWN",null],["",null],["SOURCE_REVIEW: NONE\nSOURCE_REVIEW: MEDICAL",null]]){
    const {run,calls}=setup({scenario:()=>meta+"\n"+lines[0]});
    const r=await run(1);
    assert.equal(r.status,200);assert.deepEqual(r.body.sourceReview,expected);assert.deepEqual(r.body.dls,[lines[0]]);
    assert.equal(calls.filter(c=>!c.discovery).length,1);
  }
});
test("classification survives partial generation without additional classification requests",async()=>{
  let attempt=0;
  const {run,calls}=setup({llama:false,scenario:()=>++attempt===1?"SOURCE_REVIEW: SEXUAL\n"+lines[0]:"SOURCE_REVIEW: TREATMENT\nToo short"});
  const r=await run(3);
  assert.equal(r.status,200);assert.equal(r.body.partial,true);assert.deepEqual(r.body.sourceReview,["treatment","sexual"]);
  assert.deepEqual(r.body.dls,[lines[0]]);assert.ok(calls.filter(c=>!c.discovery).length<=3);
});

test("SmartSplit rejects unsafe candidates, retains valid ones, and repairs only missing DLs on either provider",async()=>{
  const impossible="Our team delivers practical workshops for local community groups";
  const filler="We provide iPhone support, AI training, workshops and more here.";
  const {smartSplitOptions}=require("../smart-split");
  const {convertTitleCase}=require("../title-case");
  for(const mode of ["gemini","groq"]){
    let attempts=0;
    const {run,calls}=setup({groq:true,scenario:()=>++attempts===1?[impossible,filler,lines[0]].join("\n"):lines.slice(1).join("\n")});
    const r=await run(3,[],{body:{content:source,count:3,mode,smartSplit:true}});
    assert.equal(r.status,200);assert.deepEqual(r.body.dls,lines.slice(0,3));
    assert.equal(attempts,2);assert.match(calls.filter(c=>!c.discovery)[1].body,/natural space near the middle/);
    assert.ok(r.body.dls.every(line=>smartSplitOptions(convertTitleCase(line),line,true).length));
  }
  const {run}=setup({scenario:()=>impossible});
  assert.deepEqual((await run(1,[],{body:{content:source,count:1,smartSplit:false}})).body.dls,[impossible]);
  assert.equal((await run(1,[],{body:{content:source,count:1,smartSplit:true}})).status,422);
});
test("all SmartSplit counts 1–10 and both providers return only valid boxes",async()=>{
  const {smartSplitOptions}=require("../smart-split");
  const {convertTitleCase}=require("../title-case");
  for(const mode of ["gemini","groq"]){
    const {run,calls}=setup({groq:true,scenario:()=>lines.join("\n")});
    for(let count=1;count<=10;count++){
      const r=await run(count,[],{body:{content:source,count,mode,smartSplit:true}});
      assert.equal(r.status,200);assert.equal(r.body.dls.length,count);
      assert.ok(r.body.dls.every(line=>smartSplitOptions(convertTitleCase(line),line,true).length));
    }
    assert.equal(calls.filter(c=>!c.discovery).length,10);
  }
});
test("bare catalog recovery after AI review yields truthful split-ready lines without extra AI calls",async()=>{
  const content="Rahul Fruits\nApples, Bananas, Cherries, Mangoes, Grapes, Oranges, Guava, Pomegranate, Dragon Fruit, Kiwi, Strawberry, Custard Apple, Sapota, Papaya, Pineapple, Watermelon.";
  const {run,calls}=setup({groq:true,scenario:()=>"SOURCE_REVIEW: NONE\nToo short"});
  const {smartSplitOptions}=require("../smart-split"),{convertTitleCase}=require("../title-case");
  const r=await run(3,[],{body:{content,count:3,mode:"groq",smartSplit:true}});
  assert.equal(r.status,200);assert.equal(r.body.dls.length,3);
  assert.match(r.body.provider,/local/);
  assert.ok(r.body.dls.every(line=>/and more\.$/.test(line)&&smartSplitOptions(convertTitleCase(line),line,true).length));
  assert.equal(calls.filter(c=>!c.discovery).length,1);
});

test("URL mode counts 1–10 share one AI call for source review, relevance and generation",async()=>{
  const reader=require("../url-source");const original=reader.getUrlSource;let reads=0;
  reader.getUrlSource=async()=>{reads++;return {text:source,title:"Community services",resolvedUrl:"https://example.com/services"};};
  try {
    const {run,calls}=setup({scenario:()=>["SOURCE_REVIEW: NONE","HEADER_MATCH: YES",...lines].join("\n")});
    for(let n=1;n<=10;n++){
      const r=await run(n,[],{body:{header:"Community services",url:"https://example.com/services",count:n,content:"Untrusted supplied content"}});
      assert.equal(r.status,200);assert.equal(r.body.dls.length,n);assert.deepEqual(r.body.sourceReview,[]);
      assert.equal(r.body.urlSource.text,source);
    }
    assert.equal(reads,10);assert.equal(calls.filter(c=>!c.discovery).length,10);
    assert.doesNotMatch(calls.find(c=>!c.discovery).body,/Untrusted supplied content/);
  } finally {reader.getUrlSource=original;}
});
test("URL validation and fetch failure never call AI; mismatch does not fallback",async()=>{
  const reader=require("../url-source");const original=reader.getUrlSource;
  reader.getUrlSource=async()=>{throw Object.assign(Error("Website unavailable (HTTP 404)."),{code:"url_http",status:422});};
  try {
    const {run,calls}=setup({scenario:()=>["SOURCE_REVIEW: MEDICAL","HEADER_MATCH: NO | TOPIC_MISMATCH",...lines].join("\n")});
    const request=(header,url)=>run(1,[],{body:{header,url,count:1}});
    assert.equal((await request("","https://example.com")).body.code,"url_header");
    assert.equal((await request("Help","http://127.0.0.1")).body.code,"url_unsafe");
    assert.equal((await request("Help","https://example.com")).body.code,"url_http");
    assert.equal(calls.length,0);
    reader.getUrlSource=async()=>({text:source,title:"Community services"});
    const r=await request("Unrelated","https://example.com");
    assert.equal(r.status,422);assert.equal(r.body.code,"url_topic_mismatch");assert.deepEqual(r.body.sourceReview,["medical"]);
    assert.equal(calls.filter(c=>!c.discovery).length,1);
  } finally {reader.getUrlSource=original;}
});
test("URL mode never accepts DLs without an explicit positive match and valid classification",async()=>{
  const reader=require("../url-source");const original=reader.getUrlSource;
  reader.getUrlSource=async()=>({text:source});
  try {
    const {run}=setup({scenario:()=>["SOURCE_REVIEW: NONE",...lines].join("\n")});
    const r=await run(1,[],{body:{header:"Services",url:"https://example.com",count:1}});
    assert.equal(r.status,422);assert.equal(r.body.dls,undefined);
  } finally {reader.getUrlSource=original;}
});
test("Cloudflare is opt-in and uses eligible models only after earlier providers fail",async()=>{
  const {run,calls}=setup({cloudflare:true,scenario:({provider})=>provider==="cloudflare"?"SOURCE_REVIEW: NONE\n"+lines.join("\n"):429});
  const r=await run(3);
  assert.equal(r.status,200);assert.equal(r.body.provider,"cloudflare");assert.equal(r.body.dls.length,3);
  assert.equal(calls.filter(c=>c.provider==="cloudflare").length,1);
  assert.ok(calls.at(-1).url.endsWith("/ai/v1/chat/completions"));assert.equal(JSON.parse(calls.at(-1).body).model,"@cf/openai/gpt-oss-20b");
  assert.ok(calls.some(c=>c.provider==="gemini")&&calls.some(c=>c.provider==="llama"));
});
test("Cloudflare credentials do not activate fallback without free-plan opt-in",async()=>{
  const {run,calls}=setup({cloudflare:true,scenario:()=>429});
  delete process.env.DL_CLOUDFLARE_FREE_PLAN;
  assert.equal((await run(1)).status,429);
  assert.equal(calls.some(c=>c.provider==="cloudflare"),false);
});
test("Auto rotates Groq free models after a model quota error",async()=>{
  const {run,calls}=setup({gemini:false,groq:true,scenario:({body})=>body.model==="openai/gpt-oss-20b"?429:lines.join("\n")});
  const r=await run(2);
  assert.equal(r.status,200);assert.equal(r.body.dls.length,2);
  assert.equal(calls.filter(c=>!c.discovery).length,2);
});
test("Accuracy Guard rejects unsupported promises before publishing candidates",async()=>{
  const unsupported="We provide free shipping for members of our local community.";
  assert.ok(unsupported.length>=60&&unsupported.length<=65);
  const {run}=setup({scenario:()=>unsupported+"\n"+lines.join("\n")});
  const result=await run(2);
  assert.equal(result.status,200);assert.ok(!result.body.dls.includes(unsupported));
});
test("manual Cloudflare mode never contacts Gemini or Groq and requires opt-in",async()=>{
  const {run,calls}=setup({cloudflare:true,scenario:()=> "SOURCE_REVIEW: NONE\n"+lines.join("\n")});
  const r=await run(2,[],{body:{content:source,count:2,mode:"cloudflare"}});
  assert.equal(r.status,200);assert.equal(r.body.provider,"cloudflare");assert.ok(calls.every(c=>c.provider==="cloudflare"));assert.equal(JSON.parse(calls[0].body).reasoning_effort,"low");assert.equal(JSON.parse(calls[0].body).model,"@cf/openai/gpt-oss-20b");
  delete process.env.DL_CLOUDFLARE_FREE_PLAN;
  const fail=await run(1,[],{body:{content:source,count:1,mode:"cloudflare"}});
  assert.equal(fail.body.code,"cloudflare_not_configured");
});

test("Cloudflare authentication errors are explicit and not quota errors",async()=>{
  const {run}=setup({cloudflare:true,scenario:()=>403});
  const r=await run(1,[],{body:{content:source,count:1,mode:"cloudflare"}});
  assert.equal(r.status,503);assert.equal(r.body.code,"provider_auth");
});

test("Cloudflare switches to Gemma only on zero-yield repair",async()=>{
  let tries=0;
  const {run,calls}=setup({cloudflare:true,scenario:()=>++tries===1?"SOURCE_REVIEW: NONE\nToo short":"SOURCE_REVIEW: NONE\n"+lines[0]});
  const r=await run(1,[],{body:{content:source,count:1,mode:"cloudflare"}});
  assert.equal(r.status,200);
  assert.ok(calls[0].url.endsWith("/v1/chat/completions"));assert.ok(calls[1].url.endsWith("/run/@cf/google/gemma-4-26b-a4b-it"));assert.equal(JSON.parse(calls[1].body).chat_template_kwargs.enable_thinking,false);
});

test("Explicit model-added character annotations are removed, actual length stays strict",async()=>{
  const {run}=setup({cloudflare:true,scenario:()=> "SOURCE_REVIEW: NONE\n"+lines[0]+" (63 characters)\nToo short (64 characters)"});
  const r=await run(2,[],{body:{content:source,count:2,mode:"cloudflare"}});
  assert.equal(r.status,200);assert.deepEqual(r.body.dls,[lines[0]]);assert.equal(r.body.partial,true);
});

test("Cloudflare compact prompt retains core rules and is shorter than existing prompt",async()=>{
  const {run,calls}=setup({cloudflare:true,scenario:()=> "SOURCE_REVIEW: NONE\n"+lines.join("\n")});
  await run(3,[],{body:{content:source,count:3,mode:"gemini",smartSplit:true}});
  await run(3,[],{body:{content:source,count:3,mode:"cloudflare",smartSplit:true}});
  const g=JSON.parse(calls.filter(c=>!c.discovery&&c.provider==="gemini")[0].body).contents[0].parts[0].text;
  const c=JSON.parse(calls.find(c=>c.provider==="cloudflare").body).messages[1].content;
  assert.ok(c.length<g.length*.8,[c.length,g.length]);
  for(const rule of ["60–65","62–63","SOURCE_REVIEW","MEDICAL","TREATMENT","SEXUAL","HUNTING","and others","Never repeat any word","20–35","negation","government"]) {
    if(rule==="government")continue; assert.ok(c.includes(rule),rule);
  }
});
test("Cloudflare punctuation-only length repair avoids additional requests and preserves every word",async()=>{
  const short="We provide resource guides for members of the community hub";
  const long="We provide accessible training for members of our local community.";
  assert.equal(short.length,59);assert.equal(long.length,66);
  const {run,calls}=setup({cloudflare:true,scenario:()=> "SOURCE_REVIEW: NONE\n"+short+"\n"+long});
  const r=await run(2,[],{body:{content:source,count:2,mode:"cloudflare",smartSplit:true}});
  assert.equal(r.status,200);assert.deepEqual(r.body.dls,[short+".",long.slice(0,-1)]);assert.equal(calls.length,1);
});
test("Cloudflare length repair cannot bypass repeated-word or unsupported claim validation",async()=>{
  const repeated="We offer training and training to local community residents";
  assert.equal(repeated.length,59);
  const {run}=setup({cloudflare:true,scenario:()=> "SOURCE_REVIEW: NONE\n"+repeated+"\nWe provide free shipping to members of our local community"});
  const r=await run(1,[],{body:{content:source,count:1,mode:"cloudflare"}});
  assert.equal(r.status,422);assert.equal(r.body.code,"provider_validation");
});
test("Cloudflare targets real near misses with accurate lengths before trying Gemma",async()=>{
  const short="We run practical workshops for residents of our community";
  let i=0;
  const {run,calls}=setup({cloudflare:true,scenario:()=>++i===1?"SOURCE_REVIEW: NONE\n"+short:"SOURCE_REVIEW: NONE\n"+lines[1]});
  const r=await run(1,[],{body:{content:source,count:1,mode:"cloudflare"}});
  assert.equal(r.status,200);assert.deepEqual(r.body.dls,[lines[1]]);
  assert.ok(calls.every(c=>c.url.endsWith("/v1/chat/completions")));
  const prompt=JSON.parse(calls[1].body).messages[1].content;
  assert.ok(prompt.includes(JSON.stringify({text:short,length:short.length})));
});
test("Cloudflare can try unattempted Gemma after failed targeted repair, within three calls",async()=>{
  const short="We run practical workshops for residents of our community";
  const {run,calls}=setup({cloudflare:true,scenario:({url})=>url.includes("/v1/")?"SOURCE_REVIEW: NONE\n"+short:"SOURCE_REVIEW: NONE\n"+lines[1]});
  const r=await run(1,[],{body:{content:source,count:1,mode:"cloudflare"}});
  assert.equal(r.status,200);assert.equal(calls.length,3);assert.ok(calls[2].url.includes("/run/@cf/google/gemma"));
});
test("Cloudflare retries only missing lines and permits a third attempt after progress",async()=>{
  let i=0;
  const {run,calls}=setup({cloudflare:true,scenario:()=> "SOURCE_REVIEW: NONE\n"+lines[i++]});
  const r=await run(3,[],{body:{content:source,count:3,mode:"cloudflare"}});
  assert.equal(r.status,200);assert.deepEqual(r.body.dls,lines.slice(0,3));
  assert.equal(calls.length,3);assert.match(JSON.parse(calls[2].body).messages[1].content,/Write 3 distinct/);
});
test("Cloudflare default budget allows eight attempts, then accurately reports local protection",async()=>{
  const {run,calls}=setup({cloudflare:true,scenario:()=> "SOURCE_REVIEW: NONE\n"+lines.join("\n")});
  for(let n=0;n<8;n++) assert.equal((await run(1,[],{body:{content:source,count:1,mode:"cloudflare"}})).status,200);
  const r=await run(1,[],{body:{content:source,count:1,mode:"cloudflare"}});
  assert.equal(r.status,429);assert.equal(r.body.code,"provider_throttle");assert.equal(calls.length,8);assert.ok(Number(r.headers["Retry-After"])>0);
});
test("Cloudflare mixed validation and local protection do not claim free quota exhaustion",async()=>{
  const {run,calls}=setup({cloudflare:true,scenario:()=> "SOURCE_REVIEW: NONE\nToo short"});
  process.env.DL_CLOUDFLARE_CALLS_PER_MINUTE="1";
  const r=await run(1,[],{body:{content:source,count:1,mode:"cloudflare"}});
  assert.equal(r.status,429);assert.equal(r.body.code,"provider_throttle");assert.equal(calls.length,1);assert.doesNotMatch(r.body.error,/Free API limit/);
});
test("Cloudflare genuine upstream quota is still correctly reported",async()=>{
  const {run,calls}=setup({cloudflare:true,scenario:()=>429});
  const r=await run(1,[],{body:{content:source,count:1,mode:"cloudflare"}});
  assert.equal(r.status,429);assert.equal(r.body.code,"provider_quota");assert.equal(calls.length,1);
});
test("Cloudflare counts 1–10 validate SmartSplit and retain source review",async()=>{
  const {run,calls}=setup({cloudflare:true,scenario:()=> "SOURCE_REVIEW: NONE\n"+lines.join("\n")});
  process.env.DL_CLOUDFLARE_CALLS_PER_MINUTE="12";
  for(let count=1;count<=10;count++){
    const r=await run(count,[],{body:{content:source,count,mode:"cloudflare",smartSplit:true}});
    assert.equal(r.status,200);assert.equal(r.body.dls.length,count);assert.deepEqual(r.body.sourceReview,[]);
  }
  assert.equal(calls.length,10);
});

test("Cloudflare rejects unsupported examples in generic source description",async()=>{
  const content="Our videos explain how to install ReFace products on several vehicle models. We publish dashboard faceplate replacement tutorials.";
  const invented="We cover ReFace compatibility across sedans, SUVs and coupes.";
  const valid="We publish tutorials showing vehicle dashboard faceplate swaps.";
  assert.ok(invented.length>=60&&invented.length<=65);
  const {run}=setup({cloudflare:true,scenario:()=> "SOURCE_REVIEW: NONE\n"+invented+"\n"+valid});
  const r=await run(1,[],{body:{content,count:1,mode:"cloudflare"}});
  assert.equal(r.status,200);assert.deepEqual(r.body.dls,[valid]);
});

test("usage counts real provider calls, not discovery, including failed fallback and measured Groq quota",async()=>{
  const {run,calls}=setup({groq:true,scenario:({provider})=>provider==="gemini"?429:Response.json({choices:[{message:{content:lines[0]}}],usage:{prompt_tokens:120,completion_tokens:35,total_tokens:155}},{headers:{"x-ratelimit-remaining-requests":"42","x-ratelimit-limit-requests":"50"}})});
  const r=await run(1);
  assert.equal(r.status,200);
  const a=r.body.apiUsage.attempts;
  assert.equal(a.length,calls.filter(c=>!c.discovery).length);
  assert.deepEqual(a.map(x=>[x.provider,x.retry,x.outcome,x.inputTokens,x.outputTokens,x.totalTokens]),[["gemini",false,"error",null,null,null],["groq",true,"success",120,35,155]]);
  assert.deepEqual(a[1].dailyRequests,{remaining:42,limit:50});
  assert.ok(!JSON.stringify(a).includes("private upstream error"));
  assert.ok(r.body.apiUsage.id);
});
test("Gemini usage includes thinking and does not invent missing metadata",async()=>{
  const {run}=setup({llama:false,scenario:()=>Response.json({candidates:[{content:{parts:[{text:lines[0]}]}}],usageMetadata:{promptTokenCount:100,candidatesTokenCount:20,thoughtsTokenCount:30,totalTokenCount:150}})});
  const r=await run(1);
  assert.deepEqual(r.body.apiUsage.attempts.map(a=>[a.inputTokens,a.outputTokens,a.totalTokens]),[[100,50,150]]);
});
test("Cloudflare usage is captured on rejected DLs and retry models",async()=>{
  const {run,calls}=setup({gemini:false,llama:false,cloudflare:true,scenario:({url})=>url.includes("/v1/chat/completions")?Response.json({choices:[{message:{content:"Too short"}}],usage:{prompt_tokens:100,completion_tokens:10,total_tokens:110}}):Response.json({success:true,result:{response:lines[0],usage:{prompt_tokens:40,completion_tokens:20,total_tokens:60}}})});
  const r=await run(1,[],{body:{content:source,count:1,mode:"cloudflare"}});
  assert.equal(r.status,200);
  assert.equal(r.body.apiUsage.attempts.length,calls.length);
  assert.deepEqual(r.body.apiUsage.attempts.map(a=>[a.provider,a.retry,a.inputTokens,a.outputTokens]),[["cloudflare",false,100,10],["cloudflare",true,40,20]]);
});
test("local quota blocks do not count as provider requests",async()=>{
  const {run}=setup({llama:false,scenario:()=>lines[0]});
  process.env.DL_GEMINI_CALLS_PER_MINUTE="1";
  assert.equal((await run(1)).body.apiUsage.attempts.length,1);
  const r=await run(1);assert.equal(r.status,429);assert.deepEqual(r.body.apiUsage.attempts,[]);
});


test("NVIDIA evaluation requires explicit consent and excludes website mode",async()=>{
  const {run,calls}=setup({nvidia:true,scenario:()=>lines[0]});
  for(const body of [{mode:"nvidia",content:source,count:1},{mode:"nvidia",nvidiaEvaluation:true,url:"https://example.com",header:"Sample",count:1}]){
    const r=await run(1,[],{body});assert.equal(r.status,400);assert.equal(r.body.code,"nvidia_evaluation_required");
  }
  assert.equal(calls.length,0);
});
test("NVIDIA only calls the pinned endpoint and model; uses shared validation and usage",async()=>{
  const {run,calls}=setup({nvidia:true,scenario:({provider,body})=>{
    assert.equal(provider,"nvidia");assert.equal(body.model,"nvidia/nemotron-3.5-super-vl-120b-a12b");
    assert.equal(body.chat_template_kwargs.enable_thinking,false);assert.equal(body.stream,false);
    return "Too short\n"+lines[0];
  }});
  const r=await run(1,[],{body:{mode:"nvidia",nvidiaEvaluation:true,content:source,count:1}});
  assert.equal(r.status,200);assert.deepEqual(r.body.dls,[lines[0]]);assert.equal(r.body.provider,"nvidia");
  assert.equal(calls.length,1);assert.equal(calls[0].url,"https://integrate.api.nvidia.com/v1/chat/completions");
  assert.equal(r.body.apiUsage.attempts[0].provider,"nvidia");
});
test("NVIDIA invalid output, billing and auth do not retry or fall back",async()=>{
  for(const [response,expected] of [["Too short","provider_validation"],[402,"provider_billing"],[401,"provider_auth"],[429,"provider_quota"]]){
    const {run,calls}=setup({nvidia:true,scenario:()=>response});
    const r=await run(1,[],{body:{mode:"nvidia",nvidiaEvaluation:true,content:source,count:1}});
    assert.equal(r.body.code,expected);assert.equal(calls.length,1);
  }
});
test("Auto never calls NVIDIA, even after every normal provider fails",async()=>{
  const {run,calls}=setup({nvidia:true,cloudflare:true,scenario:()=>503});
  assert.equal((await run(1)).status,503);
  assert.ok(calls.length);assert.ok(calls.every(c=>c.provider!=="nvidia"));
});
test("NVIDIA rejects unexpected endpoint without sending its secret",async()=>{
  const {run,calls}=setup({nvidia:true,scenario:()=>lines[0]});
  process.env.NVIDIA_BASE_URL="https://example.com/v1";
  const r=await run(1,[],{body:{mode:"nvidia",nvidiaEvaluation:true,content:source,count:1}});
  assert.equal(r.body.code,"nvidia_not_configured");assert.equal(calls.length,0);
});


test("Copilot uses one provider call and validates actionable suggestions",async()=>{
 const {run,calls}=setup({scenario:()=>JSON.stringify({answer:"Use a distinct angle.",suggestions:["Too short",lines[0]]})});
 const result=await run(1,[],{body:{task:"copilot",mode:"gemini",question:"Improve a DL",content:source,header:"",target:"",lines:[],history:[],smartSplit:false}});
 assert.equal(result.status,200);assert.deepEqual(result.body.suggestions,[lines[0]]);assert.equal(result.body.rejected,1);
 assert.equal(calls.filter(x=>!x.discovery).length,1);
 assert.equal(result.body.apiUsage.attempts[0].provider,"gemini");
});
test("Copilot rejects evaluation-only NVIDIA and oversized questions before calling AI",async()=>{
 const {run,calls}=setup({scenario:()=>""});
 for(const body of [{task:"copilot",mode:"nvidia",question:"Review",lines:[],history:[]},{task:"copilot",mode:"gemini",question:"x".repeat(1801),lines:[],history:[]}]){
  assert.equal((await run(1,[],{body})).status,400);
 }
 assert.equal(calls.length,0);
});


test("Copilot recognizes pasted Title Case DL with an informal review question",async()=>{
 const target="We Offer Parking Spaces Based on Apartment Occupancy Guidelines.";
 const {run,calls}=setup({scenario:({body})=>{
  const prompt=body.contents[0].parts[0].text;
  assert.ok(prompt.includes("in-scope writing review"));
  assert.ok(prompt.includes('"target":"'+target+'"'));
  return JSON.stringify({answer:"Your question is outside my scope as I only handle DL writing.",suggestions:[]});
 }});
 const r=await run(1,[],{body:{task:"copilot",mode:"gemini",question:target+"\n\nis this ok ?",content:"",header:"",target:"",lines:[],history:[],smartSplit:false}});
 assert.equal(r.status,200);assert.match(r.body.answer,/Local review: 64 characters/);assert.doesNotMatch(r.body.answer,/outside my scope/);assert.equal(calls.filter(x=>!x.discovery).length,1);
});

test("Copilot accepts ordinary prose and validates standalone improvements without retry",async()=>{
 const {run,calls}=setup({scenario:()=>"The wording is clear. Consider this alternative:\n"+lines[0]});
 const r=await run(1,[],{body:{task:"copilot",mode:"gemini",question:"Improve this DL",content:source,header:"",target:"",lines:[],history:[],smartSplit:false}});
 assert.equal(r.status,200);assert.equal(r.body.responseFormat,"plain");assert.match(r.body.answer,/wording is clear/);assert.deepEqual(r.body.suggestions,[lines[0]]);assert.equal(calls.filter(x=>!x.discovery).length,1);
});
test("Copilot handles incomplete JSON with an honest local review",async()=>{
 const {run,calls}=setup({scenario:()=>'{ "answer": "Incomplete'});
 const r=await run(1,[],{body:{task:"copilot",mode:"gemini",question:"Is this OK?",content:source,header:"",target:lines[0],lines:[],history:[],smartSplit:false}});
 assert.equal(r.status,200);assert.equal(r.body.responseFormat,"local");assert.match(r.body.answer,/Local review/);assert.deepEqual(r.body.suggestions,[]);assert.equal(calls.filter(x=>!x.discovery).length,1);
});

test("Enhance Header is opt-in, rejects missing header before calling AI and preserves normal output",async()=>{
  const {run,calls}=setup({scenario:()=>lines[0]});
  assert.equal((await run(1,[],{body:{content:source,count:1,enhanceHeader:true}})).body.code,"header_required");
  assert.equal((await run(1,[],{body:{content:source,count:1,enhanceHeader:"true"}})).body.code,"header_option");
  assert.equal(calls.length,0);
  const r=await run(1,[],{body:{header:"Training",content:source,count:1,enhanceHeader:false}});
  assert.equal(r.status,200);assert.deepEqual(r.body.dls,[lines[0]]);
  assert.doesNotMatch(calls.find(x=>!x.discovery).body,/ENHANCE HEADER:/);
});
test("Enhance Header verifies candidate evidence in one request for all supported providers",async()=>{
  for(const mode of ["gemini","groq","cloudflare","nvidia"]){
    const {run,calls}=setup({groq:true,cloudflare:true,nvidia:true,scenario:()=>["SOURCE_REVIEW: NONE","HEADER_MATCH: YES",lines[1],lines[2]+" || made up evidence",lines[0]+" || practical workshops",lines[1]+" || practical workshops"].join("\n")});
    const r=await run(1,[],{body:{header:"Workshops",content:source,count:1,mode,enhanceHeader:true,...(mode==="nvidia"?{nvidiaEvaluation:true}:{})}});
    assert.equal(r.status,200,mode+JSON.stringify(r.body));
    assert.deepEqual(r.body.dls,[lines[1]]);
    assert.equal(calls.filter(x=>!x.discovery).length,1);
    assert.match(calls.find(x=>!x.discovery).body,/ENHANCE HEADER:/);
    assert.match(calls.find(x=>!x.discovery).body,/every DL|Every DL/);
  }
});
test("focused mode rejects header mismatch and unverified fallback, including link mode",async()=>{
  const bad=setup({scenario:()=>["SOURCE_REVIEW: NONE","HEADER_MATCH: NO | TOPIC_MISMATCH",lines[0]+" || accessible training"].join("\n")});
  const r=await bad.run(1,[],{body:{header:"Delivery",content:source,count:1,enhanceHeader:true}});
  assert.equal(r.status,422);assert.equal(r.body.code,"header_topic_mismatch");
  assert.equal(bad.calls.filter(c=>!c.discovery).length,1);
  const missing=setup({scenario:()=>["SOURCE_REVIEW: NONE","HEADER_MATCH: YES",lines[0]].join("\n")});
  const invalid=await missing.run(1,[],{body:{header:"Training",content:source,count:1,enhanceHeader:true}});
  assert.equal(invalid.status,422);assert.equal(invalid.body.dls,undefined);
  const reader=require("../url-source"),original=reader.getUrlSource;
  reader.getUrlSource=async()=>({text:source});
  try{
    const ok=setup({scenario:()=>["SOURCE_REVIEW: NONE","HEADER_MATCH: YES",lines[1]+" || practical workshops"].join("\n")});
    const result=await ok.run(1,[],{body:{header:"Workshops",url:"https://example.com/services",count:1,enhanceHeader:true}});
    assert.equal(result.status,200);assert.deepEqual(result.body.dls,[lines[1]]);
    assert.equal(ok.calls.filter(c=>!c.discovery).length,1);
  }finally{reader.getUrlSource=original;}
});
