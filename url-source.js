// Public-only webpage reader. Never follows page instructions, executes JS,
// forwards credentials, or sends requests to an unvalidated DNS destination.
const http = require("node:http");
const https = require("node:https");
const dns = require("node:dns/promises");
const net = require("node:net");
const zlib = require("node:zlib");
const MAX_BYTES=2*1024*1024, MAX_TEXT=8500, FETCH_MS=8000;
const cache=new Map(), inflight=new Map();
function sourceError(code,message,status=422){return Object.assign(new Error(message),{code,status});}
function publicIPv4(ip){
  if(net.isIP(ip)!==4)return false;
  const [a,b,c]=ip.split(".").map(Number);
  return !(a===0||a===10||a===127||a>=224||
    (a===100&&b>=64&&b<=127)||(a===169&&b===254)||(a===172&&b>=16&&b<=31)||
    (a===192&&(b===168||b===0||(b===88&&c===99)))||
    (a===198&&(b===18||b===19||(b===51&&c===100)))||
    (a===203&&b===0&&c===113));
}
function validatePublicUrl(value){
  if(typeof value!=="string"||value.length>2048||!value.trim())throw sourceError("url_invalid","Enter a valid public HTTP or HTTPS website link.",400);
  let url;try{url=new URL(value.trim());}catch{throw sourceError("url_invalid","Enter a complete website link beginning with https:// or http://.",400);}
  const host=url.hostname.toLowerCase().replace(/\.$/,"");
  if(!["http:","https:"].includes(url.protocol)||url.username||url.password||url.port||
    net.isIP(host)||!host.includes(".")||host.startsWith("[")||/(?:^|\.)(?:localhost|local|internal|lan|home|test|invalid|onion)$/.test(host))
    throw sourceError("url_unsafe","Only public website links on standard HTTP or HTTPS ports are supported.",400);
  return url;
}
async function pinnedAddress(url,lookup=dns.lookup){
  let records;try{records=await lookup(url.hostname,{all:true,family:4});}catch{throw sourceError("url_dns","Website address could not be resolved. Check the link.",422);}
  if(!records.length)throw sourceError("url_dns","No public IPv4 address was found for this website.",422);
  if(records.some(r=>!publicIPv4(r.address)))throw sourceError("url_unsafe","The website resolves to a private or restricted network address.",400);
  return records[0].address;
}
function fetchPinned(url,address,deadline){
  return new Promise((resolve,reject)=>{
    let settled=false, timer;
    function finish(err,result){if(settled)return;settled=true;clearTimeout(timer);err?reject(err):resolve(result);}
    const remaining=deadline-Date.now();
    if(remaining<=0)return finish(sourceError("url_timeout","The website took too long to respond."));
    const req=(url.protocol==="https:"?https:http).request(url,{
      method:"GET",agent:false,lookup:(_host,options,cb)=>options?.all?cb(null,[{address,family:4}]):cb(null,address,4),
      headers:{"User-Agent":"DLGenerator/1.0 (public webpage summary)","Accept":"text/html,application/xhtml+xml,text/plain;q=0.8","Accept-Encoding":"identity"},
    },res=>{
      const status=res.statusCode||0;
      if(status>=300&&status<400){res.destroy();return finish(null,{status,location:res.headers.location});}
      if(status!==200){res.destroy();return finish(null,{status});}
      const contentType=String(res.headers["content-type"]||"").toLowerCase();
      if(!/^(text\/html|application\/xhtml\+xml|text\/plain)(?:\s*;|$)/.test(contentType)){
        res.destroy();return finish(sourceError("url_type","This link is not a readable HTML or text webpage."));
      }
      const chunks=[];let size=0;
      res.on("data",chunk=>{size+=chunk.length;if(size>MAX_BYTES){finish(sourceError("url_too_large","This webpage is too large to read safely. Use Manual Content."));res.destroy();}else chunks.push(chunk);});
      res.on("error",()=>finish(sourceError("url_unavailable","The website connection was interrupted.")));
      res.on("end",()=>{
        if(settled)return;
        try{
          let buf=Buffer.concat(chunks);const encoding=String(res.headers["content-encoding"]||"identity").toLowerCase();
          if(encoding==="gzip")buf=zlib.gunzipSync(buf,{maxOutputLength:MAX_BYTES});
          else if(encoding==="br")buf=zlib.brotliDecompressSync(buf,{maxOutputLength:MAX_BYTES});
          else if(encoding==="deflate")buf=zlib.inflateSync(buf,{maxOutputLength:MAX_BYTES});
          else if(encoding!=="identity")throw Error("encoding");
          finish(null,{status,contentType,html:buf.toString("utf8")});
        }catch{finish(sourceError("url_unreadable","The webpage could not be decoded safely. Use Manual Content."));}
      });
    });
    req.on("error",()=>finish(sourceError("url_unavailable","The website could not be reached. Check the link or use Manual Content.")));
    timer=setTimeout(()=>{finish(sourceError("url_timeout","The website took too long to respond."));req.destroy();},remaining);
    req.end();
  });
}
async function readPublicPage(value,{lookup=dns.lookup,request=fetchPinned,deadline=Date.now()+FETCH_MS}={}){
  let url=validatePublicUrl(value);
  for(let hop=0;hop<=4;hop++){
    const remaining=deadline-Date.now();if(remaining<=0)throw sourceError("url_timeout","The website took too long to respond.");
    let timer;
    let ip;
    try{ip=await Promise.race([pinnedAddress(url,lookup),new Promise((_,reject)=>{timer=setTimeout(()=>reject(sourceError("url_timeout","Website address lookup timed out.")),remaining);})]);}finally{clearTimeout(timer);}
    const result=await request(url,ip,deadline);
    if([301,302,303,307,308].includes(result.status)){
      if(!result.location||hop===4)throw sourceError("url_redirect","Website has too many redirects or an invalid redirect.");
      let next;try{next=new URL(result.location,url);}catch{throw sourceError("url_redirect","Website returned an invalid redirect.");}
      if(!next.hash&&url.hash)next.hash=url.hash;
      if(url.protocol==="https:"&&next.protocol!=="https:")throw sourceError("url_unsafe","The website redirects to an insecure address.",400);
      url=validatePublicUrl(next.href);continue;
    }
    if([401,407].includes(result.status))throw sourceError("url_login","This webpage requires authentication. Use public content or Manual Content.");
    if([403,429,503].includes(result.status))throw sourceError("url_blocked","The website is blocking automated access or is temporarily unavailable (HTTP "+result.status+"). Use Manual Content.");
    if(result.status!==200)throw sourceError("url_http","Website unavailable (HTTP "+result.status+"). Check the link.");
    return {...result,url:url.href};
  }
  throw sourceError("url_redirect","Website has too many redirects.");
}
const entities={amp:"&",lt:"<",gt:">",quot:'"',apos:"'",nbsp:" ",ndash:"–",mdash:"—",rsquo:"’",lsquo:"‘",rdquo:"”",ldquo:"“",trade:"™",reg:"®",copy:"©",bull:"•",hellip:"…",eacute:"é",aacute:"á",ouml:"ö",uuml:"ü"};
function decode(s){return s.replace(/&(#x[\da-f]+|#\d+|[a-z][a-z\d]+);/gi,(all,v)=>{
  if(v[0]==="#"){const n=v[1].toLowerCase()==="x"?parseInt(v.slice(2),16):Number(v.slice(1));return n>0&&n<=0x10ffff&&!(n>=0xd800&&n<=0xdfff)?String.fromCodePoint(n):" ";}
  return entities[v.toLowerCase()]??all;
});}
function tidy(s){return decode(String(s)).replace(/[\u0000-\u001f\u007f\u200b\u200c\u200d\ufeff]/g," ").replace(/\s+/g," ").trim();}
const VOID=new Set("area base br col embed hr img input link meta param source track wbr".split(" "));
const IGNORE=new Set("script style noscript template svg canvas iframe nav footer header form select option textarea video audio object aside".split(" "));
const BLOCK=new Set("address article blockquote dd div dl dt figcaption figure h1 h2 h3 h4 h5 h6 li main p section table td th tr ul ol br hr a button".split(" "));
function attr(raw,name){const re=new RegExp("(?:^|\\s)"+name+"(?:\\s*=\\s*(?:\"([^\"]*)\"|'([^']*)'|([^\\s>]+)))?(?=\\s|/?>|$)","i");const m=raw.match(re);return m?decode(m[1]??m[2]??m[3]??""):null;}
function parseHtml(html){
  const records=[],anchors=new Map(),stack=[];let buffer="",title="",inBody=false,hasBody=false,mainCount=0;
  const flush=()=>{const value=tidy(buffer);buffer="";if(!value)return;const h=stack.findLast(s=>/^h[1-6]$/.test(s.tag));records.push({text:value,level:h?Number(h.tag[1]):0,main:stack.some(s=>s.main),body:inBody});};
  const skip=()=>stack.some(s=>s.skip);
  const close=(tag)=>{const pos=stack.findLastIndex(s=>s.tag===tag);if(pos<0)return;if(!skip()&&BLOCK.has(tag))flush();if(tag==="title")title=tidy(buffer),buffer="";for(const frame of stack.splice(pos)){if(frame.anchor)frame.anchor.end=records.length;}if(tag==="body")inBody=false;};
  // Quote-aware tokenizer: scripts and styles are removed as raw-text elements first.
  html=String(html).replace(/<!--[^]*?(?:-->|$)/g," ").replace(/<(script|style|noscript|template)\b[^>]*>[\s\S]*?<\/\1\s*>/gi," ");
  const tokens=html.match(/<(?:"[^"]*"|'[^']*'|[^'">])*>|[^<]+|</g)||[];
  for(const token of tokens){
    if(token[0]!=="<"||token==="<"){if(!skip())buffer+=token;continue;}
    const m=token.match(/^<\s*(\/?)\s*([a-z][\w:-]*)\b/i);if(!m)continue;
    const tag=m[2].toLowerCase();if(m[1]){close(tag);continue;}
    if(tag==="body"){buffer="";inBody=true;hasBody=true;}
    if(!skip()&&BLOCK.has(tag))flush();
    const role=attr(token,"role"),id=attr(token,"id")||((tag==="a")?attr(token,"name"):null);
    const hidden=attr(token,"hidden")!==null||attr(token,"aria-hidden")==="true"||/display\s*:\s*none|visibility\s*:\s*hidden/i.test(attr(token,"style")||"");
    // Do not drop application option names just because they are inside a form.
    const ignore=hidden||(IGNORE.has(tag)&&tag!=="form")||["navigation","banner","contentinfo","complementary"].includes(role);
    const main=tag==="main"||role==="main";if(main&&!ignore)mainCount++;
    const frame={tag,skip:ignore,main};
    if(id&&!skip()&&!ignore){flush();frame.anchor={start:records.length,end:records.length};if(!anchors.has(id))anchors.set(id,frame.anchor);}
    if(!VOID.has(tag)&&!token.endsWith("/>"))stack.push(frame);
    else if(frame.anchor)frame.anchor.end=records.length;
  }
  if(!skip())flush();
  for(const frame of stack)if(frame.anchor)frame.anchor.end=records.length;
  return {records,anchors,title,hasBody,mainCount};
}
const NOISE=/^(?:home|menu|search|log\s?in|sign\s?(?:in|up)|skip to content|cookie settings|accept all|reject all|privacy policy|terms(?: & conditions)?|learn more|read more|buy now|back to top|continue|cart|close|copyright|all rights reserved|©|lorem ipsum|cras elementum|duis vel orci|this is the event.s title|this is a supporting text)[.!\s]*$/i;
function usable(text){return text.length>=3&&!NOISE.test(text)&&!/^lorem ipsum|^duis vel orci mi|^cras elementum malesuada/i.test(text)&&!/^https?:\/\//i.test(text)&&!/^\d{1,2}:\d\d(?::\d\d)?$/.test(text);}
function extractPage(page,header){
  const url=new URL(page.url);let fragment="";try{fragment=decodeURIComponent(url.hash.slice(1));}catch{throw sourceError("url_section","The website section in this link is invalid.");}
  const parsed=/^text\/plain/.test(page.contentType)?{records:page.html.split(/\r?\n/).map(text=>({text:tidy(text),level:0,main:true,body:true})),anchors:new Map(),title:"",hasBody:false,mainCount:0}:parseHtml(page.html);
  let records=parsed.records;
  const main=records.filter(r=>r.main&&usable(r.text));
  if(fragment){
    const anchor=parsed.anchors.get(fragment);
    if(!anchor)throw sourceError("url_section","The requested webpage section (#"+fragment.slice(0,65)+") was not found. Check the link or use Manual Content.");
    let start=anchor.start,end=anchor.end;
    if(end<=start+1){
      const heading=records.findIndex((r,i)=>i>=start&&r.level>0);
      if(heading>=0&&heading<=start+2){start=heading;const next=records.findIndex((r,i)=>i>heading&&r.level>0&&r.level<=records[heading].level);end=next<0?records.length:next;}
      else {const next=records.findIndex((r,i)=>i>start&&r.level>0);end=next<0?records.length:next;}
    }
    records=records.slice(start,end);
  }else if(main.map(r=>r.text).join(" ").length>=30)records=main;
  else if(parsed.hasBody)records=records.filter(r=>r.body);
  const seen=new Set();let clean=records.filter(r=>usable(r.text)).filter(r=>{const key=r.text.toLowerCase();if(seen.has(key))return false;seen.add(key);return true;});
  const joined=clean.map(r=>r.text).join("\n");
  if(/^(?:access denied|just a moment|attention required|verify you are human|checking your browser|enable javascript|page not found|404 not found|error 404)\b/i.test(joined)||/^(?:access denied|just a moment|page not found|404 not found)/i.test(parsed.title))
    throw sourceError("url_blocked","The website returned an access, verification or missing-page screen. Use Manual Content.");
  if(/^(?:sign in|log in|login|authentication required)\b/i.test(parsed.title)&&joined.length<1200)throw sourceError("url_login","This webpage appears to require authentication. Use Manual Content.");
  if(joined.length<40||clean.length<1)throw sourceError("url_insufficient","Not enough readable webpage content was found. The site may need JavaScript; use Manual Content.");
  // Preserve ordered headings and nearby product/service names. Prefer relevant
  // sections for huge pages, but keep a broad sample for source classification.
  if(joined.length>MAX_TEXT-250){
    const keywords=tidy(header).toLowerCase().match(/[\p{L}\p{N}]+/gu)?.filter(x=>x.length>2&&!["the","and","your","how","our","with","for","you","what","are","get"].includes(x))||[];
    let head="";const ranked=clean.map((r,i)=>{if(r.level)head=r.text.toLowerCase();const own=r.text.toLowerCase();return {r,i,score:(i<12?5:0)+(r.level?2:0)+keywords.reduce((n,k)=>n+(own.includes(k)?6:0)+(head.includes(k)?3:0),0)};});
    const picked=new Set();let size=0;
    for(const x of ranked.sort((a,b)=>b.score-a.score||a.i-b.i)){const cost=x.r.text.length+1;if(size+cost<=MAX_TEXT-250){picked.add(x.i);size+=cost;}}
    clean=clean.filter((_,i)=>picked.has(i));
  }
  const title=parsed.title.slice(0,180),text=[title?("Page title: "+title):"",...clean.map(r=>r.text)].filter(Boolean).join("\n").slice(0,MAX_TEXT);
  return {text,title,resolvedUrl:page.url,section:fragment||"",truncated:joined.length>MAX_TEXT-250};
}
async function getUrlSource(value,header){
  const url=validatePublicUrl(value),key=url.href+"\n"+header.toLowerCase();
  const existing=cache.get(key);if(existing&&existing.until>Date.now())return existing.result;
  if(inflight.has(key))return inflight.get(key);
  const pending=(async()=>{const result=extractPage(await readPublicPage(url.href),header);if(cache.size>=40)cache.delete(cache.keys().next().value);cache.set(key,{result,until:Date.now()+5*60000});return result;})();
  inflight.set(key,pending);try{return await pending;}finally{inflight.delete(key);}
}
module.exports={validatePublicUrl,publicIPv4,pinnedAddress,readPublicPage,parseHtml,extractPage,getUrlSource,MAX_TEXT};
