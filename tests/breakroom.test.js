const {test}=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const vm=require("node:vm");
const {shuffle,mathQuestion,scramble,typingResult,parseTrivia,parseNASA}=require("../breakroom.js");
test("randomized arithmetic questions have a single correct answer",()=>{
  for(let i=0;i<1000;i++){const q=mathQuestion();const [,a,op,b]=q.prompt.match(/^(\d+) ([+−×]) (\d+) = \?$/);const n=op==="+"?+a+ +b:op==="−"?a-b:a*b;assert.equal(q.answer,String(n));assert.equal(new Set(q.choices).size,4);assert.ok(q.choices.includes(q.answer));}
});
test("local shuffle and word scrambles preserve all letters; typing metrics are correct",()=>{
  assert.deepEqual(shuffle([1,2,3,4]).sort(),[1,2,3,4]);
  for(let i=0;i<100;i++){const s=scramble("GALAXY");assert.notEqual(s,"GALAXY");assert.equal([...s].sort().join(""),[..."GALAXY"].sort().join("")); }
  assert.deepEqual(typingResult("abcde","abcde",60000),{accuracy:100,wpm:1});
  assert.deepEqual(typingResult("abxde","abcde",60000),{accuracy:80,wpm:1});
});
const liveQuiz={response_code:0,results:[{question:"What%20is%20water%3F",correct_answer:"H2O",incorrect_answers:["CO2","O2","N2"]}]};
const nasa={collection:{items:[{data:[{title:"Nebula",description:"<b>Cloud</b>",nasa_id:"abc"}],links:[{rel:"preview",href:"https://images-assets.nasa.gov/a.jpg"}]},{data:[{title:"bad",nasa_id:"bad"}],links:[{rel:"preview",href:"http://evil.example/image.jpg"}]}]}};
test("public API payloads are decoded and malformed data or non-NASA URLs are rejected",()=>{
  const q=parseTrivia(liveQuiz);assert.equal(q.length,1);assert.equal(q[0].prompt,"What is water?");assert.equal(q[0].answer,"H2O");
  assert.deepEqual(parseTrivia({response_code:5}),[]);
  assert.deepEqual(parseTrivia({response_code:0,results:[{question:"x",correct_answer:"x",incorrect_answers:["x","y","z"]}]}),[]);
  const p=parseNASA(nasa);assert.equal(p.length,1);assert.equal(p[0].title,"Nebula");assert.ok(!p[0].description.includes("<b>"));assert.equal(p[0].image,"https://images-assets.nasa.gov/a.jpg");
});
class E {
  constructor(tag="div",text=""){this.tag=tag;this.textContent=text;this.children=[];this.dataset={};this.events={};this.attrs={};this.hidden=false;this.disabled=false;this.value="";this.className="";this.open=false;}
  set innerHTML(v){this.children=[];}
  appendChild(e){if(e.parent)e.parent.children=e.parent.children.filter(x=>x!==e);e.parent=this;this.children.push(e);return e;}
  append(...e){e.forEach(x=>this.appendChild(x));}
  setAttribute(k,v){this.attrs[k]=v;}
  addEventListener(k,f){(this.events[k]||=[]).push(f);}
  async fire(k,event={}){if(k==="click"&&this.disabled)return;for(const f of this.events[k]||[])await f(event);}
  showModal(){this.open=true;}
  close(){this.open=false;this.fire("close");}
  focus(){this.focused=true;}
  descendants(){return this.children.flatMap(x=>[x,...x.descendants()]);}
  querySelectorAll(sel){if(sel==="[data-br-mode]")return this.descendants().filter(e=>e.dataset.brMode);if(sel===".br-metric strong")return this.descendants().filter(e=>e.tag==="strong"&&e.parent?.className==="br-metric");return [];}
}
function mount(){
  const nodes={};
  // The old arcade is retained as a dormant module; test it against its own fixture,
  // not the Discover markup that replaced it in production.
  for(const id of ["breakroomRoot","breakroomHome","breakroomDialog","breakroomExpandedContent","breakMenu","breakStage","breakActivity","breakFeedback","breakActivityTitle","breakNotice","breakroomMute","breakExpand","breakBack","breakReturn","breakNewRound","breakSurprise","settingsMute","contentInput"])nodes[id]=new E();
  const modes=["target","pattern","number","word","typing","quiz","mystery","world","space","scores"];
  nodes.breakroomHome.appendChild(nodes.breakroomRoot);
  modes.forEach(mode=>{const b=new E("button");b.dataset.brMode=mode;nodes.breakroomRoot.appendChild(b);});
  const store=new Map(),requests=[];let fail=false;
  const document={hidden:false,getElementById:id=>nodes[id],createElement:t=>new E(t),addEventListener(){}};
  const context=vm.createContext({document,window:{},localStorage:{getItem:k=>store.get(k),setItem:(k,v)=>store.set(k,v)},fetch:async(url)=>{requests.push(url);if(fail)throw Error("offline");return {ok:true,json:async()=>url.includes("opentdb")?liveQuiz:nasa}},URL,AbortController,Date,Math,JSON,setTimeout,clearTimeout,setInterval:()=>1,clearInterval(){}});
  vm.runInContext(fs.readFileSync(require.resolve("../breakroom.js"),"utf8"),context);
  const open=mode=>nodes.breakroomRoot.querySelectorAll("[data-br-mode]").find(b=>b.dataset.brMode===mode).fire("click");
  const button=text=>nodes.breakActivity.descendants().find(e=>e.tag==="button"&&e.textContent===text);
  return {nodes,context,open,button,requests,store,fail:()=>{fail=true;}};
}
test("all nine activities and scores launch locally; only explicit live actions fetch",async()=>{
  const s=mount();
  for(const mode of ["target","pattern","number","word","typing","quiz","mystery","world","space","scores"]){
    await s.open(mode);assert.equal(s.nodes.breakStage.hidden,false);assert.ok(s.nodes.breakActivity.children.length);
    await s.nodes.breakBack.fire("click");assert.equal(s.nodes.breakStage.hidden,true);
  }
  assert.equal(s.requests.length,0);
  await s.open("quiz");await s.button("Live trivia").fire("click");assert.match(s.requests[0],/^https:\/\/opentdb.com/);assert.ok(s.nodes.breakActivity.descendants().some(e=>e.textContent==="What is water?"));
  await s.open("space");await s.button("Explore NASA photos").fire("click");assert.match(s.requests[1],/^https:\/\/images-api.nasa.gov/);assert.ok(s.nodes.breakActivity.descendants().some(e=>e.textContent==="Nebula"));
  assert.ok(s.requests.every(x=>!x.includes("/api/generate")));
});
test("timer completion pauses play, resume requires another break; scores and mute persist locally",async()=>{
  const s=mount();
  await s.open("target");await s.button("Start").fire("click");
  const target=s.nodes.breakActivity.descendants().find(e=>e.attrs["aria-label"]==="Hit target");await target.fire("click");
  assert.equal(JSON.parse(s.store.get("dlBreakroomScoresV1")).target,1);
  s.context.window.DLBreakroom.onTimerEnd();
  assert.equal(s.nodes.breakNotice.hidden,false);
  assert.ok(s.button("Return to DLs"));
  s.context.window.DLBreakroom.onTimerStart();assert.equal(s.nodes.breakNotice.hidden,true);
  await s.button("Resume").fire("click");assert.ok(s.nodes.breakActivity.descendants().some(e=>e.attrs["aria-label"]==="Hit target"));
  await s.nodes.breakroomMute.fire("click");assert.equal(s.context.window.DLBreakroom.isMuted(),true);assert.equal(JSON.parse(s.store.get("dlBreakroomMutedV1")),true);
  await s.nodes.breakExpand.fire("click");assert.equal(s.nodes.breakroomDialog.open,true);
  await s.nodes.breakReturn.fire("click");assert.equal(s.nodes.breakroomDialog.open,false);assert.equal(s.nodes.breakroomRoot.parent,s.nodes.breakroomHome);
  assert.ok(s.nodes.contentInput.focused);
});
test("network failure leaves local quiz and space facts usable",async()=>{
  const s=mount();s.fail();await s.open("quiz");await s.button("Live trivia").fire("click");assert.match(s.nodes.breakFeedback.textContent,/local quiz still works/);
  assert.ok(s.nodes.breakActivity.descendants().some(e=>e.className==="br-choice"));
  await s.open("space");await s.button("Explore NASA photos").fire("click");assert.match(s.nodes.breakFeedback.textContent,/offline space facts/);assert.ok(s.button("Next fact"));
});
