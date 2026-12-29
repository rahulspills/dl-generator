// Fixed public sources, bounded page keys, independent caches. No AI services.
const C=require("../discover-core.js");
const clean=(x,n=500)=>typeof x==="string"?x.trim().slice(0,n):"";
const decode=x=>{try{return clean(decodeURIComponent(x))}catch{return ""}};
const day=()=>new Date(Date.now()+19800000).toISOString().slice(0,10);
const space=["galaxy","nebula","Saturn","Mars","Jupiter","Hubble","Moon","Sun","Venus","asteroid","exoplanet"];
const nature=["Earth from space","aurora","ocean from space","mountains from space","clouds from space","desert from space","glacier","river delta"];
function nasa(terms,topic){return {url:p=>"https://images-api.nasa.gov/search?media_type=image&page_size=30&page="+(1+p)+"&q="+encodeURIComponent(terms[(Math.floor(Date.now()/86400000)+p)%terms.length]),parse:data=>(data.collection?.items||[]).flatMap(i=>{
 const d=i.data?.[0];if(!d?.nasa_id||!clean(d.title)||!clean(d.description)||/<|copyright|all rights reserved/i.test(d.description+" "+(d.secondary_creator||"")))return [];
 const image=C.approvedUrl(i.links?.find(l=>l.rel==="preview")?.href,true);
 return [{topic,title:clean(d.title),body:clean(d.description,420)+(d.description.length>420?"…":""),source:"NASA",credit:clean(d.secondary_creator||d.center,120),image,url:"https://images.nasa.gov/details/"+encodeURIComponent(d.nasa_id)}];
})}}
// RSS items only: publisher headlines, publication time and original news links.
const entities={amp:"&",lt:"<",gt:">",quot:'"',apos:"'",nbsp:" ",rsquo:"’",lsquo:"‘",rdquo:"”",ldquo:"“",ndash:"–",mdash:"—",hellip:"…"};
function xmlText(raw){
 return String(raw||"").replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g,"$1").replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi,(all,key)=>{
  if(key[0]!=="#")return entities[key.toLowerCase()]??all;
  const n=key[1]?.toLowerCase()==="x"?parseInt(key.slice(2),16):Number(key.slice(1));
  return n>0&&n<=0x10ffff&&!(n>=0xd800&&n<=0xdfff)?String.fromCodePoint(n):"";
 }).replace(/<[^>]*>/g,"").replace(/\s+/g," ").trim();
}
function parseNews(xml,topic,publisher){
 if(typeof xml!=="string"||xml.length>1500000||!/<rss(?:\s|>)/i.test(xml))return [];
 const cards=[];
 for(const match of xml.matchAll(/<item(?:\s[^>]*)?>([\s\S]*?)<\/item>/gi)){
  const field=tag=>xmlText(match[1].match(new RegExp("<"+tag+"(?:\\s[^>]*)?>([\\s\\S]*?)</"+tag+">","i"))?.[1]);
  const source=clean(field("source")||publisher,90),url=C.approvedUrl(field("link")),publishedAt=Date.parse(field("pubDate"));
  let title=clean(field("title"));
  if(source&&title.endsWith(" - "+source))title=title.slice(0,-source.length-3).trim();
  const c={topic,title,source,url,publishedAt};
  if(url&&source&&C.recentNews(c,Date.now())&&C.safe(c))cards.push(c);
  if(cards.length>=80)break;
 }
 return cards.sort((a,b)=>b.publishedAt-a.publishedAt);
}
const googleNews=(query,topic)=>({rss:true,url:()=> "https://news.google.com/rss/search?q="+encodeURIComponent(query+" when:7d")+"&hl=en-IN&gl=IN&ceid=IN:en",parse:xml=>parseNews(xml,topic,"Google News")});
const sources={
 space:nasa(space,"Space"),nature:nasa(nature,"Nature"),
 telugu:googleNews('Tollywood OR "Telugu cinema" OR "Telugu movies"',"Telugu Movies"),
 cricket:googleNews('India cricket OR IPL OR ICC',"Cricket"),
 cricketBbc:{rss:true,url:()=> "https://feeds.bbci.co.uk/sport/cricket/rss.xml",parse:xml=>parseNews(xml,"Cricket","BBC Sport")},
 tech:{url:p=>"https://hn.algolia.com/api/v1/"+(p?"search_by_date?tags=story":"search?tags=front_page")+"&hitsPerPage=30&page="+p,parse:d=>(d.hits||[]).filter(h=>/^\d+$/.test(h.objectID)).map(h=>({topic:"Technology",title:clean(h.title),body:Number(h.points||0)+" points · "+Number(h.num_comments||0)+" comments",source:"Hacker News",url:"https://news.ycombinator.com/item?id="+h.objectID}))},
 trivia:{url:()=>"https://opentdb.com/api.php?amount=40&type=multiple&encode=url3986",parse:d=>{if(d.response_code!==0)throw Error("trivia unavailable");return (d.results||[]).map(q=>({topic:"Trivia",title:decode(q.question),body:decode(q.category),answer:decode(q.correct_answer),choices:[q.correct_answer,...(q.incorrect_answers||[])].map(decode),source:"Open Trivia DB",url:"https://opentdb.com/"})).filter(c=>c.answer&&c.choices.every(Boolean)&&new Set(c.choices).size===4)}},
 history:{url:p=>{const dt=new Date(Date.now()+19800000-p*86400000);return "https://en.wikipedia.org/api/rest_v1/feed/onthisday/events/"+dt.toISOString().slice(5,10).replace("-","/")},parse:(d,p)=>(d.events||[]).filter(e=>e.pages?.[0]?.title).slice(0,80).map(e=>({topic:"History",title:(p?new Date(Date.now()+19800000-p*86400000).toLocaleDateString("en-GB",{day:"numeric",month:"short",timeZone:"UTC"})+", ":"On this day in ")+Number(e.year),body:clean(e.text),source:"Wikipedia",url:"https://en.wikipedia.org/wiki/"+encodeURIComponent(e.pages[0].title)}))},
 knowledge:{url:()=>"https://en.wikipedia.org/w/api.php?action=query&generator=random&grnnamespace=0&grnlimit=20&prop=extracts&exintro=1&explaintext=1&exchars=450&format=json&formatversion=2",parse:d=>(d.query?.pages||[]).filter(p=>clean(p.extract).length>100&&!/may refer to|disambiguation/i.test(p.extract)).map(p=>({topic:"Knowledge",title:clean(p.title),body:clean(p.extract,450),source:"Wikipedia",url:"https://en.wikipedia.org/?curid="+Number(p.pageid)}))}
};
const caches=new Map(),pending=new Map(),latest=new Map(),cooldowns=new Map();
async function source(name,page){
 const cfg=sources[name],key=name+":"+day()+":"+(cfg.rss?0:page),now=Date.now(),old=caches.get(key);
 if(old&&now<old.until)return old.result;
 if(pending.has(key))return pending.get(key);
 const fallback=()=>({cards:(old?.result.cards?.length?old.result.cards:(latest.get(name)||[])).filter(c=>C.recentNews(c,Date.now())),state:"stale"});
 if(now<(cooldowns.get(name)||0))return fallback();
 const job=(async()=>{
  try{
   const res=await fetch(cfg.url(page),{headers:{"User-Agent":"DLDiscover/3.1 (https://github.com/rahulspills/dl-generator)"},signal:AbortSignal.timeout(4500),redirect:"error"});
   if(!res.ok)throw Error("upstream");
   const cards=C.merge(cfg.parse(cfg.rss?await res.text():await res.json(),page));
   if(!cards.length)throw Error("empty");
   const result={cards,state:"fresh"};caches.set(key,{result,until:Date.now()+900000});latest.set(name,cards);
   return result;
  }catch{cooldowns.set(name,Date.now()+60000);return fallback()}
  finally{pending.delete(key);while(caches.size>72)caches.delete(caches.keys().next().value)}
 })();pending.set(key,job);return job;
}
module.exports=async(req,res)=>{
 if(req.method!=="GET")return res.status(405).end();
 const p=req.query?.page??"0";
 if(typeof p!=="string"||!(/^[0-7]$/).test(p))return res.status(400).json({error:"Invalid page"});
 const page=Number(p),names=Object.keys(sources);
 const results=await Promise.all(names.map(n=>source(n,page)));
 const cards=C.merge(...results.map(r=>r.cards)),states=Object.fromEntries(names.map((n,i)=>[n,results[i].state]));
 res.setHeader("Cache-Control",Object.values(states).includes("stale")?"public, max-age=30, s-maxage=60":"public, max-age=120, s-maxage=900, stale-while-revalidate=60");
 return res.status(200).json({cards,states,page});
};
