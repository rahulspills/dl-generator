(function(root,factory){const api=factory();if(typeof module==="object"&&module.exports)module.exports=api;else root.DiscoverCore=api})(typeof globalThis!=="undefined"?globalThis:this,()=>{
"use strict";
const topics=["Space","Nature","Technology","Trivia","History","Knowledge","Geography","Numbers","Telugu Movies","Cricket"];
const unsafe=/\b(?:sex(?:ual|ually)?|porn\w*|nude|nudity|erotic\w*|rape\w*|murder\w*|massacre\w*|shooting\w*|terroris\w*|suicide\w*|kill(?:ed|ing|s)?|weapon\w*|gun\w*|hunting|warfare|war|bomb\w*|explosi\w*|graphic violence|behead\w*|genocide|assault\w*|abuse\w*|torture\w*|pedoph\w*|nazi\w*|drugs?|cocaine|heroin|gambl\w*|fuck\w*|shit\w*|bitch\w*|crash\w*|fatal\w*|death\w*|dead|execution\w*|attack\w*|slaughter\w*|blood\w*)\b/i;
function safe(c){return !!c&&topics.includes(c.topic)&&typeof c.title==="string"&&c.title.length>0&&c.title.length<=500&&!unsafe.test([c.title,c.body,c.answer,...(Array.isArray(c.choices)?c.choices:[])].join(" "))}
const newsTopics=["Telugu Movies","Cricket"];
const recentNews=(c,now=Date.now())=>!newsTopics.includes(c.topic)||(Number.isFinite(c.publishedAt)&&c.publishedAt>now-7*86400000&&c.publishedAt<=now+3600000);
const norm=s=>String(s||"").normalize("NFKC").toLowerCase().replace(/[^\p{L}\p{N}]+/gu," ").trim();
const legacy=c=>[c.topic,c.title,c.topic==="History"?c.body:""].join("|").toLowerCase()+(c.flag||"");
function hash(s){let a=2166136261,b=5381;for(const ch of s){const n=ch.codePointAt(0);a=Math.imul(a^n,16777619);b=Math.imul(b,33)^n}return (a>>>0).toString(36)+(b>>>0).toString(36)}
const id=c=>hash(c.topic==="Geography"?"flag:"+c.body:c.topic==="History"?"history:"+norm(c.body):c.topic==="Numbers"?"math:"+norm(c.title):c.topic+"|"+norm(c.title));
function merge(...groups){const result=new Map();for(const group of groups)for(const c of Array.isArray(group)?group:[])if(safe(c)&&!result.has(id(c)))result.set(id(c),c);return [...result.values()]}
function shuffle(a,random=Math.random){a=a.slice();for(let i=a.length-1;i>0;i--){let j=Math.floor(random()*(i+1));[a[i],a[j]]=[a[j],a[i]]}return a}
function available(c,seen){return !seen.has(id(c))&&!seen.has(legacy(c))}
function math(a,b){const n=a*b,opts=[n,n+a,n-b,n+b,n+a+b,n+1];return {topic:"Numbers",title:a+" × "+b+" = ?",answer:String(n),choices:[...new Set(opts)].slice(0,4).map(String)}}
const regions="IN JP CA US AU AT BE BR CN DE DK ES FI FR GB GR IE IT MX NL NO NZ PT PL SE CH ZA KR SG VN MY TH TR AE BD LK NP ID PH CL CO AR PE EG KE NG MA IS CZ HU RO HR UA IL JO QA SA OM BH KW PK BT MV MM KH LA MN KZ UZ GE AM ET GH TN UG TZ RW MG ZM CM SN NA BW FJ CU JM CR PA EC VE UY BO PY DO MT CY LV LT EE RS SK SI BG LU AL DZ AO AG BS BB BZ BJ BO BF BI CV CF TD KM CG CD CR DJ DM GQ ER SZ GA GM GD GT GN GW GY HT HN IQ CI KG LS LR LY LI MK MW ML MR MU MD MC ME MZ NR NI NE PW PG KN LC VC WS SM ST SC SL SB SO SS SD SR SY TJ TL TG TO TN TV UZ VU YE ZW PS".split(" ");
const names=new Intl.DisplayNames(["en"],{type:"region"}),codes=[...new Set(regions)].filter(c=>names.of(c)!==c);
function flag(code){return {topic:"Geography",title:"Which country flies this flag?",body:code,flag:String.fromCodePoint(...[...code].map(x=>127397+x.charCodeAt(0))),answer:names.of(code),choices:[code,...shuffle(codes.filter(x=>x!==code)).slice(0,3)].map(x=>names.of(x))}}
function local(topic,seen){if(topic==="Geography"){for(const code of shuffle(codes)){const c=flag(code);if(available(c,seen))return c}}else if(topic==="Numbers"){const all=[];for(let a=12;a<=99;a++)for(let b=2;b<=19;b++)all.push([a,b]);for(const [a,b] of shuffle(all)){const c=math(a,b);if(available(c,seen))return c}}}
function approvedUrl(s,image=false){try{const u=new URL(s);return u.protocol==="https:"&&!u.username&&!u.password&&!u.port&&(image?["images-assets.nasa.gov"].includes(u.hostname):["images.nasa.gov","news.ycombinator.com","en.wikipedia.org","opentdb.com","news.google.com","www.bbc.com","www.bbc.co.uk"].includes(u.hostname))?u.href:""}catch{return ""}}
return {topics,newsTopics,recentNews,safe,norm,id,legacy,merge,shuffle,available,math,flag,codes,local,approvedUrl}
});
