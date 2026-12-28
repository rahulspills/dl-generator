// Metadata only: never record prompts, keys, URLs or provider response text.
const {randomUUID}=require("node:crypto");
const integer=v=>Number.isSafeInteger(v)&&v>=0?v:null;
function headerNumber(headers,name){
  const raw=headers.get(name);
  return raw!==null && /^\d+$/.test(raw) ? integer(Number(raw)) : null;
}
function createUsage(){
  const attempts=[];
  return {
    payload:{version:1,id:randomUUID(),attempts},
    tracker(provider,model){
      let record;
      return {
        start(){
          record={provider,model:/^[\w@./:-]{1,120}$/.test(model)?model:"unknown",at:Date.now(),retry:attempts.length>0,outcome:"error",inputTokens:null,outputTokens:null,totalTokens:null};
          attempts.push(record);
        },
        response(response){
          if(!record)return;
          record.httpStatus=response.status;
          if(provider==="groq"){
            const remaining=headerNumber(response.headers,"x-ratelimit-remaining-requests");
            const limit=headerNumber(response.headers,"x-ratelimit-limit-requests");
            if(remaining!==null&&limit!==null&&remaining<=limit)record.dailyRequests={remaining,limit};
          }
        },
        data(data){
          if(!record)return;
          record.outcome=data.success===false||data.error?"error":"success";
          if(provider==="gemini"){
            const u=data.usageMetadata||{};
            record.inputTokens=integer(u.promptTokenCount);
            const candidates=integer(u.candidatesTokenCount),thoughts=integer(u.thoughtsTokenCount);
            record.outputTokens=candidates===null?null:integer(candidates+(thoughts||0));
            record.totalTokens=integer(u.totalTokenCount);
          }else{
            const u=data.usage||data.result?.usage||{};
            record.inputTokens=integer(u.prompt_tokens);
            record.outputTokens=integer(u.completion_tokens);
            record.totalTokens=integer(u.total_tokens);
          }
        },
        error(timeout){if(record)record.outcome=timeout?"timeout":"error";}
      };
    }
  };
}
module.exports={createUsage};
