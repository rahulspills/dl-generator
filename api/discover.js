// Shared public feed. No user input, workbench data or model credentials.
const clean=x=>typeof x==='string'?x.trim().slice(0,500):'';
const decode=x=>clean(decodeURIComponent(x));
const sources=[
  [()=> 'https://images-api.nasa.gov/search?media_type=image&q='+['galaxy','nebula','Saturn','Mars','Jupiter','Hubble','Moon','Earth','Sun','Venus','asteroid'][Math.floor(Date.now()/86400000)%11],
    data=>data.collection.items.map(i=>i.data[0]).filter(i=>i.nasa_id&&i.title&&i.description&&!i.description.includes('<')).slice(0,35).map(i=>({
      topic:'Space',title:clean(i.title),body:clean(i.description)+(i.description.length>500?'…':''),
      source:'NASA',url:'https://images.nasa.gov/details/'+encodeURIComponent(i.nasa_id)
    }))],
  [()=> 'https://hn.algolia.com/api/v1/search?tags=front_page&hitsPerPage=30',
    data=>data.hits.filter(h=>/^\d+$/.test(h.objectID)&&clean(h.title)).map(h=>({
      topic:'Technology',title:clean(h.title),body:Number(h.points||0)+' points · '+Number(h.num_comments||0)+' comments',
      source:'Hacker News',url:'https://news.ycombinator.com/item?id='+h.objectID
    }))],
  [()=> 'https://opentdb.com/api.php?amount=30&type=multiple&encode=url3986',
    data=>data.results.map(q=>({topic:'Trivia',title:decode(q.question),body:decode(q.category),
      answer:decode(q.correct_answer),choices:[q.correct_answer,...q.incorrect_answers].map(decode),
      source:'Open Trivia DB',url:'https://opentdb.com/'}))],
  [()=> 'https://en.wikipedia.org/api/rest_v1/feed/onthisday/events/'+new Date(Date.now()+19800000).toISOString().slice(5,10).replace('-','/'),
    data=>data.events.filter(e=>e.pages?.[0]?.title&&clean(e.text)).slice(0,80).map(e=>({
      topic:'History',title:'On this day in '+Number(e.year),body:clean(e.text),source:'Wikipedia',
      url:'https://en.wikipedia.org/wiki/'+encodeURIComponent(e.pages[0].title)
    }))]
];
let cache, pending;
async function read([url,parse]){
  try{
    const response=await fetch(url(),{headers:{'User-Agent':'DLDiscover/1.0 (https://github.com/rahulspills/dl-generator)'},signal:AbortSignal.timeout(4500),redirect:'error'});
    if(response.ok)return parse(await response.json()).filter(x=>x.title&&(!x.choices||x.choices.length===4&&x.answer));
  }catch{}
  return [];
}
module.exports=async function handler(req,res){
  if(req.method!=='GET')return res.status(405).end();
  if(!cache||Date.now()>cache.until){
    pending ||= Promise.all(sources.map(read)).then(groups=>{
      const cards=groups.flat();
      cache={cards,until:Date.now()+(cards.length?900000:60000)};
    }).finally(()=>{pending=null});
    await pending;
  }
  res.setHeader('Cache-Control',cache.cards.length?'public, max-age=300, s-maxage=900, stale-while-revalidate=300':'public, max-age=60');
  res.status(200).json({cards:cache.cards});
};
