// Shared deterministic rules for generated and edited DLs. No external calls.
(function(root,factory){
  const rules=factory();
  if(typeof module==="object" && module.exports) module.exports=rules;
  else Object.assign(root,rules);
})(typeof globalThis!=="undefined"?globalThis:this,function(){
  const wordTokens=text=>String(text??"").normalize("NFKC").toLowerCase()
    .replace(/[’‘]/g,"'").match(/[\p{L}\p{N}\p{M}]+(?:'[\p{L}\p{N}\p{M}]+)*/gu)||[];
  function repeatedDLWord(text){
    const seen=new Set();
    for(const word of wordTokens(text)){
      if(seen.has(word)) return word;
      seen.add(word);
    }
    return "";
  }
  function removeCommaBeforeAnd(text){
    return String(text??"").replace(/,\s*(?=and\b)/gi," ");
  }
  // Only normalize unmistakably non-person lists; leave ambiguous cases to AI.
  function nonPersonOthers(text){
    return /\band others[.!?]?$/i.test(text) &&
      /\b(?:products|services|fruits|vegetables|devices|accessories|tutorials|videos|guides|models|vehicles|tools|equipment|items|locations|courses)\b/i.test(text) &&
      !/\b(?:people|persons|members|staff|employees|instructors|teachers|doctors|artists|authors|creators|speakers|participants|experts|partners|team|contributors|performers|students|customers|clients|providers)\b/i.test(text);
  }
  function normalizeListEnding(text){
    return nonPersonOthers(text) ? text.replace(/\band others(?=[.!?]?$)/i,"and more") : text;
  }
  function writingRuleError(text){
    if(nonPersonOthers(text)) return "For products, services or other non-person entries use and more, not and others.";
    if(/,\s*and\b/i.test(text)) return "Remove the comma before and.";
    if (/\band\s+(?:more|others)\s+(?:here|today|now|as well|too|also|available|for you|to explore|to discover|to choose from)[.!?]?$/i.test(text))
      return "End the list at and more or and others; do not add filler.";
    const repeated=repeatedDLWord(text);
    return repeated ? 'Avoid repeated words: "'+repeated+'".' : "";
  }

  // Narrow fact checks: unsupported high-impact claim patterns. These are not
  // semantic fact verification; ambiguous paraphrases are left to the model.
  const CLAIM_GROUPS=[
    ["free shipping",/\b(?:free (?:shipping|delivery)|(?:shipping|delivery) (?:is )?free)\b/i],
    ["free returns",/\b(?:free returns?|returns? (?:are )?free)\b/i],
    ["lifetime warranty",/\b(?:lifetime (?:warranty|guarantee)|warranty for life)\b/i],
    ["same-day delivery",/\b(?:same[- ]day (?:shipping|delivery)|deliver(?:y|s)? (?:the )?same day)\b/i],
    ["official government affiliation",/\b(?:official government|government[- ]approved|government[- ]authorized)\b/i],
    ["medical cure",/\b(?:cures?|permanently treats?)\b/i],
    ["certification",/\b(?:FDA[- ]approved|FDA[- ]cleared|ISO[- ]certified)\b/i],
    ["round-the-clock availability",/\b(?:24\s*[/x]\s*7|round[- ]the[- ]clock)\b/i]
  ];
  function sourceAccuracyError(text,source){
    if(!source)return "";
    const plain=String(source).replace(/[–—]/g,"-");
    const line=String(text).replace(/[–—]/g,"-");
    for(const [label,pattern] of CLAIM_GROUPS){
      if(!pattern.test(line))continue;
      const clauses=plain.split(/[.!?;\n]/);
      const supported=clauses.some(c=>pattern.test(c)&&!(/\b(?:no|not|never|without|excluding|unavailable|doesn't|don't|isn't|cannot|can't)\b/i.test(c)));
      if(!supported)return "Unsupported or negated source claim: "+label+".";
    }
    // Preserve explicitly observed casing of distinctive mixed-case names.
    const evidence=new Map();
    for(const name of plain.match(/[A-Za-z][A-Za-z0-9]{2,39}/g)||[]){
      const k=name.toLowerCase();if(!evidence.has(k))evidence.set(k,new Set());evidence.get(k).add(name);
    }
    for(const name of line.match(/[A-Za-z][A-Za-z0-9]{2,39}/g)||[]){
      const variants=evidence.get(name.toLowerCase());
      if(variants?.size!==1)continue;
      const expected=[...variants][0];
      if(/[a-z]/.test(expected)&&/[A-Z]/.test(expected.slice(1))&&name!==expected)
        return "Use the source spelling "+expected+" exactly.";
    }
    return "";
  }
  // Conservative guard for clearly enumerated comma-separated source lists.
  // Semantic/ambiguous prose is handled by the source-grounded model prompt.
  function explicitLists(source){
    const result=[];
    for(const raw of String(source??"").split(/\r?\n|(?<=[.!?])\s+(?=[A-Z])/)){
      const pieces=raw.trim().replace(/[.!?]$/,"").split(/,\s*/);
      if(pieces.length>=3){
        const tail=pieces.at(-1).split(/\s+and\s+/i);
        if(tail.length===2 && tail.every(item=>wordTokens(item).length<=3))pieces.splice(-1,1,...tail);
      }
      if(pieces.length<2) continue;
      const prefix=pieces[0];
      const people=/\b(?:team members|staff members|employees|people|participants|instructors|doctors|artists|members)\b/i.test(prefix);
      const items=pieces.map((part,i)=>i===0?part.replace(/^.*?\b(?:include[s]?|including|offer[s]?|stock[s]?|supply|provide[s]?|feature[s]?|sell[s]?|such as)\s+/i,"").replace(/^.{1,80}:\s*/,""):part.replace(/^and\s+/i,""));
      if(items.some(item=>!item.trim()||wordTokens(item).length>5||/[.!?;:]/.test(item)))continue;
      const keys=[...new Set(items.map(item=>wordTokens(item).join(" ")))];
      if(keys.length>=2)result.push({keys,people});
    }
    return result;
  }
  function listingRuleError(text,source){
    const words=" "+wordTokens(text).join(" ")+" ";
    const ending=/\band\s+(?:more|others|other\s+[\p{L}\p{M}]+(?:\s+[\p{L}\p{M}]+){0,2})[.!?]?$/iu;
    for(const {keys,people} of explicitLists(source)){
      const matches=keys.map(key=>({key,index:words.indexOf(" "+key+" ")})).filter(x=>x.index>=0).sort((a,b)=>a.index-b.index);
      // Only treat a line as a listing if it actually enumerates named source entries.
      const enumerates=matches.some((item,i)=>i>0&&/^(?:\s+|\s+and\s+)$/.test(words.slice(matches[i-1].index+matches[i-1].key.length+1,item.index+1)));
      if(matches.length<2||!enumerates)continue;
      if(matches.length===keys.length&&keys.length<=3&&ending.test(text))return "Do not imply additional items when all explicit list entries are already included.";
      if(keys.length<4)continue;
      if(matches.length>3)return "List only two or three representative source items and indicate omitted items.";
      if(!ending.test(text))return "End the representative list with and more, and others, or an appropriate and other phrase.";
      if(people&&/\band more[.!?]?$/i.test(text))return "For people use and others or an appropriate and other people phrase.";
    }
    return "";
  }

  // Narrow deterministic recovery for a bare, explicitly labelled catalog.
  // Only when the AI has responded but failed validation; never invent availability,
  // item names, adjectives or categories. Ordinary prose stays with the model.
  function catalogRecovery(source, header=""){
    const rows=String(source??"").trim().split(/\r?\n/).filter(row=>row.trim());
    const label=rows.length===2?rows[0]:rows.length===1?header:"";
    const row=rows.at(-1)||"";
    const type=String(label).trim().match(/\b(fruits|vegetables|products|services|activities|courses|locations|team members|staff members)\s*:?$/i)?.[1]?.toLowerCase();
    if(!type || label.length>80 || rows.length>2 || !row.includes(","))return [];
    const items=row.replace(/[.!]$/,"").split(/,\s*/).map(v=>v.trim().replace(/^and\s+/i,""));
    if(items.length<4||items.length>80||items.some(v=>!/^[-\p{L}\p{N}’' ]{1,35}$/u.test(v)||wordTokens(v).length>4))return [];
    const people=type.endsWith("members"), ending=people?"and others.":"and more.";
    const prefixes=people?["Our "+type+" include ","We list "+type+" such as ","Our roster of "+type+" includes "]:
      ["Our "+type+" include ","We list "+type+" such as ","Our selection of "+type+" includes ","We feature a selection of "+type+" including "];
    const result=[];
    for(let i=0;i<items.length;i++){
      for(let step=1;step<items.length;step++) {
        const pair=[items[i],items[(i+step)%items.length]];
        const trio=[...pair,items[(i+step+1)%items.length]];
        for(const group of [pair,trio]){
          if(new Set(group.map(v=>v.toLowerCase())).size!==group.length)continue;
          for(const prefix of prefixes){
            const text=prefix+group.join(", ")+" "+ending;
            if(text.length>=60&&text.length<=65&&!writingRuleError(text)&&!listingRuleError(text,source))result.push(text);
            if(result.length>=250)return [...new Set(result)];
          }
        }
      }
    }
    return [...new Set(result)];
  }

  // Accept only the four review categories; null means the model did not classify the source.
  const SOURCE_REVIEW_CATEGORIES=["medical","treatment","sexual","hunting"];
  function normalizeSourceReview(value){
    if(!Array.isArray(value)||value.some(v=>!SOURCE_REVIEW_CATEGORIES.includes(v)))return null;
    return SOURCE_REVIEW_CATEGORIES.filter(v=>value.includes(v));
  }
  return {repeatedDLWord,removeCommaBeforeAnd,normalizeListEnding,writingRuleError,sourceAccuracyError,listingRuleError,catalogRecovery,normalizeSourceReview};
});
