// Browser-only usage ledger: seven local calendar days; no source text or API keys.
(function(root){
  const KEY="dlApiUsageV1";
  const providers=["gemini","groq","cloudflare","nvidia","other"];
  const num=v=>Number.isSafeInteger(v)&&v>=0?v:null;
  function day(at=Date.now()){
    const d=new Date(at);
    return [d.getFullYear(),String(d.getMonth()+1).padStart(2,"0"),String(d.getDate()).padStart(2,"0")].join("-");
  }
  function load(raw){
    try{const value=JSON.parse(raw);return value && typeof value==="object" && !Array.isArray(value)?value:{};}catch{return {};}
  }
  function empty(){return {requests:0,retries:0,errors:0,input:0,output:0,total:0,inputKnown:0,outputKnown:0,totalKnown:0,quota:null};}
  function add(ledger,payload,now=Date.now()){
    if(payload?.version!==1||typeof payload.id!=="string"||!/^[a-z0-9-]{1,80}$/i.test(payload.id)||!Array.isArray(payload.attempts))return false;
    let changed=false;
    const cutoff=new Date(now);cutoff.setDate(cutoff.getDate()-6);
    for(const date of Object.keys(ledger))if(date<day(cutoff)||date>day(now))delete ledger[date];
    const groups=new Map();
    for(const a of payload.attempts.slice(0,10)){
      if(!a||!providers.includes(a.provider)||num(a.at)===null||a.at>now+60000)continue;
      const date=day(a.at);if(date<day(cutoff)||date>day(now))continue;
      if(!groups.has(date))groups.set(date,[]);
      groups.get(date).push(a);
    }
    for(const [date,attempts] of groups){
      let bucket=ledger[date];
      if(!bucket||!Array.isArray(bucket.ids)||!bucket.providers)bucket=ledger[date]={ids:[],providers:{}};
      if(bucket.ids.includes(payload.id))continue;
      bucket.ids.push(payload.id);if(bucket.ids.length>5000)bucket.ids.shift();
      for(const a of attempts){
        const s=bucket.providers[a.provider]||(bucket.providers[a.provider]=empty());
        s.requests++;if(a.retry===true)s.retries++;if(a.outcome!=="success")s.errors++;
        for(const [source,target] of [["inputTokens","input"],["outputTokens","output"],["totalTokens","total"]]){
          const n=num(a[source]);if(n!==null){s[target]+=n;s[target+"Known"]++;}
        }
        const q=a.dailyRequests;
        if(a.provider==="groq"&&num(q?.remaining)!==null&&num(q?.limit)!==null&&q.remaining<=q.limit&&(!s.quota||a.at>=s.quota.at)){
          s.quota={remaining:q.remaining,limit:q.limit,at:a.at,model:typeof a.model==="string"?a.model.slice(0,120):"unknown"};
        }
      }
      changed=true;
    }
    return changed;
  }
  const api={KEY,providers,day,load,empty,add};
  if(typeof module!=="undefined"&&module.exports)module.exports=api;
  else root.DLUsageTracker=api;
})(typeof globalThis!=="undefined"?globalThis:this);
