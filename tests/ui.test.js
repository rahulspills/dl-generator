// Dependency-free DOM interaction harness; run with node --test.
// Real browser layout is not simulated here.
const {test}=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const vm=require("node:vm");
const source="Our team provides community education, practical workshops, accessible training, local guidance and public outreach.";
const lines=[
"We provide accessible training for members of our community today",
"Our team delivers practical workshops for local community groups",
"We share resource guides to support learning across our community",
"Our mentors offer practical guidance to local community members",
"We provide public outreach services for local community members",
"Our education programs support local people with useful guidance",
"We offer information services for residents in our local community"
];
class Element {
  constructor(tag="div"){
    this.tag=tag;this.children=[];this.dataset={};this.style={};this.events={};this.attrs={};this.value="";this.disabled=false;this.hidden=false;this.textContent="";this.className="";
    this.classList={contains:n=>this.className.split(" ").includes(n),add:n=>{if(!this.classList.contains(n))this.className+=" "+n;},remove:n=>{this.className=this.className.split(" ").filter(x=>x!==n).join(" ");},toggle:(n,on)=>{if(on===undefined)on=!this.classList.contains(n);on?this.classList.add(n):this.classList.remove(n);}};
  }
  set innerHTML(v){this.children=[];this.html=v;}
  appendChild(e){if(e.tag==="fragment")this.children.push(...e.children);else this.children.push(e);return e;}
  append(...nodes){nodes.forEach(n=>this.appendChild(n));}
  insertBefore(e,b){this.children.splice(this.children.indexOf(b),0,e);}
  addEventListener(name,fn){(this.events[name]||=[]).push(fn);}
  async fire(name,event={}){if(name==="click"&&this.disabled)return;for(const fn of this.events[name]||[])await fn(event);}
  setAttribute(k,v){this.attrs[k]=v;}
  querySelectorAll(selector){const all=this.children.flatMap(c=>[c,...c.descendants()]);return selector==="[data-dl-mutate]"?all.filter(e=>"dlMutate" in e.dataset):all.filter(e=>e.classList.contains(selector.slice(1)));}
  descendants(){return this.children.flatMap(c=>[c,...c.descendants()]);}
  focus(){}
}
function setup(){
  const nodes={};
  const html=fs.readFileSync(require.resolve("../index.html"),"utf8");
  for(const m of html.matchAll(/id="([^"]+)"/g))nodes[m[1]]=new Element();
  const storage=new Map([["dlHistoryV2",JSON.stringify([{id:"old",text:lines[6],chars:lines[6].length,createdAt:"2026-12-01T10:00:00Z",favorite:true}])],["dlStatsV2",JSON.stringify({total:42})],["dlThemePreset","dark"]]);
  const document={body:new Element(),getElementById:id=>nodes[id]||null,querySelectorAll:()=>[],createElement:t=>new Element(t),createDocumentFragment:()=>new Element("fragment"),addEventListener(){}};
  const requests=[];let mode="normal";
  const context=vm.createContext({document,localStorage:{getItem:k=>storage.get(k),setItem:(k,v)=>storage.set(k,v)},setInterval:()=>0,clearInterval(){},setTimeout,clearTimeout,AbortController,Intl,Date,Math,console,JSON,fetch:async(url,opts)=>{
    const payload=JSON.parse(opts.body);requests.push(payload);
    return mode==="error"?Response.json({error:"Provider unavailable."},{status:503}):mode==="quota"?Response.json({error:"Free API limit reached. Please try again later.",code:"provider_quota"},{status:429,headers:{"Retry-After":"60"}}):mode==="throttle"?Response.json({error:"The website is temporarily slowing requests.",code:"site_throttle"},{status:429,headers:{"Retry-After":"5"}}):Response.json({dls:payload.replace?[lines[3]]:lines.slice(0,payload.count)});
  }});
  vm.runInContext(fs.readFileSync(require.resolve("../app.js"),"utf8"),context);
  return {nodes,document,requests,storage,context,mode:m=>mode=m,eval:code=>vm.runInContext(code,context)};
}
const arr=value=>JSON.parse(JSON.stringify(value));
test("edit rejects short text, saves history, preserves favorites and cancels",async()=>{
  const s=setup();s.nodes.contentInput.value=source;
  await s.eval("generateDls()");
  assert.deepEqual(arr(s.eval("allDls")),lines.slice(0,3));
  assert.equal(s.document.body.dataset.theme,"dark");
  let row=s.nodes.dlList.children[1];
  const button=label=>row.descendants().find(e=>e.textContent===label);
  await button("Edit").fire("click");
  const editor=row.descendants().find(e=>e.tag==="textarea");
  editor.value="Too short";await editor.fire("input");
  assert.equal(button("Save").disabled,true);
  editor.value=lines[4];await editor.fire("input");await button("Save").fire("click");
  assert.deepEqual(arr(s.eval("allDls")),[lines[0],lines[4],lines[2]]);
  row=s.nodes.dlList.children[1];await button("Edit").fire("click");
  row.descendants().find(e=>e.tag==="textarea").value=lines[5];await button("Cancel").fire("click");
  const history=JSON.parse(s.storage.get("dlHistoryV2"));
  assert.equal(history[0].favorite,true);assert.equal(history[0].id,"old");assert.equal(history[2].text,lines[4]);
  assert.equal(s.eval("allDls[1]"),lines[4]);
});
test("regeneration uses original source, replaces only target, preserves old history and failures",async()=>{
  const s=setup();s.nodes.contentInput.value=source;await s.eval("generateDls()");
  s.nodes.contentInput.value="Changed content must not be used.";
  await s.eval("regenerateDl(1,{textContent:''})");
  assert.deepEqual(arr(s.eval("allDls")),[lines[0],lines[3],lines[2]]);
  assert.equal(s.requests.at(-1).content,source);assert.equal(s.requests.at(-1).count,1);
  assert.equal(s.requests.at(-1).replace,lines[1]);
  let history=JSON.parse(s.storage.get("dlHistoryV2"));
  assert.equal(history[2].text,lines[1]);assert.equal(history.at(-1).text,lines[3]);
  assert.equal(JSON.parse(s.storage.get("dlStatsV2")).total,46);
  s.mode("error");await s.eval("regenerateDl(0,{textContent:''})");
  assert.deepEqual(arr(s.eval("allDls")),[lines[0],lines[3],lines[2]]);
  assert.equal(s.nodes.statusMsg.textContent,"Provider unavailable.");
  s.mode("quota");await s.eval("regenerateDl(0,{textContent:''})");
  const before=s.requests.length;await s.eval("regenerateDl(0,{textContent:''})");
  assert.equal(s.requests.length,before);assert.match(s.nodes.statusMsg.textContent,/Free API limit reached.*seconds/);
});

test("website throttle is never shown as a free API quota error",async()=>{
  const s=setup();s.nodes.contentInput.value=source;
  s.mode("throttle");await s.eval("generateDls()");
  assert.equal(s.nodes.statusMsg.textContent,"The website is temporarily slowing requests.");
  const before=s.requests.length;await s.eval("generateDls()");
  assert.equal(s.requests.length,before);assert.match(s.nodes.statusMsg.textContent,/Please wait/);
  assert.doesNotMatch(s.nodes.statusMsg.textContent,/Free API limit reached/);
  s.eval("retryUntil=0");s.mode("normal");await s.eval("generateDls()");
  assert.equal(s.nodes.statusMsg.textContent,"Done.");
});

test("model selector sends Auto, Gemini, OpenRouter modes for generation and regeneration",async()=>{
  const s=setup();s.nodes.contentInput.value=source;
  assert.equal(s.nodes.modelMode.value,"auto");await s.eval("generateDls()");
  assert.equal(s.requests.at(-1).mode,"auto");
  s.nodes.modelMode.value="gemini";await s.eval("generateDls()");
  assert.equal(s.requests.at(-1).mode,"gemini");
  s.nodes.modelMode.value="openrouter";await s.eval("regenerateDl(1,{textContent:''})");
  assert.equal(s.requests.at(-1).mode,"openrouter");
  assert.equal(s.nodes.modelMode.disabled,false);
});
test("quota cooldown is isolated by model choice; site throttle remains global",async()=>{
  const s=setup();s.nodes.contentInput.value=source;s.nodes.modelMode.value="openrouter";
  s.mode("quota");await s.eval("generateDls()");
  const before=s.requests.length;await s.eval("generateDls()");assert.equal(s.requests.length,before);
  s.nodes.modelMode.value="gemini";s.mode("normal");await s.eval("generateDls()");assert.equal(s.requests.at(-1).mode,"gemini");
  s.mode("throttle");await s.eval("generateDls()");const n=s.requests.length;
  s.nodes.modelMode.value="auto";await s.eval("generateDls()");assert.equal(s.requests.length,n);
});
