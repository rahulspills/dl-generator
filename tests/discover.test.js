const test=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs"),vm=require("node:vm");
const C=require("../discover-core.js");
function setup(){
 let calls=[],offline=new Set(),now=Date.now();
 const fetch=async url=>{calls.push(url);if([...offline].some(x=>url.includes(x)))throw Error("offline");if(url.includes("news.google.com")||url.includes("feeds.bbci.co.uk")){
 const movie=url.includes("Tollywood"),bbc=url.includes("bbci.co.uk"),source=bbc?"BBC Sport":"Test Publisher",link=bbc?"https://www.bbc.com/sport/cricket/articles/a":"https://news.google.com/rss/articles/"+(movie?"movie":"cricket");
 const date=new Date(now-1000).toUTCString(),old=new Date(now-9*86400000).toUTCString(),item=(title,href,d)=>'<item><title>'+title+'</title><link>'+href+'</link><pubDate>'+d+'</pubDate><source>'+source+'</source></item>';
 return {ok:true,text:async()=>'<rss version="2.0"><channel>'+item((movie?"Telugu film &amp; new release":bbc?"Cricket test series":"India cricket update")+" - "+source,link,date)+item("Outdated news",link,old)+item("Unsafe external link","https://example.invalid/news",date)+item("Explicit sexual content",link,date)+'</channel></rss>'}
 }return {ok:true,json:async()=>({
  collection:{items:[{data:[{nasa_id:"test",title:"A galaxy",description:"A distant galaxy",center:"NASA"}],links:[{rel:"preview",href:"https://images-assets.nasa.gov/image/test/test~thumb.jpg"}]}]},
  hits:[{objectID:"123",title:"New software",points:10},{objectID:"../bad",title:"unsafe"},{objectID:"4",title:"Explicit sexual content"}],
  events:[{year:2000,text:"A museum opens",pages:[{title:"Museum"}]}],
  response_code:0,results:[{question:"How%20many",category:"Math",correct_answer:"1",incorrect_answers:["2","3","4"]}],
  query:{pages:[{pageid:1,title:"Botany",extract:"A long description of botany and its study of plants. ".repeat(4)}]}
 })}};
 class Clock extends Date{constructor(...a){super(...(a.length?a:[now]))}static now(){return now}}
 const ctx={fetch,AbortSignal,module:{},require:()=>C,Date:Clock};
 vm.runInNewContext(fs.readFileSync(require.resolve("../api/discover.js"),"utf8"),ctx);
 async function run(method="GET",page="0"){const res={status(n){this.code=n;return this},end(){},setHeader(){},json(x){this.result=x}};await ctx.module.exports({method,query:{page,url:"https://example.invalid/"}},res);return res}
 return {run,calls,offline,advance:n=>now+=n}
}
test("fixed upstreams merge valid content, deduplicate and cache concurrent requests",async()=>{const s=setup();const [a,b]=await Promise.all([s.run(),s.run()]);assert.equal(a.result.cards.length,9);assert.equal(b.result.cards.length,9);assert.equal(s.calls.length,9);assert.ok(a.result.cards.find(c=>c.topic==="Space").image);assert.ok(a.result.cards.every(C.safe));await s.run();assert.equal(s.calls.length,9);assert.ok(s.calls.every(u=>!u.includes("example.invalid")))});
test("page validation, pagination and stale source recovery",async()=>{const s=setup();assert.equal((await s.run("POST")).code,405);assert.equal((await s.run("GET","99")).code,400);assert.equal(s.calls.length,0);await s.run();s.advance(901000);s.offline.add("opentdb");const result=await s.run();assert.equal(result.result.states.trivia,"stale");assert.ok(result.result.cards.some(c=>c.topic==="Trivia"));await s.run("GET","1");assert.ok(s.calls.some(u=>u.includes("page=2")));});
test("all offline gives empty batch, no crash",async()=>{const s=setup();s.offline.add("https");assert.equal((await s.run()).result.cards.length,0)});
test("all maths answers unique, correct and local geography exhausts cleanly",()=>{for(let a=12;a<=99;a++)for(let b=2;b<=19;b++){const c=C.math(a,b);assert.equal(new Set(c.choices).size,4);assert.ok(c.choices.includes(String(a*b)))}const seen=new Set();for(let i=0;i<C.codes.length;i++){const c=C.local("Geography",seen);assert.ok(c);seen.add(C.id(c));assert.equal(new Set(c.choices).size,4)}assert.equal(C.local("Geography",seen),undefined)});
test("stable normalized identities, older seen keys, filtered cards and URL validation",()=>{const a={topic:"Technology",title:"New Software!"},b={topic:"Technology",title:"new software"};assert.equal(C.id(a),C.id(b));assert.equal(C.merge([a,b]).length,1);assert.equal(C.available(a,new Set([C.legacy(a)])),false);assert.equal(C.safe({topic:"History",title:"Violent attack"}),false);assert.equal(C.approvedUrl("https://images-assets.nasa.gov.evil.example/x",true),"");assert.equal(C.approvedUrl("javascript:alert(1)"),"");assert.ok(C.approvedUrl("https://images-assets.nasa.gov/image/x.jpg",true))});

test("browser controls navigate, retain notes, save cards and never call generation",async()=>{
 class El{
  constructor(tag=""){this.tag=tag;this.children=[];this.dataset={};this.attrs={};this.events={};this.value="";this.hidden=false;this.scrollTop=0;this.clientHeight=200;this.scrollHeight=200;this.textContent="";this.classList={add(){}}}
  get childNodes(){return this.children}
  append(...els){this.children.push(...els)}
  replaceChildren(...els){this.children=els}
  setAttribute(k,v){this.attrs[k]=v}
  addEventListener(k,v){this.events[k]=v}
  getClientRects(){return this.hidden?[]:[1]}
  querySelectorAll(){return tabs}
  focus(){}
  click(){return this.onclick?.()}
 }
 const nodes=new Map(),get=id=>{if(!nodes.has(id))nodes.set(id,new El());return nodes.get(id)};
 const tabs=["Discover","Copilot","Notes"].map(v=>Object.assign(new El(),{dataset:{view:v}}));
 get("dxFilter").value="For you";
 const storage=new Map([["dxNotes",JSON.stringify("My old note")]]);
 const sample={topic:"Technology",title:"New programming tool",body:"A useful open source project",source:"Hacker News",url:"https://news.ycombinator.com/item?id=123"};
 const requests=[];
 const document={getElementById:get,createElement:tag=>new El(tag),addEventListener(){},hidden:false};
 const window={DiscoverCore:C,DLCopilotBridge:{ids:()=>[]},DLCopilot:{open(){}}};
 const ctx={window,document,localStorage:{getItem:k=>storage.get(k),setItem:(k,v)=>storage.set(k,v)},fetch:async url=>{requests.push(url);return {ok:true,json:async()=>({cards:[sample],states:{tech:"fresh"}})}},AbortSignal,MutationObserver:class{observe(){}},setInterval(){},URL,Blob,setTimeout};
 vm.runInNewContext(fs.readFileSync(require.resolve("../discover.js"),"utf8"),ctx);
 await new Promise(resolve=>setImmediate(resolve));
 assert.deepEqual(requests,["/api/discover?page=0"]);
 get("dxFilter").value="Technology";get("dxFilter").onchange();
 assert.equal(get("dxFeed").children[0].children[1].textContent,sample.title);
 get("dxSave").onclick();assert.equal(JSON.parse(storage.get("dxSaved"))[0].title,sample.title);
 get("dxFilter").value="For you";get("dxFilter").onchange();await get("dxNext").onclick();assert.equal(get("dxPrev").disabled,false);get("dxPrev").onclick();
 tabs[2].onclick();assert.equal(get("dxMemo").value,"My old note");get("dxMemo").value="Updated";get("dxMemo").oninput();assert.equal(JSON.parse(storage.get("dxNotes")),"Updated");
 tabs[1].onclick();assert.equal(get("dxReview").children[0].textContent,"Generate DLs to check their formatting here.");
 assert.ok(requests.every(x=>x.startsWith("/api/discover")));
});

test("fresh movie and cricket headlines, source links, dates, filtering and shared news cache",async()=>{
 const s=setup(),res=await s.run(),news=res.result.cards.filter(c=>C.newsTopics.includes(c.topic));
 assert.equal(news.length,3);
 assert.equal(news.find(c=>c.topic==="Telugu Movies").title,"Telugu film & new release");
 assert.equal(news.filter(c=>c.topic==="Cricket").length,2);
 assert.ok(news.every(c=>C.approvedUrl(c.url)&&C.recentNews(c)&&c.source&&Number.isFinite(c.publishedAt)));
 assert.ok(news.every(c=>!c.title.includes("Outdated")&&!c.title.includes("Unsafe")&&!c.title.includes("Explicit")));
 assert.ok(s.calls.some(u=>u.includes("/sport/cricket/rss.xml")));
 assert.ok(!s.calls.some(u=>u.includes("/sport/rss.xml")));
 await s.run("GET","1");assert.equal(s.calls.filter(u=>u.includes("news.google.com")||u.includes("feeds.bbci.co.uk")).length,3);
 s.advance(901000);s.offline.add("news.google.com");const stale=await s.run();assert.equal(stale.result.states.telugu,"stale");assert.ok(stale.result.cards.some(c=>c.topic==="Telugu Movies"));
 s.advance(8*86400000);const expired=await s.run();assert.ok(!expired.result.cards.some(c=>c.topic==="Telugu Movies"));
});
