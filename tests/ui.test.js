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
"We offer information services for residents in our local community",
"Our workshops provide useful learning opportunities for residents",
"We support community members through accessible resource guides",
"Our local support services connect residents with useful information"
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
function setup(outputMode="normal",savedReview=null){
  const nodes={};
  const html=fs.readFileSync(require.resolve("../index.html"),"utf8");
  for(const m of html.matchAll(/id="([^"]+)"/g))nodes[m[1]]=new Element();
  const storage=new Map([["dlHistoryV2",JSON.stringify([{id:"old",text:lines[6],chars:lines[6].length,createdAt:"2026-12-01T10:00:00Z",favorite:true}])],["dlStatsV2",JSON.stringify({total:42})],["dlThemePreset","dark"],["dlOutputMode",outputMode]]);
  if(savedReview) storage.set("dlDailySelectionV1",savedReview);
  const document={body:new Element(),getElementById:id=>nodes[id]||null,querySelectorAll:()=>[],createElement:t=>new Element(t),createDocumentFragment:()=>new Element("fragment"),addEventListener(){}};
  const requests=[];let mode="normal";let clipboard="";const clipboardWrites=[];
  const context=vm.createContext({document,navigator:{clipboard:{writeText:async text=>{clipboard=text;clipboardWrites.push({text,at:Date.now()});}}},window:{isSecureContext:true},localStorage:{getItem:k=>storage.get(k),setItem:(k,v)=>storage.set(k,v)},setInterval:()=>0,clearInterval(){},setTimeout,clearTimeout,AbortController,Intl,Date,Math,console,JSON,fetch:async(url,opts)=>{
    const payload=JSON.parse(opts.body);requests.push(payload);
    return mode==="error"?Response.json({error:"Provider unavailable."},{status:503}):mode==="quota"?Response.json({error:"Free API limit reached. Please try again later.",code:"provider_quota"},{status:429,headers:{"Retry-After":"60"}}):mode==="throttle"?Response.json({error:"The website is temporarily slowing requests.",code:"site_throttle"},{status:429,headers:{"Retry-After":"5"}}):Response.json({dls:payload.replace?[lines[3]]:lines.filter(line=>!payload.previous?.includes(line)).slice(0,payload.count)});
  }});
  // Reuse the same conversion and split functions as the browser, without mounting the independent studio.
  context.convertTitleCase=require("../title-case.js").convertTitleCase;
  context.smartSplitOptions=require("../smart-split.js").smartSplitOptions;
  vm.runInContext(fs.readFileSync(require.resolve("../app.js"),"utf8"),context);
  return {nodes,document,requests,storage,context,clipboard:()=>clipboard,clipboardWrites,mode:m=>mode=m,eval:code=>vm.runInContext(code,context)};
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
  const badRow=s.nodes.dlList.children[1];
  assert.ok(badRow.descendants().some(e=>/No whole-word split/.test(e.textContent)));
  assert.equal(find(badRow,"Copy box 1 of DL 2"),undefined);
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
  await row().descendants().find(e=>e.textContent==="Edit").fire("click");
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
      const valid=row.descendants().some(e=>e.className==="split-boxes");
      const warning=row.descendants().some(e=>e.className==="split-warning");
      assert.notEqual(valid,warning);
      for(const v of row.descendants().filter(e=>e.className==="split-value"))
        assert.ok(v.textContent.length>=20&&v.textContent.length<=35);
    }
  }
  assert.equal(s.requests.length,10);
});

test("daily selection counts one selected valid DL per content, reselects without duplicates, persists and undoes",async()=>{
  const s=setup("smart");s.nodes.contentInput.value=source;
  await s.eval("generateDls()");
  assert.equal(String(s.eval("Object.keys(currentReview().items).length")),"0");
  const find=(idx)=>s.nodes.dlList.children[idx].descendants().find(e=>/^Select best DL|^Undo selection/.test(e.attrs["aria-label"]||""));
  assert.equal(find(1).disabled,true); // no valid split
  assert.ok(s.nodes.dlList.descendants().some(e=>e.textContent==="Suggested"));
  await find(0).fire("click");
  assert.equal(String(s.eval("Object.keys(currentReview().items).length")),"1");
  assert.equal(s.requests.length,1);
  await s.eval("generateDls()"); // identical content, new IDs
  await find(0).fire("click");
  assert.equal(String(s.eval("Object.keys(currentReview().items).length")),"1");
  const stored=s.storage.get("dlDailySelectionV1");
  const fresh=setup("smart",stored);
  assert.equal(String(fresh.eval("Object.keys(currentReview().items).length")),"1");
  s.nodes.contentInput.value=source+" New content.";
  await s.eval("generateDls()");
  await find(0).fire("click");assert.equal(String(s.eval("Object.keys(currentReview().items).length")),"2");
  await find(0).fire("click");assert.equal(String(s.eval("Object.keys(currentReview().items).length")),"1");
  const yesterday=JSON.parse(stored);yesterday.date="2000-01-01";
  assert.equal(String(setup("smart",JSON.stringify(yesterday)).eval("Object.keys(currentReview().items).length")),"0");
});
test("More requests only two after the default three and keeps five candidates visible",async()=>{
  const s=setup("smart");s.nodes.contentInput.value=source;await s.eval("generateDls()");
  assert.equal(s.requests[0].count,3);
  await s.eval("generateDls({more:true})");
  assert.equal(s.requests[1].count,2);
  assert.deepEqual(arr(s.eval("allDls")),lines.slice(0,5));
  assert.equal(s.nodes.dlList.children.length,5);
  s.nodes.contentInput.value=source+" Changed.";
  await s.eval("generateDls({more:true})");
  assert.equal(s.requests.length,2);
  assert.match(s.nodes.statusMsg.textContent,/Content changed/);
});
test("selected DL edit retains selection if split is valid; invalid edit or regeneration clears it",async()=>{
  const s=setup("smart");s.nodes.contentInput.value=source;await s.eval("generateDls()");
  const row=()=>s.nodes.dlList.children[0];
  const edit=()=>row().descendants().find(e=>e.textContent==="Edit");
  const select=()=>row().descendants().find(e=>e.textContent==="Select best");
  await select().fire("click");
  await edit().fire("click");
  row().descendants().find(e=>e.tag==="textarea").value=lines[4];
  await row().descendants().find(e=>e.textContent==="Save").fire("click");
  assert.equal(String(s.eval("Object.keys(currentReview().items).length")),"1");
  assert.equal(Object.values(JSON.parse(s.storage.get("dlDailySelectionV1")).items)[0].text,lines[4]);
  await s.eval("regenerateDl(0,{textContent:''})");
  assert.equal(String(s.eval("Object.keys(currentReview().items).length")),"0");
});

test("140-content workday simulation selects 140 unique contents and retains all 420 candidates",async()=>{
  const s=setup("smart");
  for(let i=0;i<140;i++){
    s.nodes.contentInput.value=source+" Content "+i;
    await s.eval("generateDls()");
    const row=s.nodes.dlList.children[0];
    const select=row.descendants().find(e=>e.attrs["aria-label"]==="Select best DL 1");
    assert.ok(select&&!select.disabled);
    await select.fire("click");
  }
  assert.equal(String(s.eval("Object.keys(currentReview().items).length")),"140");
  assert.equal(s.requests.length,140);
  assert.equal(JSON.parse(s.storage.get("dlHistoryV2")).length,421);
  assert.equal(Object.keys(JSON.parse(s.storage.get("dlDailySelectionV1")).items).length,140);
  assert.equal(s.nodes.historyList.children.length,51);
  const load=s.nodes.historyList.children.at(-1);
  assert.match(load.textContent,/Show older/);
  await load.fire("click");
  assert.equal(s.nodes.historyList.children.length,101);
});

test("icon-only copy follows adjusted split and keeps feedback synchronized with shortcuts",async()=>{
  const s=setup("smart");s.nodes.contentInput.value=source;await s.eval("generateDls()");
  s.eval('allDls[0]="We offer local support and care to our community members today"; renderResults(); chooseBest(0);');
  const row=()=>s.nodes.dlList.children[0];
  const main=(n)=>row().descendants().find(e=>e.attrs["aria-label"]==="Copy box "+n+" of DL 1");
  assert.match(main(1).html,/<svg/);
  await s.eval("copySelectedBox(0)");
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
test("history search, favorites and selected today are local and respect undo",async()=>{
  const s=setup("smart");s.nodes.contentInput.value=source;await s.eval("generateDls()");
  s.nodes.historyFilterBtn.value="favorites";await s.nodes.historyFilterBtn.fire("change");
  assert.equal(s.nodes.historyList.children.length,1);
  assert.ok(s.nodes.historyList.descendants().some(e=>e.textContent===lines[6]));
  s.nodes.historyFilterBtn.value="selected";await s.nodes.historyFilterBtn.fire("change");
  assert.match(s.nodes.historyList.children[0].textContent,/No saved selections/);
  s.eval("chooseBest(0)");
  assert.ok(s.nodes.historyList.descendants().some(e=>e.textContent===lines[0]));
  s.nodes.historySearch.value="unmatching phrase";await s.nodes.historySearch.fire("input");
  assert.equal(s.nodes.historyList.children[0].textContent,"No matching DLs.");
  s.nodes.historySearch.value="";await s.nodes.historySearch.fire("input");
  s.eval("chooseBest(0)");assert.match(s.nodes.historyList.children[0].textContent,/No saved selections/);
  assert.equal(s.requests.length,1);
});
test("shortcuts create, more, copy selected boxes and reset content without clearing history",async()=>{
  const s=setup("smart");s.nodes.infoModal.hidden=true;s.nodes.contentInput.value=source;
  const key=(key,props={})=>s.eval("handleWorkbenchShortcut")({key,preventDefault(){},...props});
  await key("Enter",{ctrlKey:true});assert.equal(s.requests.length,1);
  await key("m",{altKey:true});assert.equal(s.requests.length,2);
  s.eval("chooseBest(0)");
  await key("1",{altKey:true});const first=s.clipboard();
  await key("2",{altKey:true});assert.equal(first+" "+s.clipboard(),s.context.convertTitleCase(lines[0]));
  await key("n",{altKey:true});assert.equal(s.nodes.contentInput.value,"");assert.equal(String(s.eval("Object.keys(currentReview().items).length")),"1");
  assert.equal(s.requests.length,2);assert.equal(JSON.parse(s.storage.get("dlHistoryV2")).length,6);
});

test("Copy Both makes two spaced clipboard writes in reverse order so Box 1 is latest",async()=>{
  const s=setup("smart");s.nodes.contentInput.value=source;await s.eval("generateDls()");
  s.eval('allDls[0]="We offer local support and care to our community members today"; renderResults();');
  const row=()=>s.nodes.dlList.children[0];
  const both=()=>row().descendants().find(e=>e.attrs["aria-label"]==="Copy both split boxes of DL 1");
  const boxes=()=>row().descendants().filter(e=>e.className==="split-value").map(e=>e.textContent);
  assert.match(both().html,/<svg/);assert.ok(both().children.some(e=>e.textContent==="Both"));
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
  s.nodes.headerDetails.open=true;
  s.nodes.headerInput.value="Example";
  s.context.navigator.clipboard.readText=async()=>source;
  await s.nodes.pasteContentBtn.fire("click");
  assert.equal(s.nodes.contentInput.value,source);
  assert.equal(s.nodes.contentCharCount.textContent,source.length+" characters");
  assert.equal(s.requests.length,0);
  s.nodes.contentInput.value+="!";
  await s.nodes.contentInput.fire("input");
  assert.equal(s.nodes.contentCharCount.textContent,(source.length+1)+" characters");
  await s.eval("generateDls()");
  assert.equal(s.requests[0].header,"Example");
  assert.equal(s.requests[0].content,source+"!");
  assert.equal(s.nodes.createBtnLabel.textContent,"Generate 3 DLs");
  await s.nodes.clearBtn.fire("click");
  assert.equal(s.nodes.contentCharCount.textContent,"0 characters");
  assert.equal(s.nodes.headerDetails.open,false);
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
  const badge=find("split-final-actions").children[0];
  assert.equal(badge.textContent,"Valid · "+parts.join("").length+" in boxes");
  assert.match(badge.title,/excluding the separating space/);
  const actions=find("dl-actions");
  assert.deepEqual(actions.children.map(e=>e.textContent),["Select best","Adjust split (1/3)","Edit","Retry"]);
  await actions.children[1].fire("click");
  assert.equal(s.requests.length,1);
  assert.equal(s.nodes.dlList.children[0].descendants().find(e=>e.classList.contains("split-adjust")).textContent,"Adjust split (2/3)");
});
