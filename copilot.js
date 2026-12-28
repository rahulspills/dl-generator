/* DL Copilot: independent, session-only chat; no implicit AI calls. */
(()=>{
  "use strict";
  const $=id=>document.getElementById(id),bridge=window.DLCopilotBridge;
  const dialog=$("copilotDialog"),messages=$("copilotMessages"),input=$("copilotQuestion"),send=$("copilotSend"),include=$("copilotIncludeSource"),model=$("copilotModel");
  let context=bridge.snapshot(null),history=[],busy=false,controller=null,sequence=0,cooldowns={};
  const el=(tag,cls,text)=>{const n=document.createElement(tag);n.className=cls;if(text!==undefined)n.textContent=text;return n;};
  function append(role,text){
    const item=el("article","copilot-message "+role);
    item.append(el("strong","copilot-role",role==="user"?"You":role==="error"?"Notice":"Copilot"),el("p","copilot-text",text));
    messages.append(item);messages.scrollTop=messages.scrollHeight;return item;
  }
  function refreshContext(){
    $("copilotTargetLabel").textContent=context.target?"Reviewing selected DL":"General DL questions";
    $("copilotTarget").textContent=context.target;$("copilotTarget").hidden=!context.target;$("copilotDetach").hidden=!context.target;
    $("copilotContextNote").textContent=context.content.trim()?"Source text available. Select the checkbox to share it.":"No source text available; factual relevance cannot be confirmed.";
    include.disabled=!context.content.trim()||busy;
    if(!context.content.trim())include.checked=false;
  }
  function setBusy(v){busy=v;send.disabled=v;model.disabled=v;$("copilotLocal").disabled=v;include.disabled=v||!context.content.trim();$("copilotDetach").disabled=v;send.textContent=v?"Thinking…":"Ask AI";dialog.setAttribute("aria-busy",String(v));}
  function reset(){
    sequence++;controller?.abort();controller=null;history=[];messages.replaceChildren();setBusy(false);
    append("assistant","Ask me to review, improve or compare DLs. Local check tests formatting without an AI request. For source relevance, include the original content.");
  }
  function open(id=null){
    if(dialog.open)return;
    if(document.querySelector("dialog[open]")||!$("infoModal").hidden)return;
    const next=bridge.snapshot(id);
    if(context.id!==next.id||context.target!==next.target||context.content!==next.content||context.header!==next.header){context=next;include.checked=false;reset();}
    else context=next;
    refreshContext();if(!messages.children.length)reset();
    dialog.showModal();input.focus({preventScroll:true});
  }
  window.DLCopilot={open};
  $("copilotOpen").addEventListener("click",()=>open());
  $("copilotClose").addEventListener("click",()=>dialog.close());
  $("copilotReset").addEventListener("click",()=>{reset();input.value="";});
  $("copilotDetach").addEventListener("click",()=>{context=bridge.snapshot(null);include.checked=false;reset();refreshContext();});
  dialog.addEventListener("close",()=>{if(busy){sequence++;controller?.abort();controller=null;setBusy(false);append("error","Request cancelled locally. A provider request already sent may still count toward usage.");}});
  document.querySelectorAll("[data-copilot-question]").forEach(b=>b.addEventListener("click",()=>{input.value=b.dataset.copilotQuestion;input.focus();}));
  function localCheck(){
    if(busy)return;
    const line=input.value.split(/\r?\n/).map(x=>x.trim().replace(/(?:\s*\\)+$/,"").trim()).find(x=>/^(we|our)\s/i.test(x))||context.target;
    if(!line){append("error","Paste a DL starting with We or Our, or open Review on a result first.");return;}
    append("user",line);
    const issue=bridge.check(line,context);
    const split=smartSplitOptions(convertTitleCase(line),line,true)[0];
    append("assistant",line.length+" characters · "+(line.length>=60&&line.length<=65?"Length passes":"Required: 60–65")+"\n"+(issue||"Existing local writing and format checks passed.")+"\n"+(split?"A natural SmartSplit is available.":"No valid SmartSplit found.")+"\nLocal checks cannot establish naturalness or factual accuracy. Use Ask AI for a semantic review.");
  }
  $("copilotLocal").addEventListener("click",localCheck);
  function renderSuggestion(container,text,requestContext,sourceProvided){
    const card=el("div","copilot-suggestion");card.append(el("p","",text),el("small","",text.length+" characters · format validated"+(sourceProvided?" · review source accuracy":" · source not verified")));
    const actions=el("div","copilot-suggestion-actions");
    const copy=el("button","small-btn","Copy");copy.type="button";copy.addEventListener("click",async()=>{try{await bridge.copy(text);copy.textContent="Copied";}catch{copy.textContent="Copy failed";}});actions.append(copy);
    if(requestContext.id!=null){
      const apply=el("button","small-btn","Apply improvement");apply.type="button";
      apply.addEventListener("click",()=>{
        if(!window.confirm("Replace this DL with the suggested wording? Check the source and meaning first."))return;
        const error=bridge.apply(requestContext,text);
        if(error){append("error",error);return;}
        apply.disabled=true;apply.textContent="Applied";context=bridge.snapshot(requestContext.id);refreshContext();
      });actions.append(apply);
    }
    card.append(actions);container.append(card);
  }
  $("copilotForm").addEventListener("submit",async e=>{
    e.preventDefault();if(busy)return;
    const question=input.value.trim();if(!question)return;
    const provider=model.value;
    if((cooldowns[provider]||0)>Date.now()){append("error","Provider cooldown active. Choose another model or wait "+Math.ceil((cooldowns[provider]-Date.now())/1000)+" seconds.");return;}
    const snapshot={...context,lines:context.lines.slice()};const share=include.checked;
    const prior=history.slice(-6);const id=++sequence;
    append("user",question);input.value="";setBusy(true);controller=new AbortController();
    const abort=controller;const timer=setTimeout(()=>abort.abort(),35000);
    try{
      const r=await fetch("/api/generate",{method:"POST",headers:{"Content-Type":"application/json"},signal:abort.signal,body:JSON.stringify({task:"copilot",mode:provider,question,header:share?snapshot.header:"",content:share?snapshot.content:"",target:snapshot.target,lines:snapshot.lines,smartSplit:snapshot.smartSplit,history:prior})});
      const data=await r.json().catch(()=>({}));bridge.recordUsage(data.apiUsage);
      if(id!==sequence)return;
      if(!r.ok){if(r.status===429)cooldowns[provider]=Date.now()+Math.max(1,Number(r.headers.get("Retry-After")||60)||60)*1000;throw Error(data.error||"Copilot request failed.");}
      const answer=String(data.answer||"No review returned.");
      const item=append("assistant",answer);
      item.append(el("small","copilot-provider",provider+" · "+(data.sourceProvided?"source included":"source not included")));
      for(const text of data.suggestions||[])if(typeof text==="string")renderSuggestion(item,text,snapshot,data.sourceProvided);
      if(data.rejected)item.append(el("small","copilot-note","Some AI suggestions were withheld because they failed existing validation."));
      history.push({role:"user",text:question.slice(0,1800)},{role:"assistant",text:(answer+"\n"+(data.suggestions||[]).join("\n")).slice(0,1800)});history=history.slice(-6);
      messages.scrollTop=messages.scrollHeight;
    }catch(error){if(id===sequence)append("error",abort.signal.aborted?"Copilot request timed out. No automatic retry.":error.message||"Copilot unavailable.");}
    finally{clearTimeout(timer);if(id===sequence){controller=null;setBusy(false);}}
  });
  input.addEventListener("keydown",e=>{if(e.key==="Enter"&&(e.ctrlKey||e.metaKey)&&!e.isComposing){e.preventDefault();$("copilotForm").requestSubmit();}});
})();
