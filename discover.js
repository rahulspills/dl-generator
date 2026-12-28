(()=>{
"use strict";
const $=id=>document.getElementById(id),feed=$("dxFeed"),filter=$("dxFilter"),dialog=$("breakroomDialog"),root=$("breakroomRoot");
const read=(key,fallback)=>{try{return JSON.parse(localStorage.getItem(key))??fallback}catch{return fallback}};
function write(key,value){try{localStorage.setItem(key,JSON.stringify(value));return true}catch{return false}}
const node=(tag,text)=>{const el=document.createElement(tag);el.textContent=text;return el};
const pick=a=>a[Math.floor(Math.random()*a.length)];
const shuffle=a=>{a=a.slice();for(let i=a.length-1;i>0;i--){let j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]]}return a};
const key=c=>[c.topic,c.title,c.topic==="History"?c.body:""].join("|").toLowerCase();
let seen=read("dxSeen",[]),saved=read("dxSaved",[]),scores=read("dxTaste",{}),pool=[],last="",view="",busy=false,current,reviewId;
const names=new Intl.DisplayNames(["en"],{type:"region"});
const codes="IN JP CA US AU AT BE BR CN DE DK ES FI FR GB GR IE IT MX NL NO NZ PT PL SE CH ZA KR SG VN MY TH TR AE BD LK NP ID PH CL CO AR PE EG KE NG MA IS CZ HU RO HR UA IL JO QA SA OM BH KW PK BT MV MM KH LA MN KZ UZ GE AM ET GH TN UG TZ RW MG ZM CM SN NA BW FJ CU JM CR PA EC VE UY BO PY DO MT CY LV LT EE RS SK SI BG LU AL".split(" ");
function local(topic){
  if(topic==="Geography"){
    const choices=shuffle(codes).slice(0,4),code=choices[0];
    const flag=String.fromCodePoint(...[...code].map(x=>127397+x.charCodeAt(0)));
    return {topic,title:"Which country flies this flag?",flag,answer:names.of(code),choices:choices.map(x=>names.of(x)),body:code};
  }
  const a=12+Math.floor(Math.random()*78),b=2+Math.floor(Math.random()*11),n=a*b;
  return {topic:"Numbers",title:a+" × "+b+" = ?",answer:String(n),choices:[n,n+a,n-b,n+b].map(String)};
}
const id=c=>key(c)+(c.flag||"");
function take(){
  const choice=filter.value;
  if(choice==="Saved")return saved.find(c=>!shown.has(id(c)));
  const topics=choice==="For you"?["Geography","Numbers","Trivia","History","Technology","Space"]:[choice];
  const options=topics.filter(t=>["Numbers","Geography"].includes(t)||pool.some(c=>c.topic===t&&!seen.includes(id(c))));
  const rotate=options.length>1?options.filter(t=>t!==last):options;
  while(rotate.length){
    const t=pick(rotate.flatMap(t=>Array(4+(scores[t]||0)).fill(t)));
    for(let i=0;i<25;i++){
      const c=["Numbers","Geography"].includes(t)?local(t):pool.find(c=>c.topic===t&&!seen.includes(id(c)));
      if(c&&!seen.includes(id(c))){last=t;return c}
    }
    rotate.splice(rotate.indexOf(t),1);
  }
}
function link(parent,label,url){
  const a=node("a",label);a.href=url;a.target="_blank";a.rel="noopener noreferrer";parent.append(a);
}
function card(c){
  const el=node("article","");el.className="dx-card";el.dataset.topic=c.topic;
  const label=node("small",c.topic);el.append(label);
  if(c.flag){const flag=node("div",c.flag);flag.className="dx-flag";el.append(flag)}
  el.append(node("h3",c.title));
  if(c.body&&!c.flag)el.append(node("p",c.body));
  if(c.choices){
    const answers=node("div","");answers.className="dx-choices";
    const note=node("p","");note.setAttribute("role","status");
    for(const option of shuffle(c.choices)){
      const b=node("button",option);answers.append(b);
      b.onclick=()=>{for(const item of answers.children){item.disabled=true;if(item.textContent===c.answer)item.classList.add("dx-correct")}
        note.textContent=option===c.answer?"Correct!":"Answer · "+c.answer};
    }
    el.append(answers,note);
  }
  const footer=node("div","");footer.className="dx-meta";
  if(/^https:\/\/(images\.nasa\.gov|news\.ycombinator\.com|en\.wikipedia\.org|opentdb\.com)\//.test(c.url)){
    link(footer,c.source+" ↗",c.url);
    if(["Trivia","History"].includes(c.topic))link(footer,"CC BY-SA 4.0","https://creativecommons.org/licenses/by-sa/4.0/");
  }
  const rate=node("div","");rate.className="dx-row";
  for(const [label,delta] of [["More like this",1],["Less",-1]]){
    const b=node("button",label);rate.append(b);
    b.onclick=()=>{scores[c.topic]=Math.max(-3,Math.min(4,(scores[c.topic]||0)+delta));write("dxTaste",scores);rate.replaceChildren(node("small","Preference updated"))};
  }
  el.append(footer,rate);return el;
}
let shown=new Set(),cards=[];
function activate(i){
  const c=cards[i];if(!c||current===c)return;
  current=c;seen=[id(c),...seen.filter(k=>k!==id(c))].slice(0,600);write("dxSeen",seen);
  saveLabel();
}
function saveLabel(){
  const b=$("dxSave"),yes=current&&saved.some(c=>id(c)===id(current));
  b.disabled=!current;b.textContent=yes?"♥":"♡";b.title=yes?"Remove bookmark":"Save card";b.setAttribute("aria-label",b.title);
}
function append(){
  const c=take();if(!c)return false;
  shown.add(id(c));cards.push(c);feed.append(card(c));activate(cards.length-1);
  if(cards.length>24){const first=feed.firstElementChild;const height=first.offsetHeight;first.remove();cards.shift();feed.scrollTop-=height}
  return true;
}
function reset(){
  cards=[];shown.clear();current=null;feed.replaceChildren();feed.scrollTop=0;
  if(!append()){
    feed.append(node("p",filter.value==="Saved"?"Tap ♡ on a card to save it here.":busy?"Finding stories…":"No fresh cards here yet. Try For you."));
    saveLabel();
  }
}
function next(){
  if(!current){reset();return}
  const i=cards.indexOf(current);
  if(i>=0&&i<cards.length-1)activate(i+1);
  else if(!append()){if(filter.value==="Saved"&&saved.length)reset();else $("dxStatus").textContent="End of batch";return}
  const el=feed.children[cards.indexOf(current)];feed.scrollTop=el.offsetTop;
}
feed.onscroll=()=>{let i=0;while(i+1<cards.length&&feed.children[i+1].offsetTop<=feed.scrollTop+feed.clientHeight*.45)i++;activate(i)};
let lock=0;
feed.onwheel=e=>{
  if(e.deltaY<=0||feed.scrollTop+feed.clientHeight<feed.scrollHeight-2||!current)return;
  e.preventDefault();if(Date.now()>lock){lock=Date.now()+800;next()}
};
let startY;
feed.ontouchstart=e=>{startY=feed.scrollTop+feed.clientHeight>=feed.scrollHeight-2?e.touches[0].clientY:null};
feed.ontouchend=e=>{if(startY!=null&&startY-e.changedTouches[0].clientY>55&&current)next()};
$("dxNext").onclick=next;filter.onchange=reset;
$("dxSave").onclick=()=>{
  if(!current)return;
  const rest=saved.filter(c=>id(c)!==id(current));
  if(rest.length===saved.length)rest.unshift(current);
  if(!write("dxSaved",rest)){$("dxStatus").textContent="Storage full";return}
  saved=rest;if(filter.value==="Saved")reset();else saveLabel();
};
let cache=read("dxCache",{}),retryAt=0;
pool=shuffle(cache.cards||[]);
async function refresh(){
  if(busy||document.hidden||view!=="Discover"||!root.getClientRects().length||Date.now()<retryAt)return;
  if(Date.now()-cache.time<900000){$("dxStatus").textContent="Cached";return}
  busy=true;$("dxStatus").textContent="Updating…";
  try{
    const res=await fetch("/api/discover",{signal:AbortSignal.timeout(8000)});
    const data=await res.json();if(!res.ok||!data.cards?.length)throw Error();
    pool=shuffle(data.cards);cache={cards:pool,time:Date.now()};write("dxCache",cache);
    $("dxStatus").textContent="Updated";
  }catch{retryAt=Date.now()+120000;$("dxStatus").textContent=pool.length?"Cached":"Offline mix"}
  finally{busy=false;if(!current)reset()}
}
setInterval(refresh,60000);document.addEventListener("visibilitychange",refresh);
const memo=$("dxMemo");memo.value=read("dxNotes","");
$("dxStorage").textContent="Private to this browser";
memo.oninput=()=>{$("dxStorage").textContent=write("dxNotes",memo.value)?"Saved on this device":"Unable to save on this device"};
const bridge=window.DLCopilotBridge;
function review(){
  const ids=bridge.ids(),box=$("dxReview");box.replaceChildren();
  if(!ids.includes(reviewId))reviewId=ids[0]??null;
  if(!ids.length){box.append(node("p","Generate DLs to check their formatting here."));return}
  const select=node("select","");select.setAttribute("aria-label","Review a DL");
  ids.forEach((id,i)=>select.add(new Option("DL "+(i+1),String(i),false,id===reviewId)));
  select.onchange=()=>{reviewId=ids[select.selectedIndex];review()};
  const ctx=bridge.snapshot(reviewId);
  box.append(select,node("p",ctx.target),node("small",ctx.target.length+" characters"),node("p",bridge.check(ctx.target,ctx)||"Local checks passed. Use Copilot for a deeper review."));
}
$("dxAsk").onclick=()=>{if(dialog.open)dialog.close();window.DLCopilot.open(reviewId)};
const auto=$("dxAuto");auto.checked=read("dxAuto",false);
auto.onchange=()=>write("dxAuto",auto.checked);
function switchTo(name,save=false){
  view=name;
  root.querySelectorAll("[data-view]").forEach(b=>{const active=b.dataset.view===view;b.setAttribute("aria-pressed",String(active));$("dx"+b.dataset.view).hidden=!active});
  if(save)write("dxView",view);
  if(view==="Copilot")review();
  if(view==="Discover"){if(!current)reset();refresh()}
}
root.querySelectorAll("[data-view]").forEach(b=>b.onclick=()=>switchTo(b.dataset.view,true));
window.DLPanel={
  generated(){reviewId=null;if(auto.checked&&view!=="Notes")switchTo("Copilot");else if(view==="Copilot")review()},
  copied(){if(auto.checked&&view!=="Notes")switchTo("Discover")}
};
new MutationObserver(()=>{if(view==="Copilot")review()}).observe($("dlList"),{childList:true});
const expand=$("breakExpand");
expand.onclick=()=>{
  if(dialog.open)return dialog.close();
  $("breakroomExpandedContent").append(root);dialog.showModal();expand.textContent="×";expand.setAttribute("aria-label","Close panel");expand.title="Close panel";
};
dialog.onclose=()=>{$("breakroomHome").append(root);expand.textContent="⛶";expand.setAttribute("aria-label","Expand panel");expand.title="Expand panel";expand.focus()};
let muted=read("dlBreakroomMutedV1",false);
function mute(v){
  muted=v;$("settingsMute").checked=v;const b=$("breakroomMute");b.textContent=v?"🔇":"🔊";b.setAttribute("aria-pressed",String(v));b.setAttribute("aria-label",v?"Unmute timer":"Mute timer");write("dlBreakroomMutedV1",v);
}
$("settingsMute").onchange=e=>mute(e.target.checked);$("breakroomMute").onclick=()=>mute(!muted);mute(muted);
window.DLBreakroom={isMuted:()=>muted,onTimerStart:()=>{$("breakNotice").hidden=true},onTimerReset:()=>{$("breakNotice").hidden=true},onTimerEnd:()=>{$("breakNotice").hidden=false}};
const initial=read("dxView","Discover");switchTo(["Discover","Notes","Copilot"].includes(initial)?initial:"Discover");
$("hubToggle").addEventListener("click",refresh);
})();
