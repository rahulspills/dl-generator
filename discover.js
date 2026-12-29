(()=>{
"use strict";
const C=window.DiscoverCore,$=id=>document.getElementById(id),feed=$("dxFeed"),filter=$("dxFilter"),dialog=$("breakroomDialog"),root=$("breakroomRoot");
const read=(key,fallback)=>{try{const v=JSON.parse(localStorage.getItem(key));return v!=null&&typeof v===typeof fallback&&Array.isArray(v)===Array.isArray(fallback)?v:fallback}catch{return fallback}};
function write(key,value){try{localStorage.setItem(key,JSON.stringify(value));return true}catch{return false}}
const node=(tag,text="")=>{const el=document.createElement(tag);el.textContent=text;return el};
const status=text=>{$("dxStatus").textContent=text};
let seen=new Set(read("dxSeen3",read("dxSeen",[]).slice().reverse()).filter(x=>typeof x==="string")),saved=C.merge(read("dxSaved",[])),scores=read("dxTaste",{}),pool=C.merge(read("dxCache",{}).cards||[]),view="",busy=false,current,reviewId;
let trail=[],cursor=-1,last="",page=0,lastFetch=0,lastExtra=0,cacheTime=Number(read("dxCache",{}).time)||0,sourceStates={};
const maxSeen=8000;
function mark(c){const k=C.id(c);seen.delete(k);seen.add(k);if(seen.size>maxSeen)seen=new Set([...seen].slice(-maxSeen));write("dxSeen3",[...seen])}
function topics(){return filter.value==="For you"?C.topics:[filter.value]}
function unused(t){const cards=pool.filter(c=>c.topic===t&&C.available(c,seen)&&C.recentNews(c));return C.newsTopics.includes(t)?cards.sort((a,b)=>b.publishedAt-a.publishedAt):cards}
function pickNext(){
 if(filter.value==="Saved")return saved.find(c=>!trail.some(x=>C.id(x)===C.id(c)));
 const opts=topics().filter(t=>["Numbers","Geography"].includes(t)||unused(t).length);
 const weights=t=>Math.max(1,Math.min(7,4+(Number(scores[t])||0)));
 const weighted=opts.flatMap(t=>Array(weights(t)).fill(t));
 const ordered=[...new Set(C.shuffle(weighted))].sort((a,b)=>(a===last?1:0)-(b===last?1:0));
 for(const t of ordered){const c=["Geography","Numbers"].includes(t)?C.local(t,seen):unused(t)[0];if(c){last=t;return c}}
}
function link(parent,label,url){const valid=C.approvedUrl(url);if(!valid)return;const a=node("a",label);a.href=valid;a.target="_blank";a.rel="noopener noreferrer";parent.append(a)}
function draw(c){
 feed.replaceChildren();feed.scrollTop=0;
 if(!c){feed.append(node("p",filter.value==="Saved"?"Save a card with ♡ to revisit it here.":busy?"Finding more discoveries…":C.newsTopics.includes(filter.value)?"No new headlines available. Load more later.":"No unseen cards here yet. Try another topic or load more."));controls();return}
 const el=node("article");el.className="dx-card";el.dataset.topic=c.topic;el.append(node("small",c.topic));
 const src=C.approvedUrl(c.image,true);
 if(src){const img=node("img");img.className="dx-photo";img.alt=c.title;img.src=src;img.loading="lazy";img.referrerPolicy="no-referrer";img.onerror=()=>img.remove();el.append(img)}
 if(c.flag){const flag=node("div",c.flag);flag.className="dx-flag";el.append(flag)}
 el.append(node("h3",c.title));if(c.body&&!c.flag)el.append(node("p",c.body));
 if(c.choices){
  const answers=node("div");answers.className="dx-choices";const note=node("p");note.setAttribute("role","status");
  for(const option of C.shuffle(c.choices)){const b=node("button",option);answers.append(b);b.onclick=()=>{for(const item of answers.children){item.disabled=true;if(item.textContent===c.answer)item.classList.add("dx-correct")}note.textContent=option===c.answer?"Correct!":"Answer · "+c.answer;}}
  el.append(answers,note)
 }
 const footer=node("div");footer.className="dx-meta";
 link(footer,(c.source||"Source")+" ↗",c.url);
 if(C.newsTopics.includes(c.topic)&&Number.isFinite(c.publishedAt))footer.append(node("small",new Intl.DateTimeFormat("en-IN",{day:"numeric",month:"short",hour:"numeric",minute:"2-digit",timeZone:"Asia/Kolkata"}).format(c.publishedAt)+" IST"));
 if(c.credit)footer.append(node("small",c.credit));
 if(["Trivia","History","Knowledge"].includes(c.topic)){const a=node("a","CC BY-SA 4.0");a.href="https://creativecommons.org/licenses/by-sa/4.0/";a.target="_blank";a.rel="noopener noreferrer";footer.append(a)}
 if(footer.childNodes.length)el.append(footer);
 const rate=node("div");rate.className="dx-row";
 for(const [label,delta] of [["More like this",1],["Less",-1]]){const b=node("button",label);rate.append(b);b.onclick=()=>{scores[c.topic]=Math.max(-3,Math.min(3,(Number(scores[c.topic])||0)+delta));write("dxTaste",scores);rate.replaceChildren(node("small","Preference updated"))}}
 el.append(rate);feed.append(el);controls()
}
function controls(){
 const b=$("dxSave"),yes=current&&saved.some(c=>C.id(c)===C.id(current));
 b.disabled=!current;b.textContent=yes?"♥":"♡";b.title=yes?"Remove bookmark":"Save card";b.setAttribute("aria-label",b.title);
 $("dxPrev").disabled=cursor<=0;$("dxNext").disabled=busy&&!current;
 $("dxNext").textContent=filter.value==="Saved"?"Next saved":current?(C.newsTopics.includes(filter.value)?"Next headline":"✦ Surprise me"):"Load more";
}
function show(c){current=c;draw(c);if(c&&filter.value!=="Saved")mark(c)}
function add(c){if(!c)return false;trail.push(c);if(trail.length>80)trail.shift();cursor=trail.length-1;show(c);return true}
function reset(){trail=[];cursor=-1;current=null;if(!add(pickNext()))draw(null)}
function prev(){if(cursor>0)show(trail[--cursor])}
async function next(){
 if(cursor<trail.length-1){show(trail[++cursor]);return}
 if(add(pickNext())){if(filter.value==="For you"&&pool.filter(c=>C.available(c,seen)).length<15)refresh(true);return}
 if(filter.value==="Saved"){status("End of saved cards");return}
 if(busy)return;
 const before=current;await refresh(true);if(current!==before)return;if(!add(pickNext())){status("No more unseen cards in this batch");controls()}
}
let lock=0;
feed.addEventListener("wheel",e=>{if(!current||e.ctrlKey)return;
 const down=e.deltaY>0,edge=down?feed.scrollTop+feed.clientHeight>=feed.scrollHeight-3:feed.scrollTop<=1;
 if(!edge||Math.abs(e.deltaY)<12)return;
 if(down||cursor>0){e.preventDefault();if(Date.now()>lock){lock=Date.now()+750;down?next():prev()}}
},{passive:false});
let touch;
feed.addEventListener("touchstart",e=>{touch={y:e.touches[0].clientY,top:feed.scrollTop<=1,bottom:feed.scrollTop+feed.clientHeight>=feed.scrollHeight-3}},{passive:true});
feed.addEventListener("touchend",e=>{if(!touch)return;const d=touch.y-e.changedTouches[0].clientY;if(d>60&&touch.bottom)next();if(d< -60&&touch.top)prev();touch=null},{passive:true});
feed.addEventListener("keydown",e=>{if(e.target!==feed)return;const down=["ArrowDown","PageDown","ArrowRight"].includes(e.key),up=["ArrowUp","PageUp","ArrowLeft"].includes(e.key);if(!down&&!up)return;
 if(e.key==="ArrowRight"||e.key==="ArrowLeft"||(down?feed.scrollTop+feed.clientHeight>=feed.scrollHeight-3:feed.scrollTop<=1)){e.preventDefault();down?next():prev()}
});
$("dxPrev").onclick=prev;$("dxNext").onclick=next;filter.onchange=()=>{status("");reset();if(!current&&filter.value!=="Saved")refresh(true)};
$("dxSave").onclick=()=>{
 if(!current)return;const rest=saved.filter(c=>C.id(c)!==C.id(current));
 if(rest.length===saved.length)rest.unshift(current);
 if(!write("dxSaved",rest)){status("Storage full");return}saved=rest;
 if(filter.value==="Saved")reset();else controls()
};
async function refresh(extra=false){
 if(busy||document.hidden||view!=="Discover"||["Saved","Geography","Numbers"].includes(filter.value)||!root.getClientRects().length)return false;
 const now=Date.now();
 if(extra&&now-lastExtra<60000){status("Try loading again in a moment");return false}
 if(!extra&&now-cacheTime<900000){if(!lastFetch)status("Cached");return false}
 if(now-lastFetch<5000)return false;
 if(extra){lastExtra=now;page=(page+1)%8}else page=0;
 lastFetch=now;busy=true;status("Updating…");controls();
 try{
  const res=await fetch("/api/discover?page="+page,{signal:AbortSignal.timeout(8500)});
  const data=await res.json();if(!res.ok||!Array.isArray(data.cards))throw Error();
  const incoming=C.merge(data.cards);sourceStates=data.states||{};
  // Keep older usable cards, even if a source fails. Preserve unseen cards first.
  pool=C.merge(incoming,pool).filter(c=>C.recentNews(c)).sort((a,b)=>Number(!C.available(a,seen))-Number(!C.available(b,seen))).slice(0,1600);
  cacheTime=Date.now();write("dxCache",{cards:pool,time:cacheTime});
  const newsKeys=filter.value==="Telugu Movies"?["telugu"]:filter.value==="Cricket"?["cricket","cricketBbc"]:null;
  const states=newsKeys?newsKeys.map(key=>sourceStates[key]):Object.values(sourceStates);
  status(incoming.length?(states.includes("stale")?"Some sources delayed":"Updated"):"Offline mix");
  if(!current&&filter.value!=="Saved")reset();
  return !!incoming.length;
 }catch{cacheTime=Date.now()-780000;status(pool.length?"Cached · feed delayed":"Offline mix");return false}
 finally{busy=false;controls();if(!current&&filter.value!=="Saved")reset()}
}
setInterval(refresh,60000);document.addEventListener("visibilitychange",()=>refresh());
const memo=$("dxMemo");memo.value=read("dxNotes","");
$("dxStorage").textContent="Private to this browser";
memo.oninput=()=>{$("dxStorage").textContent=write("dxNotes",memo.value)?"Saved on this device":"Unable to save on this device"};
$("dxExport").onclick=()=>{const url=URL.createObjectURL(new Blob([memo.value],{type:"text/plain;charset=utf-8"}));const a=node("a");a.href=url;a.download="DL-Notes.txt";a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)};
$("dxImport").onclick=()=>$("dxFile").click();
$("dxFile").onchange=async()=>{const input=$("dxFile"),file=input.files[0];if(!file)return;try{if(file.size>80000)throw Error();const text=await file.text(),joined=[memo.value,text].filter(Boolean).join("\n\n");if(joined.length>20000){$("dxStorage").textContent="Import exceeds 20,000 characters";return}memo.value=joined;memo.oninput()}catch{$("dxStorage").textContent="Could not import notes"}finally{input.value=""}};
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
