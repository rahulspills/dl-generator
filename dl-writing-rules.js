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
  function writingRuleError(text){
    if(/,\s*and\b/i.test(text)) return "Remove the comma before and.";
    if (/\band\s+(?:more|others)\s+(?:here|today|now|as well|too|also|available|for you|to explore|to discover|to choose from)[.!?]?$/i.test(text))
      return "End the list at and more or and others; do not add filler.";
    const repeated=repeatedDLWord(text);
    return repeated ? 'Avoid repeated words: "'+repeated+'".' : "";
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

  // Accept only the four review categories; null means the model did not classify the source.
  const SOURCE_REVIEW_CATEGORIES=["medical","treatment","sexual","hunting"];
  function normalizeSourceReview(value){
    if(!Array.isArray(value)||value.some(v=>!SOURCE_REVIEW_CATEGORIES.includes(v)))return null;
    return SOURCE_REVIEW_CATEGORIES.filter(v=>value.includes(v));
  }
  return {repeatedDLWord,removeCommaBeforeAnd,writingRuleError,listingRuleError,normalizeSourceReview};
});
