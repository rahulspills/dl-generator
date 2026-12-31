// Dependency-free DOM interaction harness; run with node --test.
// Real browser layout is not simulated here.
const {test}=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const vm=require("node:vm");
const source="Our team provides community education, practical workshops, accessible training, local guidance and public outreach.";
const lines=[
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
function setup(outputMode="normal",savedReview=null,extraStorage={}){
  const nodes={};
  const html=fs.readFileSync(require.resolve("../index.html"),"utf8");
  for(const m of html.matchAll(/id="([^"]+)"/g))nodes[m[1]]=new Element();
  const storage=new Map([["dlHistoryV2",JSON.stringify([{id:"old",text:lines[6],chars:lines[6].length,createdAt:"2026-12-01T10:00:00Z",favorite:true}])],["dlStatsV2",JSON.stringify({total:42})],["dlThemePreset","dark"],["dlOutputMode",outputMode]]);
  if(savedReview) storage.set("dlDailySelectionV1",savedReview);
  for(const [k,v] of Object.entries(extraStorage))storage.set(k,v);
  const document={body:new Element(),getElementById:id=>nodes[id]||null,querySelectorAll:()=>[],createElement:t=>new Element(t),createTextNode:t=>Object.assign(new Element("text"),{textContent:t}),createDocumentFragment:()=>new Element("fragment"),addEventListener(){}};
  const requests=[];let mode="normal";let sourceReview=null;let apiUsage=null;let clipboard="";const clipboardWrites=[];
  const context=vm.createContext({document,navigator:{clipboard:{writeText:async text=>{clipboard=text;clipboardWrites.push({text,at:Date.now()});}}},window:{isSecureContext:true},localStorage:{getItem:k=>storage.get(k),setItem:(k,v)=>storage.set(k,v)},setInterval:()=>0,clearInterval(){},setTimeout,clearTimeout,AbortController,Intl,Date,Math,console,JSON,fetch:async(url,opts)=>{
    const payload=JSON.parse(opts.body);requests.push(payload);
    return mode==="error"?Response.json({error:"Provider unavailable.",apiUsage},{status:503}):mode==="quota"?Response.json({error:"Free API limit reached. Please try again later.",code:"provider_quota"},{status:429,headers:{"Retry-After":"60"}}):mode==="provider_throttle"?Response.json({error:"Cloudflare is temporarily paused by this website\'s request protection.",code:"provider_throttle"},{status:429,headers:{"Retry-After":"30"}}):mode==="throttle"?Response.json({error:"The website is temporarily slowing requests.",code:"site_throttle"},{status:429,headers:{"Retry-After":"5"}}):Response.json({sourceReview,apiUsage,dls:payload.replace?[lines[3]]:lines.filter(line=>!payload.previous?.includes(line)).slice(0,mode==="partial"?1:payload.count)});
  }});
  // Reuse the same conversion and split functions as the browser, without mounting the independent studio.
  Object.assign(context,require("../dl-writing-rules.js"));
  context.convertTitleCase=require("../title-case.js").convertTitleCase;
  Object.assign(context,require("../case-reminders.js"));
  Object.assign(context,require("../smart-split.js"));
  context.DLUsageTracker=require("../usage-tracker.js");
  vm.runInContext(fs.readFileSync(require.resolve("../app.js"),"utf8"),context);
  return {nodes,document,requests,storage,context,clipboard:()=>clipboard,clipboardWrites,mode:m=>mode=m,sourceReview:v=>sourceReview=v,apiUsage:v=>apiUsage=v,eval:code=>vm.runInContext(code,context)};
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

test("model selector sends Auto, Gemini, Groq modes for generation and regeneration",async()=>{
  const s=setup();s.nodes.contentInput.value=source;
  assert.equal(s.nodes.modelMode.value,"auto");await s.eval("generateDls()");
  assert.equal(s.requests.at(-1).mode,"auto");
  s.nodes.modelMode.value="gemini";await s.eval("generateDls()");
  assert.equal(s.requests.at(-1).mode,"gemini");
  s.nodes.modelMode.value="groq";await s.eval("regenerateDl(1,{textContent:''})");
  assert.equal(s.requests.at(-1).mode,"groq");
  assert.equal(s.nodes.modelMode.disabled,false);
});
test("quota cooldown is isolated by model choice; site throttle remains global",async()=>{
  const s=setup();s.nodes.contentInput.value=source;s.nodes.modelMode.value="groq";
  s.mode("quota");await s.eval("generateDls()");
  const before=s.requests.length;await s.eval("generateDls()");assert.equal(s.requests.length,before);
  s.nodes.modelMode.value="gemini";s.mode("normal");await s.eval("generateDls()");assert.equal(s.requests.at(-1).mode,"gemini");
  s.mode("throttle");await s.eval("generateDls()");const n=s.requests.length;
  s.nodes.modelMode.value="auto";await s.eval("generateDls()");assert.equal(s.requests.length,n);
});

test("SmartSplit shows original, title case, split and independently copied boxes without calls",async()=>{
  const s=setup("smart");s.nodes.contentInput.value=source;
  assert.equal(s.nodes.outputMode.value,"smart");
  await s.eval("generateDls()");
  assert.equal(s.requests[0].smartSplit,true);
  const row=()=>s.nodes.dlList.children[0];
  const find=(r,aria)=>r.descendants().find(e=>e.attrs["aria-label"]===aria);
  assert.ok(row().descendants().some(e=>e.textContent===lines[0]));
  assert.ok(row().descendants().some(e=>e.textContent==="We Provide Accessible Training For Members Of Our Community Today"));
  await find(row(),"Copy box 1 of DL 1").fire("click");
  assert.equal(s.clipboard(),"We Provide Accessible Training");
  assert.ok(find(row(),"Copy box 1 of DL 1").classList.contains("split-copied"));
  await find(row(),"Copy box 2 of DL 1").fire("click");
  assert.equal(s.clipboard(),"For Members Of Our Community Today");
  assert.equal(find(row(),"Copy original DL 1"),undefined);
  assert.equal(find(row(),"Copy title case DL 1"),undefined);
  s.eval('allDls[1]="Our team delivers practical workshops for local community groups"; renderResults();');
  const badRow=s.nodes.dlList.children[1];
  assert.ok(badRow.descendants().some(e=>/No whole-word split/.test(e.textContent)));
  assert.equal(find(badRow,"Copy box 1 of DL 2"),undefined);
  s.eval("allDls[1]="+JSON.stringify(lines[1])+";renderResults();");
  s.nodes.outputMode.value="normal";await s.nodes.outputMode.fire("change");
  assert.equal(s.storage.get("dlOutputMode"),"normal");
  assert.ok(row().descendants().some(e=>e.attrs["aria-label"]==="Copy original DL 1"&&e.classList.contains("copy-icon")));
  s.nodes.outputMode.value="smart";await s.nodes.outputMode.fire("change");
  assert.ok(find(row(),"Copy box 1 of DL 1").classList.contains("split-copied"));
  assert.equal(s.requests.length,1);
  assert.deepEqual(arr(s.eval("allDls")),lines.slice(0,3));
});
test("SmartSplit resets copy state when editing or retrying and keeps valid results",async()=>{
  const s=setup("smart");s.nodes.contentInput.value=source;await s.eval("generateDls()");
  const row=()=>s.nodes.dlList.children[0];
  const copy=()=>row().descendants().find(e=>e.attrs["aria-label"]==="Copy box 1 of DL 1");
  await copy().fire("click");
  await row().descendants().find(e=>e.classList.contains("edit-action")).fire("click");
  row().descendants().find(e=>e.tag==="textarea").value=lines[4];
  await row().descendants().find(e=>e.textContent==="Save").fire("click");
  assert.equal(s.eval("allDls[0]"),lines[4]);
  assert.ok(!copy().classList.contains("split-copied"));
  assert.equal(s.requests.length,1);
  await copy().fire("click");
  await s.eval("regenerateDl(0,{textContent:''})");
  assert.equal(s.eval("allDls[0]"),lines[3]);
  assert.ok(!copy().classList.contains("split-copied"));
  assert.equal(s.requests.length,2);
  assert.equal(s.requests[1].smartSplit,true);
  assert.equal(s.eval("allDls[1]"),lines[1]);
});

test("adjust split cycles valid choices, resets copied status and uses no API",async()=>{
  const s=setup("smart");s.nodes.contentInput.value=source;await s.eval("generateDls()");
  s.eval('allDls[0]="We offer local support and care to our community members today"; renderResults();');
  const row=()=>s.nodes.dlList.children[0];
  const copy=(n)=>row().descendants().find(e=>e.attrs["aria-label"]==="Copy box "+n+" of DL 1");
  const adjust=()=>row().descendants().find(e=>e.textContent.startsWith("Adjust split"));
  assert.equal(adjust().textContent,"Adjust split (1/3)");
  await copy(1).fire("click"); const original=s.clipboard();
  await adjust().fire("click");
  assert.equal(adjust().textContent,"Adjust split (2/3)");
  assert.ok(!copy(1).classList.contains("split-copied"));
  await copy(1).fire("click"); assert.notEqual(s.clipboard(),original);
  const first=s.clipboard(); await copy(2).fire("click");
  assert.equal(first+" "+s.clipboard(),"We Offer Local Support And Care To Our Community Members Today");
  assert.ok(first.length<=35&&s.clipboard().length<=35);
  assert.equal(s.requests.length,1);
});

test("SmartSplit renders counts 1–10 and repeated generations with no extra client requests",async()=>{
  const s=setup("smart");s.nodes.contentInput.value=source;
  for(let count=1;count<=10;count++){
    s.eval("selectedCount="+count);
    await s.eval("generateDls()");
    assert.equal(s.eval("allDls.length"),count);
    assert.equal(s.nodes.dlList.children.length,count);
    for(const row of s.nodes.dlList.children) {
      assert.ok(row.descendants().some(e=>e.className==="dl-text"));
      // either validated split data or an informative warning, never a misleading result
      const valid=row.descendants().some(e=>e.classList.contains("split-boxes"));
      const warning=row.descendants().some(e=>e.className==="split-warning");
      assert.notEqual(valid,warning);
      for(const v of row.descendants().filter(e=>e.className==="split-value"))
        assert.ok(v.textContent.length>=20&&v.textContent.length<=35);
    }
  }
  assert.equal(s.requests.length,10);
});

test("selection is absent in both output modes and legacy selections are left untouched",async()=>{
  const legacy=JSON.stringify({date:"2026-12-27",items:{example:{id:"old",text:lines[6]}}});
  const s=setup("smart",legacy);s.nodes.contentInput.value=source;
  await s.eval("generateDls()");
  const assertNoSelection=()=>assert.ok(!s.nodes.dlList.descendants().some(e=>/Select best|Undo selection|Selected ✓/.test(e.attrs["aria-label"]||e.textContent)));
  assertNoSelection();
  assert.ok(s.nodes.dlList.descendants().some(e=>e.textContent==="Suggested"));
  assert.ok(s.nodes.dlList.descendants().some(e=>e.attrs["aria-label"]==="Copy box 1 of DL 1"));
  s.nodes.outputMode.value="normal";await s.nodes.outputMode.fire("change");
  assertNoSelection();
  assert.ok(s.nodes.dlList.descendants().some(e=>e.attrs["aria-label"]==="Copy original DL 1"));
  assert.equal(s.storage.get("dlDailySelectionV1"),legacy);
  assert.equal(s.requests.length,1);
});

test("Retry replaces the selected batch with new candidates, clears failed output but preserves history",async()=>{
  const s=setup("smart");s.nodes.contentInput.value=source;await s.eval("generateDls()");
  assert.equal(s.requests[0].count,3);
  await s.nodes.retryBatchBtn.fire("click");
  assert.equal(s.requests[1].count,3);
  assert.deepEqual(s.requests[1].previous,lines.slice(0,3));
  assert.deepEqual(arr(s.eval("allDls")),lines.slice(3,6));
  assert.equal(s.nodes.dlList.children.length,3);
  const history=s.storage.get("dlHistoryV2");
  s.mode("error");
  await s.nodes.retryBatchBtn.fire("click");
  assert.deepEqual(arr(s.eval("allDls")),[]);
  assert.equal(s.nodes.dlList.children.length,0);assert.equal(s.nodes.copyAllBtn.disabled,true);
  assert.match(s.nodes.emptyState.textContent,/No new DLs generated.*Provider unavailable/s);
  assert.equal(s.storage.get("dlHistoryV2"),history);
  s.mode("normal");s.nodes.contentInput.value=source+" Changed.";
  await s.nodes.contentInput.fire("input");
  assert.equal(s.nodes.retryBatchBtn.disabled,true);
  await s.nodes.retryBatchBtn.fire("click");assert.equal(s.requests.length,3);
  await s.eval("generateDls()");
  assert.equal(s.requests.length,4);
  assert.deepEqual(s.requests[3].previous,[]);
  assert.deepEqual(arr(s.eval("allDls")),lines.slice(0,3));
});
test("edit and regeneration remain available without selection and retain legacy data",async()=>{
  const legacy=JSON.stringify({date:"2026-12-27",items:{example:{id:"old",text:lines[6]}}});
  const s=setup("smart",legacy);s.nodes.contentInput.value=source;await s.eval("generateDls()");
  const row=()=>s.nodes.dlList.children[0];
  await row().descendants().find(e=>e.classList.contains("edit-action")).fire("click");
  row().descendants().find(e=>e.tag==="textarea").value=lines[4];
  await row().descendants().find(e=>e.textContent==="Save").fire("click");
  assert.equal(s.eval("allDls[0]"),lines[4]);
  await s.eval("regenerateDl(0,{textContent:''})");
  assert.equal(s.eval("allDls[0]"),lines[3]);
  assert.equal(s.storage.get("dlDailySelectionV1"),legacy);
  assert.equal(s.requests.length,2);
});

test("140-content workday simulation retains all 420 candidates without selection",async()=>{
  const s=setup("smart");
  for(let i=0;i<140;i++){
    s.nodes.contentInput.value=source+" Content "+i;
    await s.eval("generateDls()");
    const row=s.nodes.dlList.children[0];
    assert.ok(row.descendants().some(e=>e.attrs["aria-label"]==="Copy box 1 of DL 1"));
  }
  assert.equal(s.requests.length,140);
  assert.equal(JSON.parse(s.storage.get("dlHistoryV2")).length,421);
  assert.equal(s.storage.has("dlDailySelectionV1"),false);
  assert.equal(s.nodes.historyList.children.length,51);
  const load=s.nodes.historyList.children.at(-1);
  assert.match(load.textContent,/Show older/);
  await load.fire("click");
  assert.equal(s.nodes.historyList.children.length,101);
});

test("icon-only copy follows adjusted split and keeps feedback synchronized",async()=>{
  const s=setup("smart");s.nodes.contentInput.value=source;await s.eval("generateDls()");
  s.eval('allDls[0]="We offer local support and care to our community members today"; renderResults();');
  const row=()=>s.nodes.dlList.children[0];
  const main=(n)=>row().descendants().find(e=>e.attrs["aria-label"]==="Copy box "+n+" of DL 1");
  assert.match(main(1).html,/<svg/);
  await main(1).fire("click");
  assert.ok(main(1).classList.contains("split-copied"));
  const first=s.clipboard();
  await row().descendants().find(e=>e.textContent.startsWith("Adjust split")).fire("click");
  assert.ok(!main(1).classList.contains("split-copied"));
  await main(1).fire("click");assert.notEqual(s.clipboard(),first);
  const revisedFirst=s.clipboard();
  await main(2).fire("click");assert.equal(revisedFirst+" "+s.clipboard(),"We Offer Local Support And Care To Our Community Members Today");
  assert.equal(s.requests.length,1);
});
test("removed cards are absent from Work Hub and history is accessible through a separate dialog",async()=>{
  const html=fs.readFileSync(require.resolve("../index.html"),"utf8");
  const hub=html.slice(html.indexOf('<aside class="panel tools-column'),html.indexOf('</aside>'));
  for(const id of ["reviewCount","hubToday","sessionRate","sessionElapsed","currentSelection","historyList"]) assert.ok(!hub.includes('id="'+id+'"'));
  assert.ok(hub.includes('https://www.bored.com/'));
  const s=setup("smart");
  s.nodes.historyDialog.showModal=function(){this.open=true;};
  s.nodes.historyDialog.close=function(){this.open=false;};
  await s.nodes.historyOpen.fire("click");assert.equal(s.nodes.historyDialog.open,true);
  assert.equal(s.nodes.historyList.children.length,1);
  await s.nodes.historyClose.fire("click");assert.equal(s.nodes.historyDialog.open,false);
  assert.equal(s.requests.length,0);
});
test("history search and favorites remain available without Selected today",async()=>{
  const s=setup("smart");s.nodes.contentInput.value=source;await s.eval("generateDls()");
  const html=fs.readFileSync(require.resolve("../index.html"),"utf8");
  assert.doesNotMatch(html,/<option value="selected">|Copy selected boxes/);
  s.nodes.historyFilterBtn.value="favorites";await s.nodes.historyFilterBtn.fire("change");
  assert.equal(s.nodes.historyList.children.length,1);
  assert.ok(s.nodes.historyList.descendants().some(e=>e.textContent===lines[6]));
  s.nodes.historyFilterBtn.value="all";await s.nodes.historyFilterBtn.fire("change");
  assert.ok(s.nodes.historyList.descendants().some(e=>e.textContent===lines[0]));
  s.nodes.historySearch.value="unmatching phrase";await s.nodes.historySearch.fire("input");
  assert.equal(s.nodes.historyList.children[0].textContent,"No matching DLs.");
  s.nodes.historySearch.value="";await s.nodes.historySearch.fire("input");
  assert.equal(s.nodes.historyList.children.length,4);
  assert.equal(s.requests.length,1);
});

test("shortcuts create, retry and reset; removed More shortcut is not intercepted",async()=>{
  const s=setup("smart");s.nodes.infoModal.hidden=true;s.nodes.contentInput.value=source;
  let prevented=0;
  const key=(key,props={})=>s.eval("handleWorkbenchShortcut")({key,preventDefault(){prevented++},...props});
  await key("Enter",{ctrlKey:true});assert.equal(s.requests.length,1);
  await key("r",{altKey:true});assert.equal(s.requests.length,2);
  const n=prevented;
  await key("1",{altKey:true});await key("2",{altKey:true});await key("m",{altKey:true});
  assert.equal(prevented,n);assert.equal(s.clipboardWrites.length,0);
  await key("n",{altKey:true});assert.equal(s.nodes.contentInput.value,"");
  assert.equal(s.requests.length,2);assert.equal(JSON.parse(s.storage.get("dlHistoryV2")).length,7);
});

test("Copy Both makes two spaced clipboard writes in reverse order so Box 1 is latest",async()=>{
  const s=setup("smart");s.nodes.contentInput.value=source;await s.eval("generateDls()");
  s.eval('allDls[0]="We offer local support and care to our community members today"; renderResults();');
  const row=()=>s.nodes.dlList.children[0];
  const both=()=>row().descendants().find(e=>e.attrs["aria-label"]==="Copy both split boxes of DL 1");
  const boxes=()=>row().descendants().filter(e=>e.className==="split-value").map(e=>e.textContent);
  assert.match(both().html,/<svg/);assert.ok(both().children.some(e=>e.textContent==="Copy Both"));
  const copying=both().fire("click");
  assert.equal(both().disabled,true);
  assert.equal(s.nodes.generateBtn.disabled,true);
  await copying;
  assert.equal(both().disabled,false);
  assert.deepEqual(s.clipboardWrites.map(w=>w.text),boxes().reverse());
  assert.ok(s.clipboardWrites[1].at-s.clipboardWrites[0].at>=400);
  assert.equal(s.clipboard(),boxes()[0]);
  assert.ok(both().classList.contains("split-copied"));
  const first=s.clipboard();
  await row().descendants().find(e=>e.textContent.startsWith("Adjust split")).fire("click");
  assert.ok(!both().classList.contains("split-copied"));
  await both().fire("click");
  assert.deepEqual(s.clipboardWrites.slice(-2).map(w=>w.text),boxes().reverse());
  assert.notEqual(s.clipboard(),first);
  s.eval('allDls[1]="Our team delivers practical workshops for local community groups"; renderResults();');
  assert.equal(s.nodes.dlList.children[1].descendants().find(e=>e.attrs["aria-label"]==="Copy both split boxes of DL 2"),undefined);
  await row().descendants().find(e=>e.attrs["aria-label"]==="Copy box 1 of DL 1").fire("click");
  assert.equal(s.clipboard(),boxes()[0]);assert.equal(s.requests.length,1);
});
test("Copy Both reports a partial clipboard failure without claiming success",async()=>{
  const s=setup("smart");s.nodes.contentInput.value=source;await s.eval("generateDls()");
  const both=s.nodes.dlList.children[0].descendants().find(e=>e.attrs["aria-label"]==="Copy both split boxes of DL 1");
  let writes=0;
  s.context.navigator.clipboard.writeText=async()=>{if(++writes===2)throw new Error("Clipboard denied");};
  await both.fire("click");
  assert.equal(writes,2);assert.ok(!both.classList.contains("split-copied"));assert.equal(both.disabled,false);
  assert.match(s.nodes.statusMsg.textContent,/Box 2 copied.*Box 1 automatically/);
  const feedback=s.nodes.dlList.children[0].descendants().find(e=>e.className==="card-copy-error");
  assert.equal(feedback.hidden,false);assert.match(feedback.textContent,/Box 2 copied/);
  assert.equal(s.nodes.generateBtn.disabled,false);assert.equal(s.requests.length,1);
});

test("Breakroom presets use the existing timer and completion invokes the muted breakroom hook",async()=>{
  const s=setup("smart"),calls=[];
  s.context.window.DLBreakroom={onTimerStart:()=>calls.push("start"),onTimerReset:()=>calls.push("reset"),onTimerEnd:()=>calls.push("end"),isMuted:()=>true};
  await s.nodes.breakStart130.fire("click");
  assert.equal(s.eval("timerRunning"),true);
  assert.equal(s.eval("timerTotalMs"),130000);
  assert.equal(s.nodes.breakStart180.disabled,true);
  s.eval("finishTimer()");
  assert.equal(s.eval("timerRunning"),false);
  assert.deepEqual(calls,["reset","start","end"]);
  await s.nodes.timerResetBtn.fire("click");
  await s.nodes.breakStart180.fire("click");
  assert.equal(s.eval("timerTotalMs"),180000);
  await s.nodes.timerResetBtn.fire("click");
  assert.equal(s.eval("timerRunning"),false);
  assert.equal(s.requests.length,0);
});

test("refined input supports optional header, paste, live counts and new content without extra requests",async()=>{
  const s=setup("smart");
  assert.equal(s.nodes.createBtnLabel.textContent,"Generate 3 DLs");
  s.eval("activatePresetCount(5)");
  assert.equal(s.nodes.createBtnLabel.textContent,"Generate 5 DLs");
  s.eval("activatePresetCount(3)");
  s.nodes.headerInput.value="Example";
  s.nodes.contentInput.value="Old website content";
  s.context.navigator.clipboard.readText=async()=>source;
  await s.nodes.pasteContentBtn.fire("click");
  assert.equal(s.nodes.contentInput.value,source);
  assert.equal(s.nodes.contentCharCount.textContent,source.length+" characters");
  assert.equal(s.requests.length,0);
  s.context.navigator.clipboard.readText=async()=>"";
  await s.nodes.pasteContentBtn.fire("click");
  assert.equal(s.nodes.contentInput.value,source);
  s.nodes.contentInput.value+="!";
  await s.nodes.contentInput.fire("input");
  assert.equal(s.nodes.contentCharCount.textContent,(source.length+1)+" characters");
  await s.eval("generateDls()");
  assert.equal(s.requests[0].header,"Example");
  assert.equal(s.requests[0].content,source+"!");
  assert.equal(s.nodes.createBtnLabel.textContent,"Generate 3 DLs");
  await s.nodes.clearBtn.fire("click");
  assert.equal(s.nodes.contentCharCount.textContent,"0 characters");
  assert.equal(s.nodes.clearHeaderBtn.disabled,true);
  assert.equal(s.nodes.headerInput.value,"");
  assert.equal(s.requests.length,1);
  s.context.navigator.clipboard.readText=async()=>{throw Error("Permission denied");};
  await s.nodes.pasteContentBtn.fire("click");
  assert.match(s.nodes.statusMsg.textContent,/Ctrl\+V/);
});

test("breakroom clock and Have fun are siblings of the independent activities scroller",()=>{
  const html=fs.readFileSync(require.resolve("../index.html"),"utf8");
  assert.match(html,/<div class="hub-scroll">[\s\S]*id="breakroomHome"[\s\S]*<\/section>\s*<\/div>\s*<\/div>\s*<div class="hub-footer">/);
  assert.match(html,/<div class="hub-footer">[\s\S]*id="clockTime"[\s\S]*href="https:\/\/www.bored.com\//);
  const css=fs.readFileSync(require.resolve("../breakroom.css"),"utf8");
  assert.match(css,/\.work-hub > \.hub-scroll\s*\{[^}]*flex:1 1 auto;[^}]*overflow-y:auto/);
  assert.match(css,/\.work-hub > \.hub-footer\s*\{[^}]*flex:0 0 auto/);
});

test("compact breakdown retains both previews, accurate box count and single-row actions",async()=>{
  const s=setup("smart");s.nodes.contentInput.value=source;
  await s.eval("generateDls()");
  assert.equal(s.nodes.resultCount.textContent,"3 DLs");
  s.eval('allDls[0]="We offer local support and care to our community members today"; renderResults();');
  const row=s.nodes.dlList.children[0];
  const find=cls=>row.descendants().find(e=>e.classList.contains(cls));
  assert.equal(find("split-original-head").textContent,"Before conversion");
  assert.equal(find("split-converted-head").textContent,"Title Case · Before split");
  const original=find("dl-text").textContent,converted=find("split-title").textContent;
  const parts=row.descendants().filter(e=>e.classList.contains("split-value")).map(e=>e.textContent);
  assert.equal(parts.join(" "),converted);
  assert.equal(original.length,converted.length);
  assert.ok(parts.every(p=>p.length>=20&&p.length<=35));
  assert.equal(find("split-final-actions"),undefined);
  const badge=find("split-original-head").children[0].children[0];
  assert.equal(badge.textContent,original.length+" chars");
  assert.match(badge.title,/excluding the separating space/);
  const actions=find("dl-actions");
  assert.deepEqual(actions.children.map(e=>e.textContent),["View Title Case","Adjust split (1/3)","Review"]);
  const rail=find("split-action-rail");
  assert.equal(rail.children.length,3);
  assert.ok(rail.children[0].classList.contains("copy-both"));
  assert.ok(rail.children[1].classList.contains("edit-action"));
  assert.ok(rail.children[2].classList.contains("retry-action"));
  assert.ok(rail.children.every(button=>/<svg/.test(button.html)));
  assert.match(rail.children[1].attrs["aria-label"],/Edit DL/);
  assert.match(rail.children[2].attrs["aria-label"],/Regenerate DL/);
  assert.equal(find("conversion-preview").hidden,true);
  assert.ok(!find("conversion-preview").descendants().includes(find("split-original-head")));
  assert.ok(!find("conversion-preview").descendants().includes(find("dl-text")));
  await actions.children[0].fire("click");assert.equal(find("conversion-preview").hidden,false);
  await actions.children[1].fire("click");
  assert.equal(s.requests.length,1);
  const revised=s.nodes.dlList.children[0];
  assert.equal(revised.descendants().find(e=>e.classList.contains("split-adjust")).textContent,"Adjust split (2/3)");
  assert.equal(revised.descendants().find(e=>e.classList.contains("conversion-preview")).hidden,false);
});

test("protection off retains manual case hints and unchanged clipboard writes",async()=>{
  const s=setup("smart");s.nodes.caseProtectionEnabled.checked=false;await s.nodes.caseProtectionEnabled.fire("change");s.nodes.contentInput.value="We provide iPhone support and AI training for businesses.";
  await s.eval("generateDls()");
  const original="We offer iPhone support and AI training for local businesses.";
  s.eval("allDls[0]="+JSON.stringify(original)+";renderResults();");
  const row=s.nodes.dlList.children[0];
  const find=cls=>row.descendants().find(e=>e.classList.contains(cls));
  const findAll=cls=>row.descendants().filter(e=>e.classList.contains(cls));
  const hints=findAll("case-reminder-mark");
  assert.deepEqual(hints.map(e=>e.textContent),["Iphone","Ai"]);
  assert.deepEqual(findAll("case-reminder-hints").map(e=>e.textContent),["Review: iPhone","Review: AI"]);
  assert.equal(find("dl-text").textContent,original);
  assert.equal(find("dl-text").hidden,false);
  assert.equal(find("conversion-preview").hidden,true);
  assert.ok(hints.every(e=>e.tag==="span"));
  const split=require("../smart-split.js").smartSplitOptions(require("../title-case.js").convertTitleCase(original),original,true)[0];
  const values=findAll("split-value").map(e=>e.children.length?e.children.map(n=>n.textContent).join(""):e.textContent);
  assert.deepEqual(values,[split.first,split.second]);
  assert.deepEqual(findAll("split-box-label").map(e=>e.children[0].textContent),values.map(v=>v.length+"/35"));
  await find("copy-both").fire("click");
  assert.deepEqual(s.clipboardWrites.map(w=>w.text),[split.second,split.first]);
  assert.equal(s.eval("allDls[0]"),original);
  assert.equal(s.requests.length,1);
});

test("verified casing is applied before splitting, preserves original and validates both clipboard writes",async()=>{
  const s=setup("smart");s.nodes.contentInput.value="We provide iPhone support and AI training for businesses.";
  await s.eval("generateDls()");
  const original="We offer iPhone support and AI training for local businesses.";
  s.eval("allDls[0]="+JSON.stringify(original)+";renderResults();");
  const row=s.nodes.dlList.children[0];
  const find=cls=>row.descendants().find(e=>e.classList.contains(cls));
  const findAll=cls=>row.descendants().filter(e=>e.classList.contains(cls));
  assert.deepEqual(findAll("case-protected-hints").map(e=>e.textContent),["Protected: iPhone","Protected: AI"]);
  assert.equal(findAll("case-reminder-mark").length,0);
  assert.equal(find("dl-text").textContent,original);
  assert.equal(find("dl-text").hidden,false);
  const values=findAll("split-value").map(e=>e.textContent);
  assert.equal(values.join(" "),find("split-title").textContent);
  assert.match(values.join(" "),/iPhone.*AI/);
  assert.ok(values.every(v=>v.length>=20&&v.length<=35));
  assert.ok(values.join(" ").length>=60&&values.join(" ").length<=65);
  await find("copy-both").fire("click");
  assert.deepEqual(s.clipboardWrites.map(w=>w.text),[values[1],values[0]]);
  assert.equal(s.eval("allDls[0]"),original);
  assert.equal(s.requests.length,1);
  s.nodes.caseProtectionEnabled.checked=false;
  await s.nodes.caseProtectionEnabled.fire("change");
  assert.equal(s.storage.get("dlVerifiedCaseV1"),"false");
  assert.ok(!s.nodes.dlList.children[0].descendants().find(e=>e.classList.contains("copy-both")).classList.contains("split-copied"));
});
test("SmartSplit capitalizes hyphen components in preview and clipboard without changing original",async()=>{
  const s=setup("smart");
  const original="We offer ready-made iPhone-ready cases for on-the-go customers.";
  s.nodes.contentInput.value=original;
  await s.eval("generateDls()");
  s.eval("allDls[0]="+JSON.stringify(original)+";renderResults();");
  const row=s.nodes.dlList.children[0];
  const find=cls=>row.descendants().find(e=>e.classList.contains(cls));
  const values=row.descendants().filter(e=>e.classList.contains("split-value")).map(e=>e.textContent);
  assert.equal(values.join(" "),"We Offer Ready-Made iPhone-Ready Cases For On-The-Go Customers.");
  assert.equal(find("split-title").textContent,values.join(" "));
  assert.ok(values.every(v=>v.length>=20&&v.length<=35));
  assert.equal(values.join(" ").length,original.length);
  await find("copy-both").fire("click");
  assert.deepEqual(s.clipboardWrites.map(w=>w.text),[values[1],values[0]]);
  assert.equal(find("dl-text").textContent,original);
  assert.equal(s.eval("allDls[0]"),original);
  assert.equal(s.requests.length,1);
});
test("personal case dictionary needs explicit input, persists, removes and leaves unknown cases review-only",async()=>{
  const s=setup("smart");s.nodes.contentInput.value="ShopClues offers customer support and services for local businesses.";
  await s.eval("generateDls()");
  const original="We offer ShopClues support and training for local businesses.";
  s.eval("allDls[0]="+JSON.stringify(original)+";renderResults();");
  const row=()=>s.nodes.dlList.children[0];
  const find=cls=>row().descendants().find(e=>e.classList.contains(cls));
  assert.equal(find("case-reminder-hints").textContent,"Review: ShopClues");
  s.nodes.caseSpellingInput.value="ShopClues";
  await s.nodes.caseSpellingAdd.fire("click");
  assert.equal(find("case-protected-hints").textContent,"Protected: ShopClues");
  assert.deepEqual(JSON.parse(s.storage.get("dlPersonalCaseV1")),["ShopClues"]);
  assert.equal(find("case-reminder-hints"),undefined);
  await s.nodes.caseSpellingList.children[0].fire("click");
  assert.deepEqual(JSON.parse(s.storage.get("dlPersonalCaseV1")),[]);
  assert.equal(find("case-reminder-hints").textContent,"Review: ShopClues");
  assert.equal(s.requests.length,1);
});

test("manual splitter preserves exact case, checks both limits and copies separately without API calls",async()=>{
  const s=setup("smart");
  const n=s.nodes;
  const result=n.manualSplitResult;
  const find=cls=>result.descendants().find(e=>e.classList.contains(cls));
  const findAll=cls=>result.descendants().filter(e=>e.classList.contains(cls));
  await n.toolsSplitTab.fire("click");
  assert.equal(n.toolsCasePanel.hidden,true);
  assert.equal(n.toolsSplitPanel.hidden,false);
  assert.equal(n.toolsSplitTab.attrs["aria-pressed"],"true");
  const original="We offer iPhone support and AI training for local businesses.";
  n.manualSplitInput.value=original;
  await n.manualSplitInput.fire("input");
  const parts=findAll("split-value").map(e=>e.textContent);
  assert.equal(parts.join(" "),original);
  assert.equal(n.manualSplitCount.textContent,original.length+" characters");
  assert.ok(parts.every(p=>p.length>=20&&p.length<=35));
  const both=find("copy-both");
  assert.ok(both.children.some(e=>e.textContent==="Copy Both"));
  await both.fire("click");
  assert.deepEqual(s.clipboardWrites.map(w=>w.text),[parts[1],parts[0]]);
  assert.equal(n.manualSplitStatus.dataset.status,"success");
  assert.equal(s.requests.length,0);
  const adjust=result.descendants().find(e=>e.textContent.startsWith("Adjust split"));
  await adjust.fire("click");
  assert.ok(!find("copy-both").classList.contains("split-copied"));
  n.manualSplitInput.value="Too short";
  await n.manualSplitInput.fire("input");
  assert.equal(find("copy-both"),undefined);
  assert.match(n.manualSplitStatus.textContent,/45–70/);
  n.manualSplitInput.value="A".repeat(61);
  await n.manualSplitInput.fire("input");
  assert.match(n.manualSplitStatus.textContent,/No valid whole-word split/);
  assert.equal(find("copy-both"),undefined);
  n.titleCaseInput.value=original;
  await n.sendToSplitter.fire("click");
  assert.equal(n.manualSplitInput.value,original);
  assert.ok(find("copy-both"));
  await n.manualSplitClear.fire("click");
  assert.equal(n.manualSplitCount.textContent,"0 characters");
  assert.equal(n.contentInput.value,"");
  assert.equal(s.requests.length,0);
});
test("paste failure leaves existing content unchanged; replacement never appends",async()=>{
  const s=setup("smart");s.nodes.contentInput.value="Existing text";
  s.context.navigator.clipboard.readText=async()=>{throw Error("Denied");};
  await s.nodes.pasteContentBtn.fire("click");
  assert.equal(s.nodes.contentInput.value,"Existing text");
  s.context.navigator.clipboard.readText=async()=>source;
  await s.nodes.pasteContentBtn.fire("click");
  assert.equal(s.nodes.contentInput.value,source);
  assert.equal(s.nodes.retryBatchBtn.disabled,true);
  assert.equal(s.requests.length,0);
});

test("partial retry keeps old valid candidates and only records newly generated ones",async()=>{
  const s=setup("smart");s.nodes.contentInput.value=source;
  await s.eval("generateDls()");
  s.mode("partial");
  await s.nodes.retryBatchBtn.fire("click");
  assert.deepEqual(arr(s.eval("allDls")),[lines[3],lines[0],lines[1]]);
  assert.equal(s.nodes.dlList.children.length,3);
  assert.equal(JSON.parse(s.storage.get("dlHistoryV2")).length,5);
  assert.match(s.nodes.statusMsg.textContent,/Kept 2 previous DLs/);
  assert.equal(s.nodes.dlList.descendants().filter(e=>e.textContent==="Retained · same source").length,2);
  assert.match(s.nodes.resultContext.textContent,/2 valid DLs retained/);
  assert.equal(s.requests.length,2);
});

test("expanded manual limits and compact copy action never change generated limits or clipboard text",async()=>{
  const s=setup("smart");const n=s.nodes;
  const result=n.manualSplitResult;
  for(const total of [44,45,59,60,65,66,69,70,71]){
    const a=Math.floor((total-1)/2); const text="A".repeat(a)+" "+"b".repeat(total-a-1);
    n.manualSplitInput.value=text;await n.manualSplitInput.fire("input");
    const boxes=result.descendants().find(e=>e.classList.contains("manual-split-boxes"));
    if(total<45||total>70){assert.equal(boxes,undefined);assert.match(n.manualSplitStatus.textContent,/45–70/);continue;}
    assert.equal(boxes.children.length,3);
    assert.ok(boxes.children[2].classList.contains("copy-both"));
    const values=boxes.children.slice(0,2).map(b=>b.descendants().find(e=>e.classList.contains("split-value")).textContent);
    assert.equal(values.join(" "),text);
    assert.ok(values.every(p=>p.length>=20&&p.length<=35));
    if(total===70){await boxes.children[2].fire("click");assert.deepEqual(s.clipboardWrites.map(w=>w.text),[values[1],values[0]]);}
  }
  n.contentInput.value=source;await s.eval("generateDls()");
  const row=s.nodes.dlList.children[0];
  const boxes=row.descendants().find(e=>e.classList.contains("split-boxes"));
  assert.ok(boxes.children[2].classList.contains("split-action-rail"));
  assert.ok(boxes.children[2].children[0].classList.contains("copy-both"));
  assert.equal(s.requests.length,1);
});

test("compact rail retry regenerates only its own DL and invalid splits retain recovery buttons",async()=>{
  const s=setup("smart");s.nodes.contentInput.value=source;await s.eval("generateDls()");
  const row=()=>s.nodes.dlList.children[0];
  const rail=row().descendants().find(e=>e.classList.contains("split-action-rail"));
  await rail.children[2].fire("click");
  assert.equal(s.requests.length,2);
  assert.equal(s.requests[1].count,1);
  assert.deepEqual(arr(s.eval("allDls")), [lines[3],lines[1],lines[2]]);
  s.eval('allDls[0]="We "+ "a".repeat(58); renderResults();');
  assert.equal(row().descendants().find(e=>e.classList.contains("split-action-rail")),undefined);
  assert.ok(row().descendants().find(e=>e.classList.contains("edit-action")));
  assert.ok(row().descendants().find(e=>e.classList.contains("retry-action")));
});

test("AI source review marks only website content, clears on edits and does not consume extra requests",async()=>{
  const s=setup("smart"),n=s.nodes;
  n.contentInput.value="We provide information about diabetes, insulin therapy, sexual health and animal hunting.";
  await n.contentInput.fire("input");
  assert.equal(n.sourceReview.children[0].textContent,"AI review on Generate");
  assert.equal(s.requests.length,0);
  s.sourceReview(["medical","treatment","sexual","hunting"]);
  await s.eval("generateDls()");
  assert.equal(n.sourceReview.children.length,4);
  assert.ok(n.sourceReview.children.every(e=>e.classList.contains("source-review-flag")&&/<svg/.test(e.html)));
  assert.equal(n.dlList.descendants().filter(e=>e.classList.contains("source-review-flag")||e.classList.contains("dl-sensitive-flag")).length,0);
  assert.equal(s.requests.length,1);
  n.headerInput.value="Changed header";await n.headerInput.fire("input");
  assert.equal(n.sourceReview.children[0].textContent,"AI review on Generate");
  s.sourceReview([]);await s.eval("generateDls()");
  assert.equal(n.sourceReview.children[0].textContent,"AI review: no categories detected");
  n.contentInput.value=source;await n.contentInput.fire("input");
  s.sourceReview(null);await s.eval("generateDls()");
  assert.equal(n.sourceReview.children[0].textContent,"AI review unavailable");
  await n.clearBtn.fire("click");assert.equal(n.sourceReview.hidden,true);
});
test("late classification for an older source cannot mark new content",async()=>{
  const s=setup(),n=s.nodes;
  n.contentInput.value=source;
  s.context.fetch=async()=>{n.contentInput.value="Different source content about fruit and apples.";await n.contentInput.fire("input");return Response.json({dls:lines.slice(0,3),sourceReview:["medical"]});};
  await s.eval("generateDls()");
  assert.equal(n.sourceReview.children[0].textContent,"AI review on Generate");
});
test("DL editing rejects repeated function words and comma before and",async()=>{
  const s=setup();s.nodes.contentInput.value=source;await s.eval("generateDls()");
  const row=s.nodes.dlList.children[0];
  await row.descendants().find(e=>e.classList.contains("edit-action")).fire("click");
  const editor=row.descendants().find(e=>e.tag==="textarea");
  editor.value="We offer fresh apples and mangoes and more fruits for customers.";
  await editor.fire("input");
  assert.match(row.descendants().find(e=>e.classList.contains("dl-edit-message")).textContent,/Avoid repeated words/);
  assert.equal(row.descendants().find(e=>e.textContent==="Save").disabled,true);
  editor.value="We supply a variety of fruits like apples, mangoes, and more.";
  await editor.fire("input");
  assert.match(row.descendants().find(e=>e.classList.contains("dl-edit-message")).textContent,/Remove the comma/);
  editor.value="We supply a variety of fruits like apples, mangoes and more.";
  await editor.fire("input");
  assert.equal(row.descendants().find(e=>e.textContent==="Save").disabled,false);
});

test("Theme Studio remembers favorite dark theme and preserves existing history",async()=>{
  const s=setup();
  s.eval('applyTheme("emerald")');
  assert.equal(s.document.body.dataset.theme,"emerald");
  await s.nodes.themeToggleBtn.fire("click");
  assert.equal(s.document.body.dataset.theme,"pastel");
  await s.nodes.themeToggleBtn.fire("click");
  assert.equal(s.document.body.dataset.theme,"emerald");
  assert.equal(s.storage.get("dlThemePreset"),"emerald");
  assert.equal(JSON.parse(s.storage.get("dlThemeStudioV1")).lastDark,"emerald");
  assert.equal(JSON.parse(s.storage.get("dlHistoryV2"))[0].id,"old");
  assert.equal(s.requests.length,0);
});
test("Theme Studio surface, accent, motion preferences save without AI requests",async()=>{
  const s=setup();
  s.nodes.themeSurface.value="solid";await s.nodes.themeSurface.fire("change");
  s.nodes.themeAccent.value="#123456";await s.nodes.themeAccent.fire("input");
  s.nodes.themeMotion.value="off";await s.nodes.themeMotion.fire("change");
  assert.equal(s.document.body.dataset.surface,"solid");
  assert.equal(s.document.body.dataset.customAccent,"true");
  assert.equal(s.document.body.dataset.motion,"off");
  assert.equal(s.eval('accentInk("#000000")'),"#ffffff");
  assert.equal(s.eval('accentInk("#ffffff")'),"#000000");
  assert.equal(JSON.parse(s.storage.get("dlThemeStudioV1")).accent,"#123456");
  await s.nodes.themeAccentReset.fire("click");
  assert.equal(s.document.body.dataset.customAccent,"false");
  assert.equal(s.nodes.themeAccent.value,"#f3a7b7");
  assert.equal(s.requests.length,0);
});
test("Motion follows generation busy state and animates new result cards",async()=>{
  const s=setup();s.nodes.contentInput.value=source;
  s.eval("setBusy(true)");
  assert.equal(s.nodes.generateBtn.attrs["aria-busy"],"true");
  assert.ok(s.document.body.classList.contains("generation-active"));
  s.eval("setBusy(false)");
  assert.equal(s.nodes.generateBtn.attrs["aria-busy"],"false");
  await s.eval("generateDls()");
  assert.ok(s.nodes.dlList.children[0].classList.contains("motion-enter"));
  assert.equal(s.document.body.classList.contains("generation-active"),false);
});

test("URL mode requires header, preserves manual draft, sends source link and shows extracted source",async()=>{
  const s=setup(),n=s.nodes;s.context.URL=URL;
  n.contentInput.value=source;
  await n.linkContentMode.fire("click");
  assert.equal(n.contentInput.hidden,true);assert.equal(n.websiteUrl.disabled,false);
  n.websiteUrl.value="https://example.com/services#details";
  await s.eval("generateDls()");assert.equal(s.requests.length,0);assert.match(n.statusMsg.textContent,/header/i);
  n.headerInput.value="Services";await n.headerInput.fire("input");
  const requests=[];
  s.context.fetch=async(_url,opts)=>{requests.push(JSON.parse(opts.body));return Response.json({dls:lines.slice(0,3),sourceReview:["medical"],urlSource:{text:source,title:"Service page"}});};
  await s.eval("generateDls()");
  assert.equal(requests[0].url,n.websiteUrl.value);assert.equal(requests[0].content,"");
  assert.equal(n.urlExtractPreview.hidden,false);assert.equal(n.urlExtractText.textContent,source);
  assert.match(n.sourceReview.children[0].className,/medical/);
  await n.manualContentMode.fire("click");
  assert.equal(n.contentInput.value,source);assert.equal(n.contentInput.hidden,false);assert.equal(n.urlExtractPreview.hidden,true);
  assert.equal(n.sourceReview.children[0].textContent,"AI review on Generate");
});

test("intelligent paste detects a standalone URL and switches back for text",async()=>{
  const s=setup("smart");s.context.URL=URL;
  s.nodes.contentInput.value="Existing manual draft";
  s.context.navigator.clipboard.readText=async()=>"https://example.com/products#items";
  await s.nodes.pasteContentBtn.fire("click");
  assert.equal(s.eval("inputMode"),"url");assert.equal(s.nodes.websiteUrl.value,"https://example.com/products#items");
  assert.equal(s.nodes.contentInput.value,"Existing manual draft");
  assert.equal(s.nodes.headerSummaryText.textContent,"Header (required)");
  s.context.navigator.clipboard.readText=async()=>source;
  await s.nodes.pasteContentBtn.fire("click");
  assert.equal(s.eval("inputMode"),"manual");assert.equal(s.nodes.contentInput.value,source);assert.equal(s.requests.length,0);
});
test("retry fills only missing candidates after a partial generation",async()=>{
  const s=setup("smart");s.nodes.contentInput.value=source;s.mode("partial");
  await s.eval("generateDls()");assert.equal(arr(s.eval("allDls")).length,1);
  s.mode("normal");await s.eval("generateDls({retry:true})");
  assert.equal(s.requests.at(-1).count,2);assert.equal(arr(s.eval("allDls")).length,3);
  assert.ok(arr(s.eval("allDls")).includes(lines[0]));
});
test("manual Cloudflare selector sends the explicit provider",async()=>{
  const s=setup();s.nodes.contentInput.value=source;s.nodes.modelMode.value="cloudflare";await s.eval("generateDls()");
  assert.equal(s.requests[0].mode,"cloudflare");
});

test("Cloudflare local throttle is provider-specific and never says API quota exhausted",async()=>{
  const s=setup();s.nodes.contentInput.value=source;s.nodes.modelMode.value="cloudflare";
  s.mode("provider_throttle");await s.eval("generateDls()");
  const before=s.requests.length;await s.eval("generateDls()");
  assert.equal(s.requests.length,before);assert.match(s.nodes.statusMsg.textContent,/Website request protection/);
  assert.doesNotMatch(s.nodes.statusMsg.textContent,/Free API limit/);
  s.nodes.modelMode.value="groq";s.mode("success");await s.eval("generateDls()");
  assert.equal(s.requests.length,before+1);assert.equal(s.requests.at(-1).mode,"groq");
});

test("usage tracker records success and failure once without extra fetches or changing history",async()=>{
  const s=setup();s.nodes.contentInput.value=source;
  const make=(id,provider,outcome,tokens)=>({version:1,id,attempts:[{provider,at:Date.now(),retry:false,outcome,inputTokens:tokens,outputTokens:tokens===null?null:10,totalTokens:tokens===null?null:tokens+10}]});
  s.apiUsage(make("one","gemini","success",200));await s.eval("generateDls()");
  s.apiUsage(make("two","groq","error",null));s.mode("error");await s.eval("generateDls()");
  s.eval("recordApiUsage({version:1,id:'one',attempts:[{provider:'gemini',at:Date.now(),outcome:'success',inputTokens:200}]})");
  const date=s.eval("usageEngine.day()");
  const data=JSON.parse(s.storage.get("dlApiUsageV1"))[date].providers;
  assert.equal(data.gemini.requests,1);assert.equal(data.gemini.input,200);
  assert.equal(data.groq.requests,1);assert.equal(data.groq.inputKnown,0);assert.equal(data.groq.errors,1);
  assert.equal(s.nodes.apiUsageSummary.textContent,"2 calls today");
  assert.ok(s.nodes.apiUsageGrid.descendants().some(x=>x.textContent==="—"));
  assert.equal(s.requests.length,2);
  assert.ok(JSON.parse(s.storage.get("dlHistoryV2")).some(x=>x.id==="old"));
});

test("Workbench 3 global toolbar opens independent Settings and Usage, with clean Breakroom",async()=>{
  const s=setup(),n=s.nodes;
  for(const id of ["settingsDialog","apiUsageDialog","titleCaseDialog"]){
    n[id].showModal=function(){this.open=true;};
    n[id].close=function(){this.open=false;};
  }
  const html=fs.readFileSync(require.resolve("../index.html"),"utf8");
  const toolbar=html.slice(html.indexOf('class="workspace-toolbar"'),html.indexOf('</header>'));
  assert.ok(toolbar.includes('id="focusBtn"'));
  const sidebar=html.slice(html.indexOf('id="adaptiveSidebar"'),html.indexOf("</nav>"));
  for(const id of ["titleCaseOpen","apiUsageOpen","historyOpen","themePanelToggle","copilotOpen","commandOpen","hubToggle"])assert.ok(sidebar.includes('id="'+id+'"'));
  const hub=html.slice(html.indexOf('<aside class="panel tools-column'),html.indexOf('</aside>'));
  for(const id of ["themePanel","apiUsageGrid","hubSession","caseProtectionEnabled","historyOpen"])assert.ok(!hub.includes('id="'+id+'"'));
  assert.ok(hub.includes("https://www.bored.com/"));
  await n.themePanelToggle.fire("click");assert.equal(n.settingsDialog.open,true);assert.equal(n.settingsAppearance.hidden,false);
  await n.settingsTabWriting.fire("click");assert.equal(n.settingsAppearance.hidden,true);assert.equal(n.settingsWriting.hidden,false);
  await s.eval('handleWorkbenchShortcut({key:"Enter",ctrlKey:true,preventDefault(){throw Error("shortcut triggered inside dialog")}})');
  await n.settingsClose.fire("click");assert.equal(n.settingsDialog.open,false);
  await n.apiUsageOpen.fire("click");assert.equal(n.apiUsageDialog.open,true);assert.equal(n.settingsDialog.open,false);
  assert.equal(n.apiUsageGrid.children.length,4);await n.apiUsageClose.fire("click");
  n.titleCaseDialog.open=true;await n.toolsDictionary.fire("click");assert.equal(n.titleCaseDialog.open,false);assert.equal(n.settingsDialog.open,true);assert.equal(n.settingsWriting.hidden,false);
  assert.equal(s.requests.length,0);
});
test("generation defaults and timer preference persist without changing existing storage or requesting AI",async()=>{
  const s=setup("smart"),n=s.nodes;
  n.defaultDlCount.value="7";await n.defaultDlCount.fire("change");
  assert.equal(n.createBtnLabel.textContent,"Generate 7 DLs");assert.equal(s.eval("selectedCount"),7);
  n.defaultModelMode.value="cloudflare";await n.defaultModelMode.fire("change");assert.equal(n.modelMode.value,"cloudflare");
  n.defaultOutputMode.value="normal";await n.defaultOutputMode.fire("change");assert.equal(n.outputMode.value,"normal");
  n.defaultBreakDuration.value="180";await n.defaultBreakDuration.fire("change");
  const prefs=s.storage.get("dlWorkbenchDefaultsV1");
  assert.deepEqual(JSON.parse(prefs),{count:7,model:"cloudflare",duration:180});
  const next=setup("normal",null,{"dlWorkbenchDefaultsV1":prefs});
  assert.equal(next.eval("selectedCount"),7);assert.equal(next.nodes.modelMode.value,"cloudflare");
  assert.equal(next.nodes.timerDisplay.textContent,"00:03:00");
  assert.equal(JSON.parse(next.storage.get("dlHistoryV2"))[0].id,"old");assert.equal(next.requests.length,0);assert.equal(s.requests.length,0);
});

test("toolbar and source switch are outside independently scrolling work areas",()=>{
  const html=fs.readFileSync(require.resolve("../index.html"),"utf8");
  const css=fs.readFileSync(require.resolve("../style.css"),"utf8");
  const breakroom=fs.readFileSync(require.resolve("../breakroom.css"),"utf8");
  assert.match(html,/<main class="workspace-shell">\s*<nav id="adaptiveSidebar"[\s\S]*?<\/nav>\s*<header class="workspace-toolbar"/);
  assert.match(html,/<\/header>\s*<div class="workbench">/);
  assert.ok(html.indexOf('class="source-mode segmented"')<html.indexOf('id="generatorForm"'));
  assert.match(css,/\.workspace-shell > \.workspace-toolbar\{[^}]*flex:0 0 auto/);
  assert.match(css,/\.workspace-shell > \.workbench\{height:auto;grid-template-rows:minmax\(0,1fr\)/);
  assert.doesNotMatch(breakroom,/\.workbench\s*\{/);
});
test("repeated mode changes keep the header visible, drafts and generator scroll",async()=>{
  const s=setup("smart"),n=s.nodes;
  n.headerInput.value="Example header";
  n.contentInput.value="Manual content draft";n.websiteUrl.value="https://example.test/page";
  for(let i=0;i<10;i++){
    n.generatorForm.scrollTop=100;
    await n.linkContentMode.fire("click");assert.equal(n.headerSummaryText.textContent,"Header (required)");assert.equal(n.generatorForm.scrollTop,0);
    assert.equal(n.contentInput.hidden,true);assert.equal(n.urlSourceField.hidden,false);
    n.generatorForm.scrollTop=90;
    await n.manualContentMode.fire("click");assert.equal(n.headerSummaryText.textContent,"Header (optional)");assert.equal(n.generatorForm.scrollTop,0);
    assert.equal(n.contentInput.hidden,false);assert.equal(n.urlSourceField.hidden,true);
  }
  await n.linkContentMode.fire("click");await n.manualContentMode.fire("click");assert.equal(n.headerSummaryText.textContent,"Header (optional)");
  assert.equal(n.headerInput.value,"Example header");assert.equal(n.contentInput.value,"Manual content draft");assert.equal(n.websiteUrl.value,"https://example.test/page");
  assert.equal(s.requests.length,0);
});

test("Pearl Light replaces Pastel without changing the saved theme identifier",async()=>{
  const s=setup();
  s.eval('applyTheme("pastel")');
  assert.equal(s.document.body.dataset.theme,"pastel");
  assert.equal(s.storage.get("dlThemePreset"),"pastel");
  assert.equal(s.nodes.themeAccent.value,"#16756b");
  assert.match(fs.readFileSync(require("node:path").join(__dirname,"../index.html"),"utf8"),/data-theme-preset="pastel"[^>]*>.*<span>Pearl Light<\/span>/);
  s.eval('applyTheme("graphite")');
  assert.equal(s.nodes.themeToggleBtn.attrs.title,"Switch to Pearl Light");
  await s.nodes.themeToggleBtn.fire("click");
  assert.equal(s.document.body.dataset.theme,"pastel");
  assert.equal(JSON.parse(s.storage.get("dlThemeStudioV1")).lastDark,"graphite");
  assert.equal(s.requests.length,0);
});

test("Generator source scroll and stable action dock are separate, with accessible status",()=>{
  const html=fs.readFileSync(require.resolve("../index.html"),"utf8");
  const css=fs.readFileSync(require.resolve("../style.css"),"utf8");
  const sourceEnd=html.indexOf('<div class="generator-dock"');
  assert.ok(html.indexOf('id="contentInput"')<sourceEnd);
  for(const id of ["modelMode","generateBtn","retryBatchBtn","statusMsg","warningBox"]){
    assert.ok(html.indexOf('id="'+id+'"')>sourceEnd);
  }
  assert.match(html,/<div id="statusMsg" class="status" role="status" aria-live="polite">/);
  assert.match(css,/generator-dock\s*\{\s*flex:0 0 auto/);
  assert.match(css,/\.generator-dock \.status\.success\s*\{\s*background:#e7f7ee/);
  assert.match(css,/body:not\(\[data-theme="pastel"\]\):not\(\[data-theme="glass"\]\) \.controls-panel \.generator-dock \.status\.success/);
});

test("Tools switch without moving editor focus or dropping either draft",async()=>{
  const s=setup("smart"),n=s.nodes;
  let focusCalls=0;
  n.titleCaseInput.focus=()=>{focusCalls++;};
  n.manualSplitInput.focus=()=>{focusCalls++;};
  n.titleCaseInput.value="AI and iPhone";
  n.manualSplitInput.value="We offer iPhone support and AI training for local businesses.";
  await n.manualSplitInput.fire("input");
  for(let i=0;i<10;i++){
    await n.toolsSplitTab.fire("click");
    assert.equal(n.toolsSplitPanel.hidden,false);
    assert.equal(n.toolsCasePanel.hidden,true);
    await n.toolsCaseTab.fire("click");
    assert.equal(n.toolsCasePanel.hidden,false);
    assert.equal(n.toolsSplitPanel.hidden,true);
  }
  assert.equal(focusCalls,0);
  assert.equal(n.titleCaseInput.value,"AI and iPhone");
  assert.equal(n.manualSplitInput.value,"We offer iPhone support and AI training for local businesses.");
  assert.equal(s.requests.length,0);
  await n.sendToSplitter.fire("click");
  assert.equal(focusCalls,1);
  assert.equal(n.manualSplitInput.value,"AI and iPhone");
  const css=fs.readFileSync(require.resolve("../style.css"),"utf8");
  assert.match(css,/#titleCaseDialog\s*\{\s*height:min\(700px/);
  assert.match(css,/#titleCaseDialog > section:not\(\[hidden\]\)\s*\{[^}]*overflow-y:auto/);
});

test("Header clears after replacing a used source but preserves a fresh header for a new source",async()=>{
  const s=setup("smart"),n=s.nodes;s.context.URL=URL;
  n.headerInput.value="Old topic";await n.headerInput.fire("input");
  n.contentInput.value=source;await n.contentInput.fire("input");
  await s.eval("generateDls()");assert.equal(s.requests[0].header,"Old topic");
  n.contentInput.value="New manual material about a different business.";await n.contentInput.fire("input");
  assert.equal(n.headerInput.value,"");
  n.headerInput.value="New topic";await n.headerInput.fire("input");
  s.context.navigator.clipboard.readText=async()=>"https://example.com/new";
  await n.pasteContentBtn.fire("click");
  assert.equal(n.headerInput.value,"New topic");
  assert.equal(n.websiteUrl.value,"https://example.com/new");
  await s.eval("generateDls()");
  assert.equal(s.requests.at(-1).header,"New topic");
  n.websiteUrl.value="https://example.com/another";await n.websiteUrl.fire("input");
  assert.equal(n.headerInput.value,"");
  await s.eval("generateDls()");assert.match(n.statusMsg.textContent,/header/i);
  n.headerInput.value="Fresh URL header";await n.headerInput.fire("input");
  await n.clearHeaderBtn.fire("click");assert.equal(n.headerInput.value,"");
  assert.equal(n.websiteUrl.value,"https://example.com/another");
  assert.equal(n.clearHeaderBtn.disabled,true);
});

test("Repeated clipboard replacements clear old headers, same source and fresh edits retain them",async()=>{
  const s=setup(),n=s.nodes;s.context.URL=URL;
  n.headerInput.value="Topic";await n.headerInput.fire("input");
  s.context.navigator.clipboard.readText=async()=>source;
  await n.pasteContentBtn.fire("click");assert.equal(n.headerInput.value,"Topic");
  await n.pasteContentBtn.fire("click");assert.equal(n.headerInput.value,"Topic");
  s.context.navigator.clipboard.readText=async()=>"A new source with a different subject.";
  await n.pasteContentBtn.fire("click");assert.equal(n.headerInput.value,"");
  n.headerInput.value="Another topic";await n.headerInput.fire("input");
  n.contentInput.value="A different manual source that the user pasted.";await n.contentInput.fire("input",{inputType:"insertFromPaste"});
  assert.equal(n.headerInput.value,"Another topic");
  n.contentInput.value="Replacement text from native paste.";await n.contentInput.fire("input",{inputType:"insertFromPaste"});
  assert.equal(n.headerInput.value,"");
  assert.equal(s.requests.length,0);
  const html=fs.readFileSync(require.resolve("../index.html"),"utf8");
  assert.match(html,/<div id="headerDetails" class="field header-field">/);
  assert.doesNotMatch(html,/<details id="headerDetails"/);
});

test("Typing over an entire previous clipboard source clears its paired header",async()=>{
  const s=setup(),n=s.nodes;
  n.headerInput.value="Previous topic";await n.headerInput.fire("input");
  s.context.navigator.clipboard.readText=async()=>source;await n.pasteContentBtn.fire("click");
  n.contentInput.selectionStart=0;n.contentInput.selectionEnd=n.contentInput.value.length;
  await n.contentInput.fire("beforeinput");
  n.contentInput.value="N";await n.contentInput.fire("input",{inputType:"insertText"});
  assert.equal(n.headerInput.value,"");
  assert.equal(s.requests.length,0);
});


test("Glass Daylight is a light preset, remembers the quick-toggle selection and preserves existing data", async()=>{
  const fresh=setup("smart",null,{dlThemePreset:""});
  assert.equal(fresh.document.body.dataset.theme,"glass");
  assert.equal(fresh.nodes.themeAccent.value,"#365667");
  assert.equal(fresh.nodes.themeToggleBtn.attrs["aria-pressed"],"false");
  await fresh.nodes.themeToggleBtn.fire("click");
  assert.equal(fresh.document.body.dataset.theme,"dark");
  assert.equal(fresh.nodes.themeToggleBtn.attrs.title,"Switch to Glass Daylight");
  await fresh.nodes.themeToggleBtn.fire("click");
  assert.equal(fresh.document.body.dataset.theme,"glass");
  assert.equal(fresh.storage.get("dlThemePreset"),"glass");
  assert.equal(JSON.parse(fresh.storage.get("dlThemeStudioV1")).lastLight,"glass");
  assert.equal(JSON.parse(fresh.storage.get("dlHistoryV2"))[0].id,"old");
  assert.equal(fresh.requests.length,0);
  const saved=setup("smart",null,{dlThemePreset:"glass"});
  assert.equal(saved.document.body.dataset.theme,"glass");
  saved.nodes.themeSurface.value="solid";await saved.nodes.themeSurface.fire("change");
  assert.equal(saved.document.body.dataset.surface,"solid");
  saved.eval('applyTheme("system")');
  assert.equal(saved.document.body.dataset.theme,"glass");
  saved.eval('applyTheme("pastel")');
  assert.equal(saved.document.body.dataset.theme,"pastel");
  assert.equal(saved.nodes.themeAccent.value,"#16756b");
});


test("Fluid motion preferences keep saved values and use Balanced on a new install",async()=>{
  const fresh=setup();assert.equal(fresh.document.body.dataset.motion,"gentle");
  const s=setup("normal",null,{"dlThemeStudioV1":JSON.stringify({motion:"full"})});
  assert.equal(s.document.body.dataset.motion,"full");
  s.nodes.themeMotion.value="performance";await s.nodes.themeMotion.fire("change");
  assert.equal(s.document.body.dataset.motion,"performance");
  assert.equal(JSON.parse(s.storage.get("dlThemeStudioV1")).motion,"performance");
  const restored=setup("normal",null,{"dlThemeStudioV1":s.storage.get("dlThemeStudioV1")});
  assert.equal(restored.document.body.dataset.motion,"performance");
});

test("NVIDIA requires confirmation and stays out of saved defaults",async()=>{
 const s=setup();s.nodes.contentInput.value=source;s.nodes.modelMode.value="nvidia";
 s.context.window.confirm=()=>false;await s.eval("generateDls()");assert.equal(s.requests.length,0);
 s.context.window.confirm=()=>true;await s.eval("generateDls()");assert.equal(s.requests.length,1);assert.equal(s.requests[0].mode,"nvidia");assert.equal(s.requests[0].nvidiaEvaluation,true);
});

test("sidebar reserves its width, ignores hover and restores the saved mode",()=>{
  const css=fs.readFileSync(require.resolve("../adaptive-sidebar.css"),"utf8");
  const script=fs.readFileSync(require.resolve("../adaptive-sidebar.js"),"utf8");
  assert.match(css,/grid-template-columns:var\(--sidebar-width\) minmax\(0,1fr\)/);
  assert.match(css,/--sidebar-width:48px/);
  assert.doesNotMatch(css,/data-peek|adaptive-sidebar:hover/);
  const storage=new Map();
  function boot(narrow=false){
    const nodes=new Map();
    const get=id=>{
      if(!nodes.has(id))nodes.set(id,{dataset:{},classList:{contains:()=>false},setAttribute(){},querySelector(){return {}},addEventListener(name,fn){this[name]=fn},focus(){}});
      return nodes.get(id);
    };
    const document=Object.assign(get("doc"),{body:get("body"),getElementById:get});
    vm.runInNewContext(script,{document,matchMedia:q=>Object.assign(get(q),{matches:narrow&&q.includes("1430px")}),localStorage:{getItem:k=>storage.get(k),setItem:(k,v)=>storage.set(k,v)}});
    return get;
  }
  const get=boot();
  assert.equal(get("body").dataset.sidebar,"compact");
  assert.equal(get("adaptiveSidebar").pointerenter,undefined);
  get("sidebarMode").click();
  assert.equal(boot()("body").dataset.sidebar,"expanded");
  const narrow=boot(true);assert.equal(narrow("body").dataset.sidebar,"compact");
  assert.equal(storage.get("dlSidebarV2"),"expanded");
  narrow("sidebarMode").click();assert.equal(narrow("body").dataset.sidebar,"expanded");
  get("sidebarMode").click();
  assert.equal(get("body").dataset.sidebar,"hidden");
  get("sidebarReveal").click();
  assert.equal(get("body").dataset.sidebar,"compact");
});


test("IST dual clocks display the same instant and handle midnight and noon",()=>{
  const s=setup(),n=s.nodes;
  for(const [iso,expected24,expected12] of [
    ["2026-12-28T18:30:00Z","00:00:00",/12:00:00\s*am/i],
    ["2026-12-29T06:30:00Z","12:00:00",/12:00:00\s*pm/i],
    ["2026-12-29T08:45:09Z","14:15:09",/02:15:09\s*pm/i]
  ]){
    s.eval("updateClock(new Date("+JSON.stringify(iso)+"))");
    assert.equal(n.clockTime24.textContent,expected24);
    assert.equal(n.clockTime24.attrs.datetime,expected24);
    assert.match(n.clockTime.textContent,expected12);
    assert.match(n.clockDate.textContent,/29 Dec,? 2026 IST/);
  }
  assert.equal(s.requests.length,0);
});

test("Enhance Header is optional and locked during generation; retries preserve the right mode",async()=>{
  const s=setup(),n=s.nodes;
  n.contentInput.value=source;
  await s.eval("generateDls()");
  assert.equal(s.requests.at(-1).enhanceHeader,false);
  n.enhanceHeader.checked=true;await n.enhanceHeader.fire("change");
  assert.equal(n.headerInput.required,true);
  await s.eval("generateDls()");assert.match(n.statusMsg.textContent,/Enter a header/);
  assert.equal(s.requests.length,1);
  n.headerInput.value="Workshops";await n.headerInput.fire("input");
  assert.equal(n.retryBatchBtn.disabled,true);
  await s.eval("generateDls()");
  assert.equal(s.requests.at(-1).enhanceHeader,true);
  assert.deepEqual(s.requests.at(-1).previous,[]);
  s.eval("setBusy(true)");assert.equal(n.enhanceHeader.disabled,true);s.eval("setBusy(false)");
  await s.eval("regenerateDl(0,{textContent:''})");
  assert.equal(s.requests.at(-1).enhanceHeader,true);
  n.enhanceHeader.checked=false;await n.enhanceHeader.fire("change");
  assert.equal(n.headerInput.required,false);assert.equal(n.dlList.children.length,0);
  assert.equal(n.retryBatchBtn.disabled,true);
  await s.eval("generateDls()");
  assert.equal(s.requests.at(-1).enhanceHeader,false);
  assert.deepEqual(s.requests.at(-1).previous,[]);
});


test("draft changes discard visible results, preserve history and require a fresh attempt",async()=>{
  const s=setup("smart"),n=s.nodes;s.context.URL=URL;
  n.contentInput.value=source;await n.contentInput.fire("input");
  await s.eval("generateDls()");assert.equal(n.retryBatchBtn.disabled,false);
  const history=s.storage.get("dlHistoryV2");
  await n.linkContentMode.fire("click");assert.equal(n.dlList.children.length,0);
  assert.match(n.emptyState.textContent,/Input changed.*History/);assert.equal(n.copyAllBtn.disabled,true);
  assert.equal(n.statusMsg.textContent,"");assert.equal(n.retryBatchBtn.disabled,true);
  assert.equal(s.storage.get("dlHistoryV2"),history);
  await n.manualContentMode.fire("click");assert.equal(n.dlList.children.length,0);assert.equal(n.retryBatchBtn.disabled,true);
  n.contentInput.value=source+" More services.";await n.contentInput.fire("input");
  await s.eval("generateDls({retry:true})");assert.equal(s.requests.length,1);
  s.mode("error");await s.eval("generateDls()");
  assert.equal(n.retryBatchBtn.disabled,false);assert.equal(n.dlList.children.length,0);assert.equal(n.copyAllBtn.disabled,true);
  assert.match(n.emptyState.textContent,/No new DLs generated.*Provider unavailable/s);
  assert.equal(s.storage.get("dlHistoryV2"),history);
  s.mode("normal");await n.retryBatchBtn.fire("click");assert.equal(n.emptyState.hidden,true);
  s.eval("setBusy(true)");assert.equal(n.headerInput.readOnly,true);assert.equal(n.contentInput.readOnly,true);
  s.eval("setBusy(false)");assert.equal(n.headerInput.readOnly,false);assert.equal(n.contentInput.readOnly,false);
  await n.clearBtn.fire("click");assert.equal(n.retryBatchBtn.disabled,true);assert.equal(n.resultContext.hidden,true);
});

test("new batch hides all old cards immediately, never restores them on failure, and allows a fresh retry",async()=>{
  for(const mode of ["smart","normal"]){
    const s=setup(mode),n=s.nodes;n.contentInput.value=source;await s.eval("generateDls()");
    const previousHistory=s.storage.get("dlHistoryV2");
    let finish;const originalFetch=s.context.fetch;
    s.context.fetch=()=>new Promise(resolve=>{finish=resolve;});
    const pending=s.eval("generateDls()");
    assert.equal(s.eval("batchPending"),true);assert.equal(n.copyAllBtn.disabled,true);
    assert.equal(n.resultCount.textContent,"Generating...");
    assert.ok(n.dlList.children.every(el=>el.classList.contains("skeleton")));
    assert.equal(s.context.window.DLCopilotBridge.ids().length,0);
    await n.copyAllBtn.fire("click");assert.equal(s.clipboardWrites.length,0);
    s.eval("renderResults()");assert.ok(n.dlList.children.every(el=>el.classList.contains("skeleton")));
    finish(Response.json({error:"Provider unavailable."},{status:503}));await pending;
    assert.equal(n.dlList.children.length,0);assert.equal(n.resultCount.textContent,"0 DLs");assert.equal(n.copyAllBtn.disabled,true);
    assert.equal(n.emptyState.dataset.resultState,"error");assert.match(n.emptyState.textContent,/No new DLs generated.*Provider unavailable.*History/s);
    assert.equal(s.storage.get("dlHistoryV2"),previousHistory);assert.equal(s.context.window.DLCopilotBridge.ids().length,0);
    n.outputMode.value=mode==="smart"?"normal":"smart";await n.outputMode.fire("change");assert.equal(n.dlList.children.length,0);assert.equal(n.copyAllBtn.disabled,true);
    s.context.fetch=originalFetch;await n.retryBatchBtn.fire("click");assert.equal(n.dlList.children.length,3);assert.equal(n.copyAllBtn.disabled,false);assert.equal(n.emptyState.hidden,true);
  }
});

test("cooldown and input validation errors cannot leave old batch copyable",async()=>{
  const s=setup("smart"),n=s.nodes;n.contentInput.value=source;await s.eval("generateDls()");
  s.eval("retryUntil=Date.now()+60000");await s.eval("generateDls()");assert.equal(n.dlList.children.length,0);assert.equal(n.copyAllBtn.disabled,true);assert.match(n.emptyState.textContent,/Please wait/);
  s.eval("retryUntil=0");await s.eval("generateDls()");n.contentInput.value="short";await s.eval("generateDls()");assert.equal(n.dlList.children.length,0);assert.equal(n.copyAllBtn.disabled,true);assert.match(n.emptyState.textContent,/at least 20 characters/);
});

test("single result has no suggestion or repeated split count; multiple results retain suggestions",async()=>{
  const s=setup("smart");s.nodes.contentInput.value=source;s.eval("selectedCount=1");await s.eval("generateDls()");
  const nodes=s.nodes.dlList.descendants();assert.ok(!nodes.some(e=>e.textContent==="Suggested"));
  assert.ok(nodes.some(e=>e.classList.contains("split-original-head")));
  assert.ok(!nodes.some(e=>e.className==="split-stage-head split-final-head")||nodes.some(e=>e.className==="split-warning"));
  s.eval("selectedCount=3");await s.eval("generateDls()");assert.ok(s.nodes.dlList.descendants().some(e=>e.textContent==="Suggested"));
});
