/* Adaptive Sidebar 2.0: navigation only; preserves all existing action IDs/listeners. */
(()=>{
 "use strict";
 const $=id=>document.getElementById(id),body=document.body,nav=$("adaptiveSidebar"),modeButton=$("sidebarMode"),reveal=$("sidebarReveal");
 if(!nav||!modeButton||!reveal)return;
 const key="dlSidebarV2",modes=["compact","expanded","hidden"],mobile=matchMedia("(max-width:799px)"),narrow=matchMedia("(min-width:800px) and (max-width:1430px)");
 let preferred="compact";
 try{const saved=localStorage.getItem(key);if(modes.includes(saved))preferred=saved;}catch{}
 function closeMobile(){if(!mobile.matches && !body.dataset.sidebarMobile)return;delete body.dataset.sidebarMobile;reveal.setAttribute("aria-expanded","false");}
 function setMode(mode,save=true){
  if(!modes.includes(mode))return;
  if(save)preferred=mode;
  body.dataset.sidebar=mode;
  const next=modes[(modes.indexOf(mode)+1)%modes.length],label=mobile.matches?"Close navigation":next==="expanded"?"Expand sidebar":next==="hidden"?"Hide sidebar":"Show compact sidebar";
  modeButton.title=label;modeButton.setAttribute("aria-label",label);
  modeButton.querySelector(".nav-label").textContent=label;
  if(save){try{localStorage.setItem(key,mode);}catch{}}
  reveal.setAttribute("aria-expanded",String(mobile.matches?body.dataset.sidebarMobile==="open":mode!=="hidden"&&!body.classList.contains("focus-mode")));
 }
 function toggleMobile(){
  if(body.dataset.sidebarMobile==="open"){closeMobile();reveal.focus();return;}
  body.dataset.sidebarMobile="open";reveal.setAttribute("aria-expanded","true");modeButton.focus();
 }
 function revealNav(){
  if(mobile.matches){toggleMobile();return;}
  if(body.classList.contains("focus-mode"))$("focusBtn").click();
  if(body.dataset.sidebar==="hidden")setMode("compact");else setMode(body.dataset.sidebar,false);
  modeButton.focus();
 }
 modeButton.addEventListener("click",()=>{
  if(mobile.matches){closeMobile();reveal.focus();return;}
  const next=modes[(modes.indexOf(body.dataset.sidebar)+1)%modes.length];setMode(next);
  if(next==="hidden")reveal.focus();
 });
 reveal.addEventListener("click",revealNav);
 $("navGenerator").addEventListener("click",()=>{
  closeMobile();
  const target=body.dataset.inputMode==="url"?$("websiteUrl"):$("contentInput");
  target?.focus({preventScroll:true});
  document.querySelector(".controls-panel")?.scrollIntoView({block:"nearest",behavior:"auto"});
 });
 const actions={copilotOpen:"copilotDialog",titleCaseOpen:"titleCaseDialog",historyOpen:"historyDialog",commandOpen:"commandDialog",apiUsageOpen:"apiUsageDialog",themePanelToggle:"settingsDialog"};
 for(const [id,dialogId] of Object.entries(actions)){
  const button=$(id),dialog=$(dialogId);
  button.addEventListener("click",()=>{closeMobile();queueMicrotask(()=>button.classList.toggle("is-active",Boolean(dialog.open)));});
  dialog.addEventListener("close",()=>{button.classList.remove("is-active");if(mobile.matches||body.dataset.sidebar==="hidden"||body.classList.contains("focus-mode"))reveal.focus();});
 }
 $("hubToggle").addEventListener("click",()=>{closeMobile();});
 document.addEventListener("pointerdown",e=>{if(mobile.matches&&body.dataset.sidebarMobile==="open"&&!nav.contains(e.target)&&!reveal.contains(e.target))closeMobile();});
 document.addEventListener("keydown",e=>{
  if(e.key==="Escape"&&body.dataset.sidebarMobile==="open"&&!document.querySelector("dialog[open]")){e.preventDefault();closeMobile();reveal.focus();}
  if(e.altKey&&!e.ctrlKey&&!e.metaKey&&!e.shiftKey&&e.key.toLowerCase()==="b"&&!e.repeat&&!document.querySelector("dialog[open]")&&$("infoModal").hidden){
   e.preventDefault();if(mobile.matches||body.dataset.sidebar==="hidden"||body.classList.contains("focus-mode"))revealNav();else modeButton.click();
  }
 });
 $("focusBtn").addEventListener("click",()=>{closeMobile();setMode(body.dataset.sidebar,false);});
 const responsiveMode=()=>preferred==="expanded"&&narrow.matches?"compact":preferred;
 mobile.addEventListener("change",()=>{closeMobile();setMode(responsiveMode(),false);});
 narrow.addEventListener("change",()=>{if(!mobile.matches)setMode(responsiveMode(),false);});
 setMode(responsiveMode(),false);
})();
